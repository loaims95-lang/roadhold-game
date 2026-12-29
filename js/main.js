// The visit: scrolling marches the squad down the road, the pointer or the thumb steers it.
import { Draw, M, V } from './draw.js?v=ae8b8efa'
const $ = (q, e = document) => e.querySelector(q), $$ = (q, e = document) => [...e.querySelectorAll(q)], clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => { t = clamp(t); return t * t * (3 - 2 * t) }, soft = (a, b, rate, dt) => mix(a, b, 1 - Math.exp(-rate * dt)), rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a)
const body = document.body, canvas = $('#road'), LETTERS = JSON.parse($('#letters').textContent), ask = new URLSearchParams(location.search)
const LONG = 292      // metres from the top of the page to its end
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches && !ask.has('move')

// ---------------------------------------------------------------- letters
export function letters(text, weight = 1.35, track = 1.9) { let x = weight / 2, d = ''; for (const c of text.toUpperCase()) { const g = LETTERS[c]; if (!g) { x += 2; continue } for (const s of g[1]) { const n = s.split(' ').map(Number); for (let i = 0; i < n.length; i += 2) d += (i ? 'L' : 'M') + (x + n[i]).toFixed(2) + ' ' + (n[i + 1] + weight / 2).toFixed(2) } x += g[0] + track } return `<svg class="lt" viewBox="0 0 ${(x - track + weight / 2).toFixed(2)} ${7 + weight}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${weight}" stroke-miterlimit="2.2"><path d="${d}"/></svg>` }
/// A lamp board like the ones on the road: every dot a lamp.
function board(cols = 46, rows = 15, px = 10) {
  const big = document.createElement('canvas'), small = document.createElement('canvas'); big.width = cols * px; big.height = rows * px; small.width = cols; small.height = rows; const b = big.getContext('2d'), s = small.getContext('2d', { willReadFrequently: true })
  return { big, say(text, color) {
    s.fillStyle = '#000'; s.fillRect(0, 0, cols, rows); const k = 1.7; let wide = 0; for (const c of text) wide += (LETTERS[c]?.[0] ?? 2) + 1.7; wide -= 1.7; const f = Math.min(k, (cols - 4) / wide); s.save(); s.translate((cols - wide * f) / 2, (rows - 7 * f) / 2); s.scale(f, f); s.strokeStyle = '#fff'; s.lineWidth = .95; s.lineJoin = 'miter'; let x = 0
    for (const c of text) { const g = LETTERS[c]; if (g) for (const l of g[1]) { const n = l.split(' ').map(Number); s.beginPath(); for (let i = 0; i < n.length; i += 2) s.lineTo(x + n[i], n[i + 1]); s.stroke() } x += (g?.[0] ?? 2) + 1.7 } s.restore()
    const d = s.getImageData(0, 0, cols, rows).data; b.fillStyle = '#050607'; b.fillRect(0, 0, big.width, big.height); for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const on = d[(y * cols + x) * 4] > 105; b.fillStyle = on ? color : 'rgba(255,255,255,.035)'; b.beginPath(); b.arc((x + .5) * px, (y + .5) * px, px * (on ? .42 : .3), 0, 7); b.fill() } return big } }
}
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.decode ? i.decode().then(() => ok(i), () => ok(i)) : ok(i)); i.onerror = no; i.src = src })

// ---------------------------------------------------------------- what happens on the way
const BLUE = [.12, .72, 1], RED = [1, .10, .05], GOLD = [1, .55, .08], GREEN = [.42, 1, .12]
const css = c => `rgb(${c.map(v => Math.round(255 * Math.min(1, v * .97 + .03)))})`
const S = { s: 48, x: 0, want: 0, n: 12, men: [], dead: [], shots: [], sparks: [], bits: [], fire: 0, speed: 0, best: 12, lost: 0, box: { y: 118, x: 2.2, hp: 120, full: 120, state: 0, t: 0 }, gates: [], steered: -99, said: {}, march: 0, name: [], rows: 1, wide: 1 }
let D, u = 0, uTo = 0, portrait = false, t0 = 0, clock = 0, running = false, flash = 0, film, filmOn = false, quality = 2, slow = 0, frames = 0, pace = 16

function toast(text, color = '') { const e = document.createElement('p'); e.className = 'toast ' + color; e.innerHTML = letters(text, 1.5); $('#toasts').append(e); setTimeout(() => e.remove(), 1700) }
function count(n) { n = clamp(Math.round(n), 1, 999); if (n === S.shown) return; S.shown = n; S.best = Math.max(S.best, n); $('#count').innerHTML = letters(String(n), 1.7); $('#count').dataset.n = n; $$('.home-n').forEach(e => { e.innerHTML = letters(String(n), 1.6); e.nextElementSibling && (e.nextElementSibling.textContent = String(n)) }) }
function change(by, why, color) { const was = S.n; S.n = clamp(Math.round(why === 'x' ? S.n * by : S.n + by), 1, 400); count(S.n); if (color) toast(why === 'x' ? 'X' + by : (by > 0 ? '+' : '-') + Math.abs(by), color); if (S.n < was) { S.lost += was - S.n; D.hurt = Math.max(D.hurt, .5) } $('#count').classList.remove('hit'); void $('#count').offsetWidth; $('#count').classList.add('hit') }

function gate(y, side, value, times, color) {
  const g = { y, x: side * 2.12, value, times, color, done: false, shots: 0, led: board(), id: 'gate' + S.gates.length }; const from = D.loose.gantry; D.loose[g.id] = { ...from, m: M.from([g.x, y, 0]), c: [g.x, y, 1.7], shown: true, like: 'gantry' }
  g.write = () => D.refresh(g.t, g.led.say(times ? 'X' + g.value : (g.value > 0 ? '+' : '') + g.value, css(color))); g.t = D.picture(g.led.big, { srgb: false, clamp: true, mips: false }); g.write()
  D.panels.push({ kind: 0, o: [g.x - 1.80, y - .035, 2.17], x: [3.6, 0, 0], z: [0, 0, 1.11], t: g.t, gain: 1.25 }, g.veil = { kind: 1, o: [g.x - 1.88, y, 0], x: [3.76, 0, 0], z: [0, 0, 2.14], tint: color, gain: 1 }); S.gates.push(g)
}
function sign(y, text, color) { const b = board(74, 15), from = D.loose.gantry; D.loose['sign' + y] = { ...from, m: new Float32Array([2.02, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1.18, 0, 0, y, 0, 1]), c: [0, y, 1.7], r: 5, shown: true, like: 'gantry' }; D.panels.push({ kind: 0, o: [-3.64, y - .04, 2.56], x: [7.28, 0, 0], z: [0, 0, 1.31], t: D.picture(b.say(text, css(color)), { srgb: false, clamp: true }), gain: 1.15 }) }

function setUp(info) {
  D.panels = []; gate(78, -1, 12, false, BLUE); gate(78, 1, -8, false, RED); gate(170, -1, 2, true, GREEN); gate(170, 1, 15, false, BLUE)
  for (const [y, t] of [[232, '0 ADS'], [241, '0 PURCHASES'], [250, '0 TRACKING']]) sign(y, t, t[0] === '0' ? GOLD : BLUE)
  const b = S.box; b.led = board(30, 13); b.t2 = D.picture(b.led.say(String(b.hp), css(GOLD)), { srgb: false, clamp: true, mips: false }); b.panel = { kind: 0, o: [b.x - 1.24, b.y - .17, .82], x: [2.48, 0, 0], z: [0, 0, 1.08], t: b.t2, gain: 1.25 }; D.panels.push(b.panel)
  b.parts = Object.entries(D.loose).filter(([k]) => k.startsWith('box_')).map(([k, p]) => { p.shown = true; const g = p.g, mid = [0, 1, 2].map(i => g.lo[i] + g.sz[i] / 2); return { k: k.slice(4), p, mid, at: [b.x, b.y, 0], r: [0, 0, 0], v: [0, 0, 0], w: [0, 0, 0] } }); place(b)
  const [cx, cy, cz, w, h] = info.screen; S.screen = { kind: 2, o: [cx - w / 2 + .1, cy + .14, cz - h / 2 + .1], x: [w - .2, 0, 0], z: [0, 0, h - .2], gain: 1.9 }; D.panels.push(S.screen)
  S.posters = info.posters.map(([x, y, t, w, h, z]) => { const c = Math.cos(t), s = Math.sin(t), p = { kind: 3, o: [x - c * w / 2 + s * -.0 - -s * 0, y - s * w / 2, z], x: [c * w, s * w, 0], z: [0, 0, h], gain: 0, at: [x + s * 1.6, y - c * 1.6, 2.6] }; p.o[0] += s * .02; p.o[1] -= c * .02; D.panels.push(p); return p })
  named(); S.info = info
}
function named() {
  S.name = D.places.filter(p => Math.abs(p.c[1] - 26) < .5 && p.g.sz[0] < 2.6 && p.g.sz[2] > 1).map(p => ({ p, base: p.m.slice(), hit: 0, lean: 0 }))
}
function place(b) { for (const q of b.parts) { q.p = D.loose['box_' + q.k]; q.p.m = M.from(q.at, q.r[0], q.r[1], q.r[2], q.mid); q.p.c = V.add(q.at, q.mid) } }

function spark(at, n, color, fast = 4, up = 2, life = .6, wide = .03) { for (let i = 0; i < n && S.sparks.length < 420; i++) { const a = rnd(6.283), v = rnd(fast); S.sparks.push({ p: [...at], v: [Math.cos(a) * v, Math.sin(a) * v, rnd(-.3, 1) * up + rnd(up)], t: 0, life: life * rnd(.5, 1.2), c: color, w: wide * rnd(.6, 1.4) }) } }
const Light = []; function lamp(at, reach, color, power, life) { Light.push({ at, reach, color, power, life, t: 0 }) }

function shoot(dt) {
  if (S.s < 50 || (S.s > 268 && !(S.boss?.hp > 0)) || !S.men.length) return; S.fire -= dt; const rate = .052
  while (S.fire < 0) {
    S.fire += rate; const front = S.men.slice(0, Math.min(S.men.length, 9)), m = front[Math.random() * front.length | 0]; const from = [m.x + .16, S.s + m.y + .75, 1.36]; let dx = 0, aim = null, near = 34
    for (const e of S.dead) if (!e.fell && e.y > from[1] && e.y - from[1] < near && Math.abs(e.x - from[0]) < 1.5 + (e.y - from[1]) * .10) { near = e.y - from[1]; aim = e }
    const c = S.box; if (!c.state && c.y > from[1] && c.y - from[1] < 32 && Math.abs(c.x - S.x) < 2 && Math.random() < .62) { aim = null; dx = clamp((c.x + rnd(-1.1, 1.1) - from[0]) / (c.y - from[1]), -.2, .2) } if (aim) dx = (aim.x - from[0]) / near; dx += rnd(-.012, .012); S.shots.push({ x: from[0], y: from[1], z: 1.36, dx, dz: aim ? -.35 / near : -.004, t: 0 }); if (Math.random() < .5) S.sparks.push({ p: from, v: [0, 3, 0], t: 0, life: .05, c: [1, .75, .4], w: .20 }); m.kick = 1
  }
  flash = 1
}
function fly(dt) {
  const fast = 95
  S.shots = S.shots.filter(b => {
    const y0 = b.y, y1 = b.y + fast * dt; b.t += dt; const over = (yy, hw, xx) => y0 <= yy && y1 >= yy && Math.abs(b.x + b.dx * (yy - y0) - xx) < hw
    for (const e of S.dead) if (!e.fell && over(e.y, .42, e.x)) { e.hp--; e.hot = 1; spark([e.x, e.y - .1, 1.2], 3, [1, .45, .15], 2.5, 1.2, .35, .022); if (e.hp <= 0) { e.fell = .001; S.killed = (S.killed || 0) + 1; spark([e.x, e.y, 1], 7, [1, .38, .10], 2, 2, .8, .028) } return false }
    const g0 = S.boss; if (g0 && g0.hp > 0 && g0.shown && over(g0.y, 1.35, g0.x)) { g0.hp -= .50 + 9 / (S.n + 30); g0.hot = Math.min(1, g0.hot + .25); if (Math.random() < .5) spark([b.x + b.dx * (g0.y - y0), g0.y - .5, rnd(.9, 3)], 2, [1, .5, .2], 3, 1.5, .4, .025); return false }
    const c = S.box; if (!c.state && over(c.y - .15, 1.62, c.x)) { hitBox(1 + S.n / 9); const x = b.x + b.dx * (c.y - y0); spark([x, c.y - .2, rnd(.6, 1.9)], 3, [1, .72, .32], 3, 1.5, .3, .02); return false }
    for (const g of S.gates) if (!g.done && !g.times && g.value > 0 && over(g.y, 1.8, g.x)) { if (++g.shots % 16 === 0 && g.value < 30) { g.value++; g.write(); g.pop = 1 } }
    b.x += b.dx * fast * dt; b.z += b.dz * fast * dt; b.y = y1; return b.t < .62 && b.y < S.s + 58
  })
}
function hitBox(k) { const c = S.box; c.hp -= k; c.shake = 1; const n = Math.max(0, Math.ceil(c.hp)); if (n !== c.said && clock - (c.wrote || 0) > .06) { c.said = n; c.wrote = clock; D.refresh(c.t2, c.led.say(String(n), css(GOLD))) } if (c.hp <= 0) burst(true) }
function burst(won) {
  const c = S.box; c.state = won ? 1 : 2; c.t = 0; c.panel.gain = 0; D.panels.splice(D.panels.indexOf(c.panel), 1); const out = { left: [-5, 0, 3], right: [5, 0, 3], top: [1, 1.5, 9], front: [.4, -4.5, 5], back: [0, 5, 4], floor: [0, 0, 0] }
  for (const q of c.parts) { const v = out[q.k] || [0, 0, 2]; q.v = v.map(a => a * rnd(.8, 1.2)); q.w = q.k === 'floor' ? [0, 0, 0] : [rnd(-3, 3), rnd(-3, 3), rnd(-2, 2)] }
  spark([c.x, c.y + .8, 1.2], 90, [1, .62, .22], 8, 6, 1.3, .04); spark([c.x, c.y + .8, 1.2], 26, [.4, .9, 1], 5, 6, 1.6, .05); lamp([c.x, c.y, 2.2], 26, [1, .62, .28], 60, 1.1); for (let i = 0; i < 7; i++) S.sparks.push({ p: [c.x + rnd(-1, 1), c.y + rnd(0, 1.5), rnd(.5, 2.2)], v: [rnd(-1, 1), rnd(-1, 1), rnd(1, 3)], t: 0, life: rnd(.3, .7), c: [1, .5, .18], w: rnd(.9, 2.2) })
  S.quake = .9; if (won) setTimeout(() => change(20, '+', 'good'), 260)
}
function horde(dt) {
  const zones = [[62, 108, 128], [206, 236, 262]], z = zones.find(q => u > q[0] && u < q[1]), most = portrait ? 46 : 64
  if (z) { S.more = (S.more || 0) + dt * 26; while (S.more > 1) { S.more--; if (S.dead.length < most) { const y = Math.min(S.s + rnd(38, 62), z[2] + rnd(0, 26)); if (y > S.s + 20) S.dead.push({ x: rnd(-5.3, 5.3), y, k: 2 + (Math.random() * 5 | 0), f: rnd(8), hp: 2 + (Math.random() * 2 | 0), v: rnd(2.6, 4.4), h: rnd(2.2, 2.45), fell: 0, hot: 0, flip: Math.random() < .5 }) } } }
  S.dead = S.dead.filter(e => {
    e.hot = Math.max(0, e.hot - dt * 7); if (e.fell) { e.fell += dt; return e.fell < 5 && e.y > S.s - 14 } e.f += dt * 10 * e.v / 3.4; e.y -= e.v * dt; if (e.y < S.s + 14) e.x = soft(e.x, clamp(e.x, S.x - S.wide, S.x + S.wide), .5, dt)
    const c = S.box; if (!c.state && Math.abs(e.x - c.x) < 1.9 && e.y > c.y && e.y < c.y + 2.6) e.x += Math.sign(e.x - c.x || 1) * dt * 4
    if (S.s > 258 && Math.random() < dt * 1.6) { e.fell = .001; return true }
    if (S.s < 262 && e.y < S.s + .7 && Math.abs(e.x - S.x) < S.wide + .4) { e.fell = .001; spark([e.x, e.y, 1.2], 8, [1, .35, .1], 3, 2, .5); if (S.n > 6) change(-1, '-'); return true } return e.y > S.s - 12
  })
}
/// The Mauler stands in the way: he walks, he strikes, he has a name and a life like in the game.
const BOSS_AT = 260
function giant(dt) {
  const b = S.boss || (S.boss = { y: BOSS_AT, x: 0, hp: 100, act: 'walk', t: 0, f: 0, gone: 0, shown: false, hot: 0, blow: 2.5 }), bar = $('#boss'); D.beasts.length = 0
  // something huge walks behind the haze while the page speaks of what waits at the end
  const far = ease((u - 158) / 8) * ease((216 - u) / 10); if (far > 0) { const w = ((clock * 1.1) % 46) - 23; D.beasts.push({ t: D.tex.haze, at: [w, S.s + 74, -1.5], wide: 17, high: 17, frame: clock * 7, tone: [0, 0, 0], lean: 0, foot: .05, flip: false }) }
  if (S.s < 230 || !D.tex.mauler) { bar.style.opacity = 0; return }
  b.t += dt; b.hot = Math.max(0, b.hot - dt * 5); const gap = b.y - S.s
  if (b.hp > 0) {
    if (S.s > b.y - 3.2) b.y = S.s + 3.2                                   // he does not step back; he is pushed
    if (b.act === 'walk') { b.f = b.t * 8.5; b.x = soft(b.x, clamp(S.x, -3, 3), .7, dt); if (gap < 30) b.y -= dt * (gap > 9 ? 2.2 : 0); if (gap < 23 && !b.shown) { b.shown = true; b.act = 'roar'; b.t = 0; S.quake = .8; toast('MAULER', 'bad') } else if (gap < 12) { b.blow -= dt; if (b.blow < 0) { b.act = 'swipe'; b.t = 0; b.hit = false } } }
    else if (b.act === 'roar') { b.f = b.t * 5; if (b.f >= 11.9) { b.act = 'walk'; b.t = 0 } }
    else { b.f = b.t * 7; if (b.f > 6.4 && !b.hit) { b.hit = true; S.quake = .7; spark([b.x, b.y - 2, .4], 40, [1, .6, .3], 6, 3, .8, .035); if (Math.abs(S.x - b.x) < 3.4 && S.n > 8 && S.s < 268) change(-Math.min(6, Math.ceil(S.n * .1)), '-') } if (b.f >= 11.9) { b.act = 'walk'; b.t = 0; b.blow = rnd(1.6, 2.8) } }
    if (S.s > 255) b.hp -= dt * 90                                          // nobody has to wait for him
  } else { if (!b.gone) { S.quake = 1; if (u < 262) toast('MAULER DOWN', 'good'); lamp([b.x, b.y - 1, 2], 20, [1, .5, .2], 40, 1.2); spark([b.x, b.y, 2], 120, [1, .42, .12], 7, 5, 1.6, .04) } b.gone += dt * .62 }
  bar.style.opacity = b.shown && b.hp > 0 ? 1 : 0; $('i', bar).style.transform = `scaleX(${clamp(b.hp / 100).toFixed(3)})`
  if (b.gone < 1.05) { const row = { walk: 0, swipe: 1, roar: 2 }[b.act]; D.beasts.push({ t: D.tex.mauler, at: [b.x, b.y, 0], wide: 4.95, high: 4.5, frame: Math.min(b.f, b.act === 'walk' ? 1e9 : 11), row, rows: 3, hot: b.hot, gone: b.gone, lean: .3, foot: .085 }); D.shade(b.x, b.y, 1.5, .8, .8 * (1 - b.gone)); D.shade(b.x, b.y, 1.3, 3.6, .45 * (1 - b.gone), .9) }
}
/// Weather's coming. The sun goes, lightning shows what is up there, and its shadow passes over everybody.
function weather(dt) {
  const come = ease((u - 251) / 11); D.storm = soft(D.storm, come, 1.4, dt); D.bolt = Math.max(0, D.bolt - dt * (D.bolt > .55 ? 5 : 1.1)); S.fly = come > .45 ? (S.fly || 5.6) + dt : 0
  if (come > .5) { S.next = (S.next ?? .8) - dt; if (S.next < 0) { D.bolt = rnd(.7, 1.25); S.again = Math.random() < .6 ? .13 : 0; S.next = rnd(1.6, 3.2) } if (S.again) { S.again -= dt; if (S.again <= 0) { S.again = 0; D.bolt = 1.1 } } }
  D.over = null; if (S.fly && D.tex.dragon) {
    const lap = 11.5, t = S.fly % lap, e = D.eye || [0, 0, 0], w = t / lap      // it comes out of the light, over your heads, and again
    const k0 = clamp(t / 9.2), y = e[1] + mix(120, 13, 1 - (1 - k0) ** 1.6), x = Math.sin(t * .5 + 1.0) * mix(26, 3, k0), z = mix(24, 11.5, ease(k0)); if (t < 9.2) D.beasts.push({ t: D.tex.dragon, at: [x, y, z], wide: 34, high: 19.6, frame: S.fly * 10, lean: 1, foot: .45, tone: [.05, .06, .09], front: false })
    if (t > 6.6 && t < 10.6) { const k = (t - 6.6) / 4; D.over = [Math.sin(t) * 2, mix(S.s + 34, e[1] - 14, k), 27, Math.floor(S.fly * 10) % 12]; if (t > 8.9 && t < 9.1) S.quake = .6 }
  }
}
function squad(dt) {
  const n = Math.min(S.n, portrait ? 42 : 60), cols = clamp(Math.ceil(Math.sqrt(n * .75)), 2, 8), gap = .86; S.wide = cols * gap / 2; const limit = Math.max(.4, 6.1 - S.wide)
  if (clock - S.steered > 5) { let best = 0; const g = S.gates.filter(g => !g.done && g.y > S.s && g.y < S.s + 26 && (g.value > 0)).sort((a, b) => (b.times ? 99 : b.value) - (a.times ? 99 : a.value))[0]; const c = S.box; if (g) best = g.x; else if (!c.state && c.y > S.s && c.y < S.s + 38) best = c.x; else best = Math.sin(clock * .5) * 2.2; S.want = best }      // nobody steers: it knows the way
  S.x = soft(S.x, clamp(S.want, -limit, limit), 5.5, dt); S.men.length = Math.min(S.men.length, n)
  while (S.men.length < n) { const i = S.men.length; S.men.push({ x: S.x + rnd(-.5, .5), y: -Math.floor(i / cols) - rnd(3, 6), f: rnd(8), kick: 0, jx: rnd(-.12, .12), jy: rnd(-.16, .16) }) }
  const moving = Math.min(14, Math.abs(S.speed) * 5.4); S.men.forEach((m, i) => { const row = Math.floor(i / cols), in_ = Math.min(cols, n - row * cols), col = i % cols; const tx = S.x + (col - (in_ - 1) / 2) * gap + (row % 2 ? .22 : -.22) * .6 + m.jx, ty = -row * .92 + m.jy; m.x = soft(m.x, tx, 9 - Math.min(5, row * .5), dt); m.y = soft(m.y, ty, 5, dt); m.f += dt * (moving > .8 ? moving : 2); m.go = moving > .8; m.kick = Math.max(0, m.kick - dt * 14) })
}
function events() {
  for (const g of S.gates) { if (g.pop) g.pop = Math.max(0, g.pop - .06); g.veil.gain = 1 + (g.pop || 0) * 2.2; if (!g.done && S.s > g.y) { const pair = S.gates.filter(q => q.y === g.y); pair.forEach(q => { q.done = true }); const a = pair.reduce((a, b) => Math.abs(a.x - S.x) < Math.abs(b.x - S.x) ? a : b); a.veil.gain = 5; const good = a.times || a.value > 0; change(a.value, a.times ? 'x' : '+', good ? 'good' : 'bad'); lamp([a.x, a.y + 1, 2], 16, a.color, 16, .8); spark([a.x, a.y, 1.6], 40, a.color, 4, 4, .9, .035); S.gone = pair } }
  const c = S.box; if (!c.state && S.s > c.y - .8) { if (Math.abs(S.x - c.x) < 1.5 + S.wide) { burst(false); toast('CRUSHED', 'bad'); change(-Math.ceil(S.n * .4), '-'); D.hurt = 1 } else if (S.s > c.y + 4) c.state = 3 }
  if (c.state === 1 || c.state === 2) { c.t += pace / 1000; for (const q of c.parts) { if (q.k === 'floor') continue; q.v[2] -= 14 * pace / 1000; for (let k = 0; k < 3; k++) { q.at[k] += q.v[k] * pace / 1000; q.r[k] += q.w[k] * pace / 1000 } if (q.at[2] + q.mid[2] < .12) { q.at[2] = .12 - q.mid[2]; if (q.v[2] < -2) { spark([q.at[0] + q.mid[0], q.at[1] + q.mid[1], .1], 6, [1, .7, .3], 3, 1.5, .4) } q.v = [q.v[0] * .5, q.v[1] * .5, -q.v[2] * .22]; q.w = q.w.map(w => w * .45) } } if (c.t < 5) place(c) } else if (!c.state) { c.shake = Math.max(0, (c.shake || 0) - .12); const j = c.shake * .02; for (const q of c.parts) q.at = [c.x + rnd(-j, j), c.y + rnd(-j, j), 0]; place(c) }
}

// ---------------------------------------------------------------- the eye
const WAY = [[48, 14.5, 9.4, 11, .4], [130, 14.5, 9.2, 11, .6], [141, 12.5, 6.4, 12.5, 6.3], [149, 11.5, 5.4, 12, 6.6], [158, 11, 3.5, 15, 3.0], [174, 14.5, 4.6, 15, 1.9], [224, 14.5, 4.6, 15, 1.9], [240, 14.5, 7.0, 12, 1.6], [262, 15.5, 6.0, 14, 2.4], [274, 17, 4.4, 26, 4.2], [300, 42, 3.6, 60, 6.5]]
function track(s) { let i = 0; while (i < WAY.length - 2 && WAY[i + 1][0] < s) i++; const a = WAY[i], b = WAY[i + 1], t = ease((s - a[0]) / (b[0] - a[0])); return a.map((v, k) => mix(v, b[k], t)) }
let lookX = 0, lookY = 0, handX = 0, handY = 0
function camera(dt) {
  const aspect = D.w / D.h, fov = mix(61, 44, ease((aspect - .5) / 1.0)) * Math.PI / 180, tx = Math.tan(fov / 2) * aspect, [dx, dz] = S.info.door; lookX = soft(lookX, handX, 3, dt); lookY = soft(lookY, handY, 3, dt)
  const y0 = 26 - (aspect < 1 ? 6.7 / tx : 19), k = clamp(u / 27), away = aspect < 1 ? 0 : -4.6; let eye, at, back = mix(1.28, 1, clamp((aspect - .46) / .54)), s = S.s, [, b, high, ahead, lz] = track(s)
  const follow = [[S.x * .5 + lookX * .5, s - b * back, high * mix(1.12, 1, clamp((aspect - .46) / .54)) - lookY * .35], [S.x * .42 + lookX * .9, s + ahead, lz + lookY * .3]]
  const goY = u <= 27 ? mix(y0, 27, k) : 27 + (u - 27) * .55, inName = ease((u - 6) / 15), start = [[mix(.5 + lookX * .7, dx, inName), goY, mix(1.55 - lookY * .35, dz, inName)], [mix(away, dx * .8, ease(u / 20)) + lookX * .4 * (1 - inName), mix(26, 70, ease(u / 24)), mix(aspect < 1 ? 3.3 : 4.2, 2.4, ease(u / 20))]]
  const t = ease((u - 27) / 20); eye = V.mix(start[0], follow[0], t); if (s > 262) eye[1] = Math.max(eye[1], Math.min(s - 11, 258)); at = V.mix(start[1], follow[1], t); S.quake = Math.max(0, (S.quake || 0) - dt * 1.4); const q = S.quake * .22; eye = eye.map(v => v + rnd(-q, q)); return [eye, at, fov]
}

// ---------------------------------------------------------------- every picture
function step(now) {
  if (!running) return; requestAnimationFrame(step); const dt = clamp((now - t0) / 1000, .001, .05), real = now - t0; t0 = now; pace = dt * 1000; clock += dt; if (document.hidden) return
  watch(real); const was = S.s; u = ask.has('u') ? +ask.get('u') : Math.abs(uTo - u) > 60 ? mix(u, uTo, .2) : soft(u, uTo, 6, dt); S.s = Math.max(48, u + 8); S.speed = soft(S.speed, (S.s - was) / dt / 6, 6, dt)
  D.hurt = Math.max(0, D.hurt - dt * 1.3); for (const m of D.many) m.n = 0; squad(dt); shoot(dt); fly(dt); horde(dt); giant(dt); weather(dt); events(); light(dt); people(dt); words()
  if (S.screen.t && film && filmOn && film.readyState > 1 && clock - (S.drew || 0) > .04 && Math.abs(S.s - 146) < 40) { S.drew = clock; D.refresh(S.screen.t, film) }
  const [eye, at, fov] = camera(dt); const g0 = S.aside || [0, 0]; D.shift = [soft(D.shift[0], clamp(g0[0], -.34, .34), 4, dt), soft(D.shift[1], clamp(g0[1], -.16, .16), 4, dt)]; D.dark = soft(D.dark, 0, 1.6, dt); D.frame(eye, at, fov, dt); const g = D.onGlass([S.x, S.s - S.men.length * .06 - 1.6, 0]), c = $('#count'); if (g && u > 34) { c.style.transform = `translate(${(g[0] * innerWidth).toFixed(1)}px,${(Math.min(g[1], .93) * innerHeight).toFixed(1)}px)`; c.style.opacity = ease((u - 36) / 6) * ease((270 - u) / 6) } else c.style.opacity = 0
}
function light(dt) {
  flash = Math.max(0, flash - dt * 9); const L = []; for (let i = Light.length - 1; i >= 0; i--) { const l = Light[i]; l.t += dt; if (l.t > l.life) { Light.splice(i, 1); continue } const k = l.power * (1 - l.t / l.life) ** 2; L.push([...l.at, l.reach, ...l.color.map(c => c * k)]) }
  if (S.s > 49 && S.s < 268) L.push([S.x, S.s + 1.6, 1.7, 9, ...[1, .60, .28].map(c => c * (1.0 + rnd(1.6)) * (u > 38 ? 1 : 0))])
  if (u < 34) { const k = 2.6 * (1 - ease((u - 24) / 10)); L.push([-3.2 + lookX * 2.2, 21, 1.2 + lookY, 15, k * 1.0, k * .88, k * .7]) }
  const near = S.gates.filter(g => !g.done && Math.abs(g.y - S.s) < 34); for (const g of near) L.push([g.x, g.y - .8, 1.6, 9, ...g.color.map(c => c * 1.7)]); if (Math.abs(S.s - 146) < 30) L.push([0, 147.5, 6.2, 22, 2.2, 1.7, 1.3])
  for (const p of S.posters || []) { const on = p.t ? ease((p.o[1] - S.s + 26) / 8) * ease((S.s - p.o[1] + 34) / 8) : 0; p.gain = on * .72 * (portrait || p.o[0] > 0 ? 1 : 1 - .75 * Math.min(1, D.shift[0] / .28)) * (on > .3 && on < .8 && Math.random() < .3 ? .4 : 1); if (on > .1) L.push([...p.at, 8, .9 * on, .8 * on, .7 * on]) }
  if (!S.box.state && Math.abs(S.box.y - S.s) < 40) L.push([S.box.x, S.box.y - 1.4, 1.4, 6, 1.3, .8, .25]); D.lights = L
  S.sparks = S.sparks.filter(p => { p.t += dt; if (p.t > p.life) return false; p.v[2] -= (p.w > .3 ? 0 : 7) * dt; const a = p.p; for (let k = 0; k < 3; k++) a[k] += p.v[k] * dt; if (a[2] < .03) { a[2] = .03; p.v[2] *= -.4 } const k = 1 - p.t / p.life; if (p.w > .15) D.glow(a, a, p.w * (1 + p.t), ...p.c, k * k * .8); else D.glow(a, [a[0] - p.v[0] * .022, a[1] - p.v[1] * .022, a[2] - p.v[2] * .022], p.w, ...p.c, k * 7); return true })
  for (const b of S.shots) D.glow([b.x, b.y, b.z], [b.x - b.dx * 3.2, b.y - 3.2, b.z], .055, .55, .92, 1, 3.2)
  // ash and embers on the wind, always the same few, walking along with you
  const ey = D.eye ? D.eye[1] : 0; for (let i = 0; i < (quality > 0 ? 110 : 50); i++) { const h = (n => (n - Math.floor(n)))(Math.sin(i * 127.1) * 43758.5), h2 = (n => (n - Math.floor(n)))(Math.sin(i * 311.7) * 24634.6), h3 = (n => (n - Math.floor(n)))(Math.sin(i * 74.7) * 9573.3); const y = ey + 1.5 + ((h * 40 - clock * (.6 + h2) - ey) % 40 + 40) % 40, z = ((h2 * 9 + clock * (.12 + h3 * .3)) % 9), x = (h3 - .5) * 16 + Math.sin(clock * .4 + i) * .8; const hot = i % 5 === 0; D.glow([x, y, z], [x, y, z], hot ? .035 : .025, hot ? 1 : .9, hot ? .42 : .72, hot ? .12 : .5, hot ? 3.2 : .55) }
  for (const l of S.info.lamps) if (Math.abs(l[1] - ey - 20) < 60) { D.glow(l, l, 1.15, 1, .68, .36, .55); D.glow(l, l, .30, 1, .85, .62, 2.6) } for (const h of S.info.heads) if (h[4] < 0 && h[1] > ey - 1 && h[1] < ey + 70) { const q = [h[0] + h[3] * .05, h[1] + h[4] * .08, h[2]]; D.glow(q, q, .75, 1, .86, .62, .7); D.glow(q, q, .16, 1, .95, .85, 4); for (let i = 1; i < 5; i++) D.glow(q, [q[0] + h[3] * i * 2.2, q[1] + h[4] * i * 2.2, q[2] - i * .12], .16 + i * .24, 1, .84, .60, .085) }
}
function people() {
  const all = []; for (const m of S.men) { const y = S.s + m.y; all.push([y, () => D.man(m.x, y - m.kick * .03, 0, 2.333, Math.floor(m.f) % 8, m.go ? 0 : 1, 1, 1.25, 1.22, 1.2, 0)]) }
  for (const e of S.dead) { const row = e.fell ? (e.k % 2 ? 7 : 8) : e.k, f = e.fell ? Math.min(7, Math.floor(e.fell * 8)) : Math.floor(e.f) % 8, sink = e.fell > 3.4 ? (e.fell - 3.4) * .5 : 0; all.push([e.y, () => D.man(e.x, e.y, -sink, e.h, f, row, 1, 1.05, 1.0, .98, e.hot)]) }
  for (const m of S.men) { const y = S.s + m.y; D.shade(m.x, y + .02, .34, .22, .75); D.shade(m.x, y, .36, 1.5, .42, .92) } for (const e of S.dead) { const k = e.fell ? Math.max(0, 1 - e.fell * .3) : 1; D.shade(e.x, e.y + .02, .36, .22, .7 * k); D.shade(e.x, e.y, .34, 1.4, .40 * k * (e.fell ? .3 : 1), .92) }
  all.sort((a, b) => b[0] - a[0]); for (const a of all) a[1]()
  for (const l of S.name) { if (l.hit > 0) { l.hit = Math.max(0, l.hit - pace / 900); const m = l.base.slice(), a = Math.sin(clock * 38) * .035 * l.hit; m[12] += a; m[13] += Math.abs(a) * 2; l.p.m = m } }
}
/// A device that cannot keep up is asked for less, never the other way round for long.
function watch(ms) { if (ms > 250 || ask.has('u') && !ask.has('fast')) return; frames++; slow = mix(slow || 16, ms, .04); if (frames > 70) { if (slow > 24 && (quality > 0 || D.scale > .55)) { frames = 0; slow = 16; if (D.scale > .75) D.scale -= .2; else if (quality > 0) { quality--; D.quality = quality } else if (D.wet) D.wet = 0; else D.scale = .5; fit() } } }
let sections = []
function words() { let sx = 0, sy = 0; for (const s of sections) { const k = ease((u - s.a + s.i + 3) / (s.i + 3)) * ease((s.b + 3 - u) / (s.o + 3)); if (k > 0) { if (!portrait) sx += s.side * k * .30; else sy -= (s.side ? .13 : 0) * k } const a = ease((u - s.a + s.i) / s.i) * ease((s.b - u) / s.o); if (Math.abs(a - s.was) > .004) { s.was = a; s.e.style.opacity = a.toFixed(3); s.e.style.visibility = a < .01 ? 'hidden' : 'visible'; s.e.style.setProperty('--in', a.toFixed(3)) } } S.aside = [sx, sy]; $('#bar').style.transform = `scaleX(${clamp(u / LONG).toFixed(4)})` }

// ---------------------------------------------------------------- hands
function fit() { const k = Math.min(devicePixelRatio || 1, portrait ? 2 : 1.6) * D.scale; portrait = innerHeight > innerWidth; const w = canvas.clientWidth, h = canvas.clientHeight; D.size(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))) }
function scrolled() { const most = document.documentElement.scrollHeight - innerHeight; uTo = clamp(scrollY / most) * LONG }
function steer(x, y) { handX = x * 2 - 1; handY = 1 - y * 2; if (u > 34) { S.steered = clock; S.want = handX * (portrait ? 5.2 : 6.6) } }
function touch(x, y) {      // a finger or a click sends something down the road
  const e = D.eye, d = D.into(x, y); let best = 80, what = null; const hit = (t, w) => { if (t > .2 && t < best) { best = t; what = w } }; hit(-e[2] / d[2] || 99, 'road'); hit(((d[0] > 0 ? 8.1 : -8.1) - e[0]) / d[0], 'wall'); if (e[1] < 25) { const t = (25.72 - e[1]) / d[1], p = V.add(e, V.mul(d, t)); for (const l of S.name) if (Math.abs(p[0] - l.p.c[0]) < l.p.g.sz[0] / 2 && Math.abs(p[2] - l.p.c[2]) < l.p.g.sz[2] / 2) { hit(t, l); break } }
  const c = S.box; if (!c.state && e[1] < c.y) { const t = (c.y - .2 - e[1]) / d[1], p = V.add(e, V.mul(d, t)); if (Math.abs(p[0] - c.x) < 1.6 && p[2] > 0 && p[2] < 2.5) hit(t, 'box') }
  if (!what) return; const p = V.add(e, V.mul(d, best)); spark(p, 26, [1, .66, .26], 4, 3, .7, .028); lamp(V.add(p, V.mul(d, -.5)), 11, [1, .66, .34], 14, .45); S.sparks.push({ p, v: [0, 0, .4], t: 0, life: .16, c: [1, .7, .35], w: .7 }); if (what.p) what.hit = 1; if (what === 'box') hitBox(6); for (const q of S.dead) if (!q.fell && Math.hypot(q.x - p[0], q.y - p[1]) < 1.6) { q.fell = .001; spark([q.x, q.y, 1], 9, [1, .38, .1], 3, 2, .7) }
}
function hands() {
  addEventListener('scroll', scrolled, { passive: true }); addEventListener('resize', () => { fit(); scrolled() }); addEventListener('pointermove', e => { if (e.pointerType !== 'touch') steer(e.clientX / innerWidth, e.clientY / innerHeight) }, { passive: true }); const t = e => { const q = e.touches[0]; if (q) steer(q.clientX / innerWidth, q.clientY / innerHeight) }; addEventListener('touchstart', t, { passive: true }); addEventListener('touchmove', t, { passive: true })
  addEventListener('click', e => { if (!e.target.closest('a,button,dialog')) touch(e.clientX / innerWidth, e.clientY / innerHeight) }); addEventListener('keydown', e => { if (e.target.closest('dialog')) return; if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { S.steered = clock; S.want = clamp(S.want + (e.key === 'ArrowLeft' ? -2.4 : 2.4), -6, 6) } })
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); running = false; body.classList.remove('live'); body.classList.add('still') })
}

// ---------------------------------------------------------------- the film and the music
function theatre() {
  const d = $('#theatre'), v = $('video', d), m = $('#music'), k = $('#sound'); const open = () => { v.src = v.dataset.src; d.showModal(); v.play().catch(() => { }); fade(0) }, shut = () => { v.pause(); v.removeAttribute('src'); v.load(); if (k?.getAttribute('aria-pressed') === 'true') fade(.5) }
  $$('.watch').forEach(b => b.addEventListener('click', open)); d.addEventListener('close', shut); $('.shut', d).addEventListener('click', () => d.close()); d.addEventListener('click', e => { if (e.target === d) d.close() }); v.addEventListener('ended', () => d.close())
  let to; function fade(g) { clearInterval(to); if (g > 0 && m.paused) { m.volume = 0; m.play().catch(() => { }) } to = setInterval(() => { m.volume = clamp(m.volume + Math.sign(g - m.volume) * .03); if (Math.abs(m.volume - g) < .04) { m.volume = g; clearInterval(to); if (!g) m.pause() } }, 40) }
  k.addEventListener('click', () => { const on = k.getAttribute('aria-pressed') !== 'true'; k.setAttribute('aria-pressed', on); if (on && !m.src) m.src = m.dataset.src; fade(on ? .5 : 0) }); document.addEventListener('visibilitychange', () => { if (document.hidden) m.pause(); else if (k.getAttribute('aria-pressed') === 'true' && !d.open) m.play().catch(() => { }) })
}
/// The road stands and moves: now, on a device and a line that can take it, everything is changed for the fine version, one thing after the other.
const BEND = { road: 0, bone_paint: 1.4, concrete_wall_008: 3.2, concrete_layers_02: 2.2, modular_factory_facade_brick: 1.5, metal_plate_02: 1.6, rusty_metal_02: 2.4 }
async function finer(names) {
  const net = navigator.connection || {}, phone = portrait || /Mobi|Android/.test(navigator.userAgent); if (net.saveData || /2g|3g/.test(net.effectiveType || '') || quality < (phone ? 1 : 2) || ask.has('light')) return; const at = 'world/fine/', get = async (n, o) => D.picture(await load(at + n + '.webp?v=ae8b8efa'), o), swap = (o, k, t) => { const was = o[k]; o[k] = t; if (was && was !== t && was !== D.tex.level && was !== D.tex.bump) setTimeout(() => D.gl.deleteTexture(was), 500) }, breathe = () => new Promise(r => setTimeout(r, 60))
  swap(D.tex, 'people', await get('people', { srgb: false, clamp: true })); await breathe(); D.tex.grain = await get('asphalt_grain', { srgb: false }); await breathe(); const sky = await get('sky', {}); swap(D.tex, 'sky', sky)
  const order = [...new Set(['bone_paint', 'road', 'concrete_wall_008', 'modular_factory_facade_brick', 'metal_plate_02', 'veh_bus_4', 'veh_bus_3', 'veh_bus_0', 'veh_sedan_1_0', 'veh_rusty_truck_0', ...names])].filter(n => names.includes(n)); let raw
  if (!phone) { const [d, z] = await Promise.all([fetch(at + 'road.json?v=ae8b8efa').then(r => r.json()), fetch(at + 'road.bin.gz?v=ae8b8efa').then(r => r.arrayBuffer())]); const h = new Uint8Array(z, 0, 2); raw = h[0] === 31 && h[1] === 139 ? await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : z; if (quality < 2) return; D.world(d, raw); named(); if (S.box.state < 3) place(S.box); order.push(...new Set(d.pics.map(p => p.src).filter(n => n && !order.includes(n)))); await breathe() }
  for (const n of phone ? order.slice(0, 10) : order) { if (quality < (phone ? 1 : 2)) return; const [c, b] = await Promise.all([get(n, {}).catch(() => 0), BEND[n] === 0 ? 0 : get(n + '_n', { srgb: false }).catch(() => 0)]); let old; for (const p of D.pics) if (p.src === n) { if (c) { old = p.t; p.t = c } if (b) { p.n = b; p.k = BEND[n] ?? 1.3 } } if (old && c) setTimeout(() => D.gl.deleteTexture(old), 500); await breathe() } S.fine = true
}
async function start() {
  theatre(); if (calm) throw new Error('calm'); D = new Draw(canvas); D.ready(); const at = 'world/', say = p => $('#load').style.setProperty('--p', p); say(.08)
  const [d, z] = await Promise.all([fetch(at + 'road.json?v=ae8b8efa').then(r => r.json()), fetch(at + 'road.bin.gz?v=ae8b8efa').then(r => { if (!r.ok) throw new Error('road ' + r.status); return r.arrayBuffer() })]); say(.45)
  const head = new Uint8Array(z, 0, 2), raw = head[0] === 31 && head[1] === 139 ? await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : z; D.world(d, raw); say(.6)      // some hosts open it themselves on the way
  const get = async (n, o) => D.picture(await load(at + n + '.webp?v=ae8b8efa'), o); D.tex.level = D.picture(new ImageData(new Uint8ClampedArray([128, 128, 210, 255]), 1, 1), { srgb: false }); [D.tex.sky, D.tex.bump, D.tex.people, D.tex.ground] = await Promise.all([get('sky', { clamp: false }), get('asphalt_bump', { srgb: false }), get('people', { srgb: false, clamp: true }), get('ground', { srgb: false, clamp: true, mips: false })]); let done = 0; const names = [...new Set(d.pics.map(p => p.src).filter(Boolean))]
  const first = names.filter(n => /road|wall|layers|metal|bus|sedan_1|truck_0|brick|covered/.test(n)), later = names.filter(n => !first.includes(n)), fill = async n => { const t = await get(n, {}); D.pics.forEach(p => { if (p.src === n) p.t = t }); say(.6 + .4 * ++done / first.length) }; await Promise.all(first.map(fill))
  setUp(d.info); count(12); S.screen.t = D.picture(await load('img/film.jpg'), { srgb: false, clamp: true, mips: false }); D.dark = 1; portrait = innerHeight > innerWidth; if (portrait || /Mobi|Android/.test(navigator.userAgent)) { quality = 1; D.quality = 1 } fit(); hands()
  sections = $$('.beat').map(e => { const b = { e: $('.in', e), a: +e.dataset.a, b: +e.dataset.b, i: +(e.dataset.i || 5), o: +(e.dataset.o || 5), was: -1, side: e.classList.contains('left') || e.classList.contains('low') ? 1 : e.classList.contains('right') ? -1 : 0 }; e.style.setProperty('--a', b.a); return b }); if (body.classList.contains('still') && scrollY > 40) return; body.classList.remove('still'); body.classList.add('live'); scrolled(); u = uTo; running = true; t0 = performance.now(); requestAnimationFrame(step); Promise.all(later.map(fill)).then(() => setTimeout(finer, ask.has('fine') ? 0 : 2500, names))
  S.posters.forEach((p, i) => load(`img/p${i + 1}.webp?v=ae8b8efa`).then(m => { p.t = D.picture(m, { srgb: false, clamp: true }) }, () => { })); film = $('#reel'); new IntersectionObserver(([e]) => { filmOn = e.isIntersecting; if (filmOn) { if (!film.src) film.src = film.dataset.src; film.play().catch(() => { }) } else film.pause() }, { rootMargin: '60% 0px' }).observe($('#films')); for (const n of ['mauler', 'dragon', 'haze', 'above']) get(n, { srgb: false, clamp: true }).then(t => { D.tex[n] = t }, () => { }); window.ROAD = { D, S, go: v => { uTo = u = v } }
}
start().catch(e => { if (e.message !== 'calm') console.warn('The road stays a picture:', e.message); body.classList.add('still') })
