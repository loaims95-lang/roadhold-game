// Draws the road. Written for this one place: no library, nothing fetched from anybody else.
// Metres. x to the right, y along the road, z up, as in the files it reads.
const LIGHTS = 6
const COMMON = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec3 uEye; uniform float uTime, uHaze; uniform vec3 uSun; uniform sampler2D uSky;
uniform vec4 uL[${LIGHTS}]; uniform vec3 uC[${LIGHTS}];
vec3 air(vec3 d){ float s=max(dot(d,uSun),0.); return mix(vec3(.026,.036,.056),vec3(.175,.098,.066),pow(s,3.)*.95)+vec3(1.,.44,.17)*pow(s,16.)*.26+vec3(1.,.62,.32)*pow(s,220.)*.55; }
vec3 hazed(vec3 c, vec3 p){ vec3 v=p-uEye; float r=length(v); float f=1.-exp(-pow(r*uHaze,1.35)); f*=mix(1.,.62,smoothstep(8.,34.,p.z)); return mix(c,air(v/r),clamp(f,0.,1.)); }
vec3 lamps(vec3 p, vec3 n){ vec3 o=vec3(0.); for(int i=0;i<${LIGHTS};i++){ vec3 v=uL[i].xyz-p; float d2=dot(v,v), r=uL[i].w; float w=max(0.,1.-d2/(r*r)); o+=uC[i]*w*w*(.25+.75*max(dot(n,normalize(v)),0.))/(1.+d2*.16); } return o; }
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return ns(p)*.5+ns(p*2.03+7.)*.25+ns(p*4.1+3.)*.125+ns(p*8.3)*.0625; }
`
const VS_BODY = COMMON + `
layout(location=0) in vec3 aP; layout(location=1) in vec2 aU; layout(location=2) in vec3 aL;
uniform mat4 uVP,uM; uniform vec3 uLo,uSz; uniform vec2 uUl,uUs; out vec3 vW; out vec2 vU; out vec3 vL;
void main(){ vec4 w=uM*vec4(uLo+aP*uSz,1.); vW=w.xyz; vU=uUl+aU*uUs; vL=aL*aL*6.; gl_Position=uVP*w; }`
// how a surface is bent, out of a picture, without the model having to know which way its picture lies
const BENT = `
vec3 bent(vec3 n, vec3 p, vec2 uv, vec2 m, float k){ vec3 a=dFdx(p), b=dFdy(p); vec2 c=dFdx(uv), d=dFdy(uv); vec3 x=cross(b,n), y=cross(n,a); vec3 t=x*c.x+y*d.x, u=x*c.y+y*d.y; float i=inversesqrt(max(dot(t,t),dot(u,u))+1e-12); return normalize(n+(t*m.x+u*m.y)*i*k); }
// the light was kept without its direction; most of it comes from ahead and above
float turned(vec3 b, vec3 n){ vec3 l=normalize(vec3(0.,.62,.78)), k=normalize(vec3(0.,-.55,.62)); float o=.42+.42*max(dot(n,l),0.)+.30*max(dot(n,k),0.); return clamp((.42+.42*max(dot(b,l),0.)+.30*max(dot(b,k),0.))/o+dot(b-n,vec3(.5,.35,.9))*.75,.12,2.4); }
`
const FS_BODY = COMMON + BENT + `
in vec3 vW; in vec2 vU; in vec3 vL; uniform sampler2D uT,uN; uniform vec3 uTint; uniform float uClip,uBent; out vec4 o;
void main(){ if(uClip>0.&&vW.z<0.02) discard; vec3 a=texture(uT,vU).rgb*uTint; vec3 v=normalize(vW-uEye), n=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(n,v)>0.) n=-n; vec3 L=vL*1.75+vec3(.010,.014,.024); vec3 c; vec3 b=n; float rough=.8;
 if(uBent>0.){ vec3 m=texture(uN,vU).rgb; rough=m.b; b=bent(n,vW,vU,(m.rg-.5)*2.,uBent); L*=turned(b,n); }
 vec3 r=reflect(v,b); float f=.04+.96*pow(1.-max(dot(b,-v),0.),5.), s=(1.-rough); float lum=dot(vL,vec3(.33)); vec3 env=air(normalize(vec3(r.xy,abs(r.z)+.02)));
 c=a*(L+lamps(vW,b))+env*f*(.25+2.2*s*s)*min(1.,lum*3.+.05)+vec3(1.,.72,.45)*pow(max(dot(r,normalize(vec3(0.,.35,.94))),0.),mix(6.,60.,s))*lum*(.05+s*s*.8);
 o=vec4(hazed(c,vW),1.); }`
const FS_ROAD = COMMON + `
in vec3 vW; in vec2 vU; in vec3 vL; uniform sampler2D uT,uB,uR,uG,uD; uniform vec2 uPx; uniform float uWet,uGrain; uniform vec2 uSpan; out vec4 o;
void main(){ vec3 a=texture(uT,vU).rgb; if(uGrain>0.){ float g=texture(uD,vW.xy/2.6).r/.30; float g2=texture(uD,vW.yx/.83+.37).r/.30; a*=mix(1.,g*mix(1.,g2,.5),.8); } vec3 b=texture(uB,vW.xy/2.6).rgb-.5; vec3 v=vW-uEye; float r=length(v); v/=r;
 vec3 q=texture(uG,vec2(vW.x/17.+.5,(vW.y-uSpan.x)/uSpan.y)).rgb; vec3 L=q*q*6.*1.75+vec3(.010,.014,.024);
 float w0=fbm(vW.xy*vec2(.34,.16)+3.)+.10*smoothstep(5.,8.,abs(vW.x)); float pool=smoothstep(.485,.575,w0+b.x*.22); float damp=smoothstep(.36,.52,w0);
 vec3 n=normalize(vec3(b.xy*mix(5.,.20,pool)+(vec2(ns(vW.xy*1.7+uTime*.35),ns(vW.yx*1.7-uTime*.3))-.5)*.018*pool,1.)); a*=mix(1.,.50,damp)*mix(1.,.75,pool);
 vec3 c=a*(L*(1.+dot(b.xy,vec2(2.,5.))*(1.-pool))+lamps(vW,n));
 if(uWet>0.){ vec2 s=gl_FragCoord.xy*uPx; float rough=mix(mix(1.,.62,damp),.05,pool); vec2 k=vec2(n.x*.10,abs(n.y)*.10)*(1./(1.+r*.06)); vec3 m=vec3(0.); float w=0.;
  for(int i=0;i<8;i++){ float t=(float(i)+h1(gl_FragCoord.xy+float(i)*7.3))/8.; float g=1.-t*.75; m+=texture(uR,s+k+vec2((h1(gl_FragCoord.yx+float(i)*3.1)-.5)*rough*.012,-t*rough*.17)).rgb*g; w+=g; } m/=w;
  float f=mix(.035,1.,pow(1.-max(-v.z,0.),4.)); c=c*(1.-f*.6*pool)+m*f*mix(mix(.22,.62,damp),1.15,pool)*uWet; }
 o=vec4(hazed(c,vW),1.); }`
const VS_SKY = COMMON + `out vec3 vD; uniform mat4 uInv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; vec4 a=uInv*vec4(p,1.,1.); vD=a.xyz/a.w-uEye; gl_Position=vec4(p,.99999,1.); }`
const FS_SKY = COMMON + `in vec3 vD; out vec4 o; void main(){ vec3 d=normalize(vD); if(d.z<0.) d.z=-d.z; float e=asin(clamp(d.z,0.,1.)); float a=atan(d.x,d.y); vec3 c=texture(uSky,vec2(.5+a/6.2832+uTime*.0004,1.-(1.-e/1.5708)*.947)).rgb; c=pow(c,vec3(2.1))*vec3(.135,.118,.150); float h=exp(-e*5.2); o=vec4(mix(c,air(d),clamp(h*1.15,0.,1.))+vec3(1.,.42,.16)*pow(max(dot(d,uSun),0.),40.)*.16,1.); }`
// people and other flat pictures that turn to you
const VS_MAN = COMMON + `layout(location=0) in vec2 aQ; layout(location=1) in vec4 aA; layout(location=2) in vec4 aB; layout(location=3) in vec4 aC; uniform mat4 uVP; uniform vec3 uRight,uUp; out vec2 vU; out vec3 vW; out vec4 vC; out float vH;
void main(){ vec3 up=normalize(mix(vec3(0,0,1),uUp,.55)); vec3 p=aA.xyz+uRight*(aQ.x-.5)*aA.w*.75*aB.z+up*((aQ.y-.079)*aA.w); vW=p; vH=aQ.y; vU=vec2((aB.x+aQ.x)/8.,1.-(aB.y+1.-aQ.y)/9.); vC=aC; gl_Position=uVP*vec4(p,1.); }`
const FS_MAN = COMMON + `in vec2 vU; in vec3 vW; in vec4 vC; in float vH; uniform sampler2D uT; uniform float uClip; out vec4 o; void main(){ vec4 t=texture(uT,vU); if(t.a<.06||(uClip>0.&&vW.z<.0)) discard; vec3 a=t.rgb*t.rgb; vec3 c=a*(vec3(1.62,1.66,1.80)+lamps(vW,normalize(uEye-vW))*4.)*vC.rgb+vC.a*vec3(1.,.55,.2)*t.a*.6; c*=mix(.72,1.12,smoothstep(.05,.95,vH)); o=vec4(hazed(c,vW)*t.a,t.a); }`
// a shadow lies on the road and points at you: the sun is behind them
const VS_SHD = COMMON + `layout(location=0) in vec2 aQ; layout(location=1) in vec4 aA; layout(location=2) in vec4 aB; uniform mat4 uVP; out vec2 vQ; out float vK; void main(){ vec2 q=aQ*2.-1.; vec2 p=aA.xy+vec2(q.x*aA.z,q.y*aA.w-aA.w*aB.y); vQ=q; vK=aB.x; gl_Position=uVP*vec4(p,.012,1.); }`
const FS_SHD = COMMON + `in vec2 vQ; in float vK; out vec4 o; void main(){ float a=max(0.,1.-dot(vQ,vQ)); o=vec4(0.,0.,0.,a*vK*(vQ.y<0.?1.:1.)); }`
// light: sparks, tracers, glows. A line from a to b with a width, or a ball when both are one
const VS_LIT = COMMON + `layout(location=0) in vec2 aQ; layout(location=1) in vec4 aA; layout(location=2) in vec4 aB; layout(location=3) in vec4 aC; uniform mat4 uVP; out vec2 vQ; out vec4 vC; out vec3 vW;
void main(){ vec3 d=aB.xyz-aA.xyz; float l=length(d); vec3 m=mix(aA.xyz,aB.xyz,aQ.y); vec3 v=normalize(uEye-m); vec3 y=l>1e-4?d/l:normalize(cross(vec3(1,0,.001),v)); vec3 x=normalize(cross(y,v)); if(l<=1e-4) y=normalize(cross(v,x)); vec3 p=m+x*(aQ.x-.5)*2.*aA.w+y*(aQ.y-.5)*2.*aA.w; vQ=aQ*2.-1.; vC=aC; vW=p; gl_Position=uVP*vec4(p,1.); }`
const FS_LIT = COMMON + `in vec2 vQ; in vec4 vC; in vec3 vW; out vec4 o; void main(){ float r=length(vQ); float a=max(0.,1.-r); a*=a; float d=length(vW-uEye); o=vec4(vC.rgb*a*vC.a*exp(-pow(d*uHaze*.8,1.4)),0.); }`
// panels: gate boards, their curtains, the film, the light boxes
const VS_PAN = COMMON + `layout(location=0) in vec2 aQ; uniform mat4 uVP; uniform vec3 uO,uX,uZ; out vec2 vU; out vec3 vW; void main(){ vec3 p=uO+uX*aQ.x+uZ*aQ.y; vW=p; vU=aQ; gl_Position=uVP*vec4(p,1.); }`
const FS_PAN = COMMON + `in vec2 vU; in vec3 vW; uniform sampler2D uT; uniform vec3 uTint; uniform int uKind; uniform float uGain; out vec4 o;
void main(){ vec3 c; float a=1.; if(uKind==1){ float e=pow(1.-vU.y,2.)*.10+pow(vU.y,6.)*.55; float s=.75+.25*sin(vU.y*46.-uTime*5.); float edge=smoothstep(0.,.04,vU.x)*smoothstep(1.,.96,vU.x); c=uTint*(e*s+.09)*edge; a=0.; o=vec4(c*uGain,0.); return; }
 vec4 t=texture(uT,vU); if(uKind==0){ c=t.rgb*uTint*uGain; } else if(uKind==2){ vec2 g=fract(vU*vec2(240.,135.)); float d=.55+.45*smoothstep(.62,.3,length(g-.5)); float near=smoothstep(26.,9.,length(vW-uEye)); c=pow(t.rgb,vec3(2.2))*mix(1.,d*1.25,near*.8)*uGain; } else { vec2 q=abs(vU-.5)*2.; float v=1.-.18*pow(max(q.x,q.y),6.); c=pow(t.rgb,vec3(2.2))*v*uGain; }
 o=vec4(hazed(c,vW),1.); }`
const VS_FULL = `#version 300 es
out vec2 vU; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vU=p; gl_Position=vec4(p*2.-1.,0.,1.); }`
const FS_DOWN = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uT; uniform vec2 uPx; uniform float uFirst; out vec4 o; void main(){ vec3 c=texture(uT,vU).rgb*4.; c+=texture(uT,vU+uPx).rgb+texture(uT,vU-uPx).rgb+texture(uT,vU+vec2(uPx.x,-uPx.y)).rgb+texture(uT,vU-vec2(uPx.x,-uPx.y)).rgb; c/=8.; if(uFirst>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(0.,l-.72)/max(l,1e-4); c=min(c,vec3(6.)); } o=vec4(c,1.); }`
const FS_UP = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uT; uniform vec2 uPx; out vec4 o; void main(){ vec3 c=texture(uT,vU+uPx*vec2(-2,0)).rgb+texture(uT,vU+uPx*vec2(2,0)).rgb+texture(uT,vU+uPx*vec2(0,-2)).rgb+texture(uT,vU+uPx*vec2(0,2)).rgb; c+=2.*(texture(uT,vU+uPx).rgb+texture(uT,vU-uPx).rgb+texture(uT,vU+vec2(uPx.x,-uPx.y)).rgb+texture(uT,vU-vec2(uPx.x,-uPx.y)).rgb); o=vec4(c/12.,1.); }`
const FS_LAST = `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uT,uG; uniform float uTime,uHurt,uDark; uniform vec2 uSize; out vec4 o;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){ vec2 q=vU-.5; float e=dot(q,q); vec3 c=vec3(texture(uT,vU+q*e*.006).r,texture(uT,vU).g,texture(uT,vU-q*e*.006).b); c+=texture(uG,vU).rgb*.62; c*=1.62*(1.-uDark);
 c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.16); c=mix(c*vec3(.86,.98,1.16),c*vec3(1.05,1.,.94),smoothstep(0.,.42,l)); c=mix(c,c*c*(3.-2.*c),.35); c*=1.-e*.95; c=mix(c,vec3(.55,.02,.01),uHurt*smoothstep(.10,.55,e)); c=pow(clamp(c,0.,1.),vec3(1./2.2)); c+=(h(vU*uSize+fract(uTime)*91.7)-.5)*.045; o=vec4(c,1.); }`

const M = {      // column by column, as the graphics card wants them
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s } return o },
  lens(fovy, aspect, n, f) { const t = 1 / Math.tan(fovy / 2); return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]) },
  look(e, a) { const z = V.unit(V.sub(e, a)), x = V.unit(V.cross([0, 0, 1], z)), y = V.cross(z, x); return { m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]), x, y, z } },
  inv(m) { const a = Array.from(m), o = new Float32Array(16), b = []; b[0] = a[0] * a[5] - a[1] * a[4]; b[1] = a[0] * a[6] - a[2] * a[4]; b[2] = a[0] * a[7] - a[3] * a[4]; b[3] = a[1] * a[6] - a[2] * a[5]; b[4] = a[1] * a[7] - a[3] * a[5]; b[5] = a[2] * a[7] - a[3] * a[6]; b[6] = a[8] * a[13] - a[9] * a[12]; b[7] = a[8] * a[14] - a[10] * a[12]; b[8] = a[8] * a[15] - a[11] * a[12]; b[9] = a[9] * a[14] - a[10] * a[13]; b[10] = a[9] * a[15] - a[11] * a[13]; b[11] = a[10] * a[15] - a[11] * a[14]
    const d = 1 / (b[0] * b[11] - b[1] * b[10] + b[2] * b[9] + b[3] * b[8] - b[4] * b[7] + b[5] * b[6]); o[0] = (a[5] * b[11] - a[6] * b[10] + a[7] * b[9]) * d; o[1] = (a[2] * b[10] - a[1] * b[11] - a[3] * b[9]) * d; o[2] = (a[13] * b[5] - a[14] * b[4] + a[15] * b[3]) * d; o[3] = (a[10] * b[4] - a[9] * b[5] - a[11] * b[3]) * d; o[4] = (a[6] * b[8] - a[4] * b[11] - a[7] * b[7]) * d; o[5] = (a[0] * b[11] - a[2] * b[8] + a[3] * b[7]) * d; o[6] = (a[14] * b[2] - a[12] * b[5] - a[15] * b[1]) * d; o[7] = (a[8] * b[5] - a[10] * b[2] + a[11] * b[1]) * d; o[8] = (a[4] * b[10] - a[5] * b[8] + a[7] * b[6]) * d; o[9] = (a[1] * b[8] - a[0] * b[10] - a[3] * b[6]) * d; o[10] = (a[12] * b[4] - a[13] * b[2] + a[15] * b[0]) * d; o[11] = (a[9] * b[2] - a[8] * b[4] - a[11] * b[0]) * d; o[12] = (a[5] * b[7] - a[4] * b[9] - a[6] * b[6]) * d; o[13] = (a[0] * b[9] - a[1] * b[7] + a[2] * b[6]) * d; o[14] = (a[13] * b[1] - a[12] * b[3] - a[14] * b[0]) * d; o[15] = (a[8] * b[3] - a[9] * b[1] + a[10] * b[0]) * d; return o },
  from(p, rx = 0, ry = 0, rz = 0, about = [0, 0, 0]) { const [a, b, c, d, e, f] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)]; const m = [c * e, c * f, -d, b * d * e - a * f, b * d * f + a * e, b * c, a * d * e + b * f, a * d * f - b * e, a * c]; const t = k => p[k] + about[k] - (m[k] * about[0] + m[3 + k] * about[1] + m[6 + k] * about[2]); return new Float32Array([m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, t(0), t(1), t(2), 1]) }
}
const V = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }, mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t) }

export { M, V }
export class Draw {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!gl) throw new Error('no webgl2')
    this.canvas = canvas; this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); gl.getExtension('OES_texture_float_linear'); this.aniso = gl.getExtension('EXT_texture_filter_anisotropic')
    const make = (v, f) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h) } gl.linkProgram(p); return { p, u: new Map() } }
    this.P = { body: make(VS_BODY, FS_BODY), road: make(VS_BODY, FS_ROAD), sky: make(VS_SKY, FS_SKY), man: make(VS_MAN, FS_MAN), lit: make(VS_LIT, FS_LIT), shd: make(VS_SHD, FS_SHD), pan: make(VS_PAN, FS_PAN), down: make(VS_FULL, FS_DOWN), up: make(VS_FULL, FS_UP), last: make(VS_FULL, FS_LAST) }
    this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW)
    this.none = gl.createVertexArray(); this.many = [this.swarm(320), this.swarm(1500), this.swarm(700)]; this.flat = gl.createVertexArray(); gl.bindVertexArray(this.flat); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null)
    this.lights = []; this.scale = 1; this.wet = 1; this.shift = [0, 0]; this.haze = 0.0092; this.sun = V.unit([-0.09, 1, 0.115]); this.time = 0; this.hurt = 0; this.dark = 0; this.tex = {}; this.quality = 2; this.places = []; this.loose = {}
  }
  ready() { const gl = this.gl; for (const k in this.P) if (!gl.getProgramParameter(this.P[k].p, gl.LINK_STATUS)) { const s = gl.getAttachedShaders(this.P[k].p).map(h => gl.getShaderInfoLog(h)).join('\n'); throw new Error(k + ': ' + s + gl.getProgramInfoLog(this.P[k].p)) } }
  swarm(most) { const gl = this.gl, a = gl.createVertexArray(), b = gl.createBuffer(), d = new Float32Array(most * 12); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i + 1, 1) } gl.bindVertexArray(null); return { a, b, d, n: 0, most } }
  put(s, ...v) { if (s.n >= s.most) return; s.d.set(v, s.n++ * 12) }
  man(x, y, z, high, frame, row, flip, r = 1, g = 1, b = 1, hot = 0) { this.put(this.many[0], x, y, z, high, frame, row, flip, 0, r, g, b, hot) }
  shade(x, y, wide, long, dark, back = 0) { this.put(this.many[2], x, y, wide, long, dark, back, 0, 0, 0, 0, 0, 0) }
  glow(a, b, wide, r, g, bl, k = 1) { this.put(this.many[1], a[0], a[1], a[2], wide, b[0], b[1], b[2], 0, r, g, bl, k) }
  u(p, n) { let l = p.u.get(n); if (l === undefined) { l = this.gl.getUniformLocation(p.p, n); p.u.set(n, l) } return l }
  picture(img, { srgb = true, clamp = false, flip = true, mips = true } = {}) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); if (mips) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (clamp) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE) } if (this.aniso && mips) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 6); return t }
  refresh(t, img) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img) }
  plain(c) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); const g = v => Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055)); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([g(c[0]), g(c[1]), g(c[2]), 255])); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); return t }
  /// the packed road: see pack.py
  world(d, raw) {
    const old = this.pics || [], gl = this.gl; for (const q of this.places) gl.deleteVertexArray(q.a); this.places = []; const mine = this.loose; this.loose = {}
    const { nv, nl, ni } = d, U = new Uint8Array(raw); let at = 0; const v = new Uint16Array(nv * 6), l = new Uint8Array(nl * 4), ix = new Uint16Array(ni)
    for (const k of [0, 1, 2, 4, 5]) { let s = 0; for (let i = 0; i < nv; i++) { s = (s + (U[at + i] | U[at + nv + i] << 8)) & 65535; v[i * 6 + k] = s } at += nv * 2 }
    for (let k = 0; k < 3; k++) { let s = 0; for (let i = 0; i < nl; i++) { s = (s + U[at + i]) & 255; l[i * 4 + k] = s } at += nl }
    { let s = 0; for (let i = 0; i < ni; i++) { s = (s + (U[at + i] | U[at + ni + i] << 8)) & 65535; ix[i] = s } }
    const B = (t, a) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, a, gl.STATIC_DRAW); return b }; gl.bindVertexArray(null); const bv = B(gl.ARRAY_BUFFER, v), bl = B(gl.ARRAY_BUFFER, l), bi = B(gl.ELEMENT_ARRAY_BUFFER, ix)
    for (const i of d.insts) {
      const g = d.geoms[i.g], a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, bv); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, true, 12, g.v * 12); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_SHORT, true, 12, g.v * 12 + 8); gl.bindBuffer(gl.ARRAY_BUFFER, bl); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.UNSIGNED_BYTE, true, 4, i.l * 4); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi)
      const m = i.m, mat = new Float32Array([m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, m[9], m[10], m[11], 1]), mid = [0, 1, 2].map(k => g.lo[k] + g.sz[k] / 2), c = [0, 1, 2].map(k => mat[k] * mid[0] + mat[4 + k] * mid[1] + mat[8 + k] * mid[2] + mat[12 + k]), size = Math.hypot(mat[0], mat[1], mat[2])
      const p = { a, g, m: mat, c, r: Math.hypot(...g.sz) / 2 * size, road: g.parts.some(q => d.pics[q[0]].src === 'road') }; if (i.as) this.loose[i.as] = p; else this.places.push(p)
    }
    gl.bindVertexArray(null); this.pics = d.pics.map(q => { const o = q.src && old.find(p => p.src === q.src); return { t: o ? o.t : q.flat ? this.plain(q.flat) : this.plain([.2, .18, .16]), n: o?.n, k: o?.k ?? 1, tint: q.tint || [1, 1, 1], src: q.src } }); for (const k in mine) { const a = mine[k], b = this.loose[a.like || k]; if (b) this.loose[k] = { ...b, m: a.m, c: a.c, r: a.r, shown: a.shown, like: a.like } } this.loose = Object.assign(this.loose)
  }
  size(w, h) {
    const gl = this.gl; if (this.w === w && this.h === h && this.madeFor === this.quality) return; this.w = w; this.h = h; this.madeFor = this.quality; this.canvas.width = w; this.canvas.height = h; for (const f of this.fb || []) { gl.deleteFramebuffer(f.f); f.t && gl.deleteTexture(f.t); f.r && f.r.forEach(r => gl.deleteRenderbuffer(r)) } this.fb = []
    const kind = this.hdr ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE]
    const target = (w, h, depth) => { const f = gl.createFramebuffer(), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, kind[0], w, h, 0, kind[1], kind[2], null); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); const r = []; if (depth) { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, b); r.push(b) } const o = { f, t, w, h, r }; this.fb.push(o); return o }
    const smooth = Math.min(this.quality > 1 ? 4 : this.quality > 0 ? 2 : 0, gl.getParameter(gl.MAX_SAMPLES)); this.main = target(w, h, smooth === 0); this.rough = null
    if (smooth) { const f = gl.createFramebuffer(), r = [gl.createRenderbuffer(), gl.createRenderbuffer()]; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.bindRenderbuffer(gl.RENDERBUFFER, r[0]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smooth, kind[0], w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, r[0]); gl.bindRenderbuffer(gl.RENDERBUFFER, r[1]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smooth, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r[1]); const o = { f, w, h, r }; this.fb.push(o); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) this.rough = o; else { this.main = target(w, h, true) } }
    const k = this.quality > 1 ? 2 : 3; this.mirror = target(Math.max(2, w / k | 0), Math.max(2, h / k | 0), true); this.blur = []; let a = w, b = h; for (let i = 0; i < 5; i++) { a = Math.max(2, a / 2 | 0); b = Math.max(2, b / 2 | 0); this.blur.push(target(a, b, false)) }
  }
  common(p, eye) { const gl = this.gl; gl.useProgram(p.p); gl.uniform3fv(this.u(p, 'uEye'), eye); gl.uniform1f(this.u(p, 'uTime'), this.time); gl.uniform1f(this.u(p, 'uHaze'), this.haze); gl.uniform3fv(this.u(p, 'uSun'), this.sun); gl.uniform4fv(this.u(p, 'uL'), this.la); gl.uniform3fv(this.u(p, 'uC'), this.lc); gl.uniformMatrix4fv(this.u(p, 'uVP'), false, this.VP) }
  bind(p, n, unit, t) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(this.u(p, n), unit) }
  scene(eye, view, mirrored) {
    const gl = this.gl, far = mirrored ? 70 : 150, seen = q => { const v = V.sub(q.c, eye), z = -V.dot(v, view.z); if (z < -q.r || z - q.r > far) return false; const x = Math.abs(V.dot(v, view.x)), y = Math.abs(V.dot(v, view.y)); return x < z * this.tx * (1 + Math.abs(this.shift[0])) + q.r * 1.5 && y < z * this.ty * (1 + Math.abs(this.shift[1])) + q.r * 1.5 }
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); let drawn = 0; const list = this.places.filter(seen).concat(Object.values(this.loose).filter(q => q.shown && seen(q))), roads = []
    let p = this.P.body; this.common(p, eye); gl.uniform1f(this.u(p, 'uClip'), mirrored ? 1 : 0); const by = new Map(); for (const q of list) { if (q.road) { roads.push(q); continue } for (const s of q.g.parts) { let a = by.get(s[0]); if (!a) by.set(s[0], a = []); a.push([q, s]) } }
    const one = (p, q, s) => { gl.bindVertexArray(q.a); gl.uniformMatrix4fv(this.u(p, 'uM'), false, q.m); gl.uniform3fv(this.u(p, 'uLo'), q.g.lo); gl.uniform3fv(this.u(p, 'uSz'), q.g.sz); gl.uniform2fv(this.u(p, 'uUl'), q.g.ul); gl.uniform2fv(this.u(p, 'uUs'), q.g.us); gl.drawElements(gl.TRIANGLES, s[2], gl.UNSIGNED_SHORT, s[1] * 2); drawn++ }
    for (const [k, a] of by) { const q = this.pics[k]; this.bind(p, 'uT', 0, q.t); this.bind(p, 'uN', 1, q.n || this.tex.level); gl.uniform1f(this.u(p, 'uBent'), q.n && !mirrored ? q.k : 0); gl.uniform3fv(this.u(p, 'uTint'), q.tint); for (const [q, s] of a) one(p, q, s) }
    if (!mirrored && roads.length) { p = this.P.road; this.common(p, eye); this.bind(p, 'uT', 0, this.pics.find(q => q.src === 'road').t); this.bind(p, 'uB', 1, this.tex.bump); this.bind(p, 'uR', 2, this.mirror.t); this.bind(p, 'uG', 3, this.tex.ground); this.bind(p, 'uD', 4, this.tex.grain || this.tex.bump); gl.uniform1f(this.u(p, 'uGrain'), this.tex.grain ? 1 : 0); gl.uniform2f(this.u(p, 'uSpan'), -20, 320); gl.uniform2f(this.u(p, 'uPx'), 1 / this.w, 1 / this.h); gl.uniform1f(this.u(p, 'uWet'), this.wet); for (const q of roads) for (const s of q.g.parts) one(p, q, s) }
    p = this.P.sky; this.common(p, eye); gl.uniformMatrix4fv(this.u(p, 'uInv'), false, M.inv(this.VP)); this.bind(p, 'uSky', 0, this.tex.sky); gl.bindVertexArray(this.none); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true)
    p = this.P.pan; this.common(p, eye); gl.bindVertexArray(this.flat); const pan = q => { gl.uniform3fv(this.u(p, 'uO'), q.o); gl.uniform3fv(this.u(p, 'uX'), q.x); gl.uniform3fv(this.u(p, 'uZ'), q.z); gl.uniform3fv(this.u(p, 'uTint'), q.tint || [1, 1, 1]); gl.uniform1i(this.u(p, 'uKind'), q.kind); gl.uniform1f(this.u(p, 'uGain'), q.gain ?? 1); this.bind(p, 'uT', 0, q.t || this.tex.bump); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }
    const pans = this.panels.filter(q => Math.abs(q.o[1] - eye[1]) < far); for (const q of pans) if (q.kind !== 1) pan(q)
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const h = this.many[2]; if (h.n && !mirrored) { gl.depthMask(false); p = this.P.shd; this.common(p, eye); gl.bindVertexArray(h.a); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, h.n); gl.depthMask(true) }
    const s = this.many[0]; if (s.n) { p = this.P.man; this.common(p, eye); gl.uniform3fv(this.u(p, 'uRight'), view.x); gl.uniform3fv(this.u(p, 'uUp'), mirrored ? [0, 0, 1] : view.y); gl.uniform1f(this.u(p, 'uClip'), 0); this.bind(p, 'uT', 0, this.tex.people); gl.bindVertexArray(s.a); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.n) }
    gl.depthMask(false); p = this.P.pan; gl.useProgram(p.p); gl.bindVertexArray(this.flat); for (const q of pans) if (q.kind === 1) pan(q)
    const g = this.many[1]; if (g.n) { p = this.P.lit; this.common(p, eye); gl.bindVertexArray(g.a); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, g.n) } gl.depthMask(true); gl.disable(gl.BLEND); return drawn
  }
  /// shift: the picture moves aside for the words, without turning the eye
  frame(eye, at, fov, seconds) {
    const gl = this.gl; this.time += seconds; for (const s of this.many) { gl.bindBuffer(gl.ARRAY_BUFFER, s.b); if (s.n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.d, 0, s.n * 12) }
    const L = this.lights.slice(0, LIGHTS); while (L.length < LIGHTS) L.push([0, 0, -99, 1, 0, 0, 0]); this.la = new Float32Array(L.flatMap(l => l.slice(0, 4))); this.lc = new Float32Array(L.flatMap(l => l.slice(4, 7)))
    const lens = M.lens(fov, this.w / this.h, 0.06, 400), view = M.look(eye, at); lens[8] = -this.shift[0]; lens[9] = -this.shift[1]; this.ty = Math.tan(fov / 2); this.tx = this.ty * this.w / this.h
    if (this.wet > 0) { const e2 = [eye[0], eye[1], -eye[2]], flip = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1]); this.VP = M.mul(M.mul(lens, view.m), flip); const v2 = { x: [view.x[0], view.x[1], -view.x[2]], y: [view.y[0], view.y[1], -view.y[2]], z: [view.z[0], view.z[1], -view.z[2]] }; gl.bindFramebuffer(gl.FRAMEBUFFER, this.mirror.f); gl.viewport(0, 0, this.mirror.w, this.mirror.h); gl.clear(gl.DEPTH_BUFFER_BIT); this.scene(e2, v2, true) }
    this.VP = M.mul(lens, view.m); const into = this.rough || this.main; gl.bindFramebuffer(gl.FRAMEBUFFER, into.f); gl.viewport(0, 0, this.w, this.h); gl.clear(gl.DEPTH_BUFFER_BIT); this.drawn = this.scene(eye, view, false)
    if (this.rough) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.rough.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.main.f); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST) }
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.none); let from = this.main, p = this.P.down; gl.useProgram(p.p); this.blur.forEach((b, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this.bind(p, 'uT', 0, from.t); gl.uniform2f(this.u(p, 'uPx'), .75 / b.w, .75 / b.h); gl.uniform1f(this.u(p, 'uFirst'), i ? 0 : 1); gl.drawArrays(gl.TRIANGLES, 0, 3); from = b })
    p = this.P.up; gl.useProgram(p.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = this.blur.length - 1; i > 0; i--) { const b = this.blur[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, b.f); gl.viewport(0, 0, b.w, b.h); this.bind(p, 'uT', 0, this.blur[i].t); gl.uniform2f(this.u(p, 'uPx'), .5 / b.w, .5 / b.h); gl.drawArrays(gl.TRIANGLES, 0, 3) } gl.disable(gl.BLEND)
    p = this.P.last; gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); this.bind(p, 'uT', 0, this.main.t); this.bind(p, 'uG', 1, this.blur[0].t); gl.uniform1f(this.u(p, 'uTime'), this.time); gl.uniform1f(this.u(p, 'uHurt'), this.hurt); gl.uniform1f(this.u(p, 'uDark'), this.dark); gl.uniform2f(this.u(p, 'uSize'), this.w, this.h); gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.eye = eye; this.view = view
  }
  /// where a place in the world is on the glass, in shares of it
  onGlass(q) { const m = this.VP, c = [0, 1, 3].map(k => m[k] * q[0] + m[4 + k] * q[1] + m[8 + k] * q[2] + m[12 + k]); return c[2] > 0 ? [c[0] / c[2] * .5 + .5, .5 - c[1] / c[2] * .5] : null }
  /// which way a finger points into it
  into(x, y) { const n = (2 * x - 1 - this.shift[0]) * this.tx, m = (1 - 2 * y - this.shift[1]) * this.ty, v = this.view; return V.unit([0, 1, 2].map(k => v.x[k] * n + v.y[k] * m - v.z[k])) }
}
