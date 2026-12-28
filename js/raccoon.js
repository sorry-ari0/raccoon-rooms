// The raccoon, drawn like a 1930s rubber-hose cartoon: ink outlines, flat
// two-tone paint, pie-cut eyes, white gloves, noodle limbs, animated on twos.
import * as THREE from 'three';
import { GROOVE } from './music.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

/* ------------------------------ skeleton ------------------------------ */
// name, parent, rest position (metres, facing +z, feet on y = 0)
const TAIL = [[0, .19, -.10], [0, .165, -.18], [0, .165, -.265], [0, .20, -.35], [0, .265, -.415], [0, .345, -.45], [0, .425, -.455]];
const BONES = [
  ['hips', null, [0, .22, 0]], ['spine', 'hips', [0, .31, 0]], ['chest', 'spine', [0, .41, 0]], ['head', 'chest', [0, .5, .005]],
  ['earL', 'head', [.125, .735, 0]], ['earR', 'head', [-.125, .735, 0]],
  ['armL', 'chest', [.108, .432, .015]], ['foreL', 'armL', [.19, .362, .02]],
  ['armR', 'chest', [-.108, .432, .015]], ['foreR', 'armR', [-.19, .362, .02]],
  ['legL', 'hips', [.078, .2, 0]], ['shinL', 'legL', [.086, .118, .012]], ['footL', 'shinL', [.086, .045, 0]],
  ['legR', 'hips', [-.078, .2, 0]], ['shinR', 'legR', [-.086, .118, .012]], ['footR', 'shinR', [-.086, .045, 0]],
  ...TAIL.slice(0, 6).map((p, i) => ['tail' + i, i ? 'tail' + (i - 1) : 'hips', p]),
];
const REST = Object.fromEntries(BONES.map(b => [b[0], V(...b[2])]));
const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
const HAND = { L: V(.255, .288, .04), R: V(-.255, .288, .04) };

/* ------------------------------ body shape ------------------------------ */
const cap = (bone, a, b, ra, rb, k) => ({ t: 0, bone: BI[bone], a, b, ra, rb, k });
const ell = (bone, c, r, k) => ({ t: 1, bone: BI[bone], c, r, k });
const PRIMS = [
  ell('hips', [0, .212, -.004], [.128, .108, .116], .04),
  ell('spine', [0, .3, .002], [.112, .12, .1], .07),
  ell('chest', [0, .4, 0], [.096, .1, .086], .06),
  ell('head', [0, .625, .01], [.198, .15, .152], .035),
  ell('head', [.108, .582, .036], [.108, .082, .1], .05),
  ell('head', [-.108, .582, .036], [.108, .082, .1], .05),
  ell('head', [0, .566, .148], [.078, .052, .07], .04),
  ...[1, -1].flatMap(x => [[.612, .245, .6], [.572, .252, .548], [.535, .222, .5]].map(([a, b, c]) => cap('head', [x * .14, a, .0], [x * b, c, -.012], .042, .009, .018))),
  ell('earL', [.132, .775, -.008], [.064, .072, .032], .03),
  ell('earR', [-.132, .775, -.008], [.064, .072, .032], .03),
  ...TAIL.slice(0, 6).map((p, i) => cap('tail' + i, p, TAIL[i + 1], [.04, .06, .08, .092, .09, .074][i], [.06, .08, .092, .09, .074, .02][i], .03)),
];
function prim(p, x, y, z) {
  if (p.t) {
    const dx = x - p.c[0], dy = y - p.c[1], dz = z - p.c[2], [a, b, c] = p.r;
    const k0 = Math.hypot(dx / a, dy / b, dz / c), k1 = Math.hypot(dx / (a * a), dy / (b * b), dz / (c * c));
    return k1 < 1e-6 ? -Math.min(a, b, c) : k0 * (k0 - 1) / k1;
  }
  const ax = p.b[0] - p.a[0], ay = p.b[1] - p.a[1], az = p.b[2] - p.a[2], qx = x - p.a[0], qy = y - p.a[1], qz = z - p.a[2];
  const t = clamp((qx * ax + qy * ay + qz * az) / (ax * ax + ay * ay + az * az), 0, 1);
  return Math.hypot(qx - ax * t, qy - ay * t, qz - az * t) - lerp(p.ra, p.rb, t);
}
function sdf(x, y, z) {
  let d = 9;
  for (const p of PRIMS) {
    const e = prim(p, x, y, z), h = Math.max(p.k - Math.abs(d - e), 0) / p.k;
    d = Math.min(d, e) - h * h * p.k * .25;
  }
  return d;
}
const gradient = (x, y, z, e = .003) => {
  const n = V(sdf(x + e, y, z) - sdf(x - e, y, z), sdf(x, y + e, z) - sdf(x, y - e, z), sdf(x, y, z + e) - sdf(x, y, z - e));
  return n.normalize();
};
const frontZ = (x, y) => { let z = .35; while (z > -.2 && sdf(x, y, z) > 0) z -= .002; return z; };

let bodyGeo = null;
export function buildBody(cell = .015) {
  if (bodyGeo) return bodyGeo;
  // Surface nets: a smooth quad mesh from the distance field.
  const o = [-.34, -.03, -.57], n = [Math.ceil(.68 / cell), Math.ceil(.92 / cell), Math.ceil(.84 / cell)];
  const [nx, ny, nz] = n, f = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) f[id(i, j, k)] = sdf(o[0] + i * cell, o[1] + j * cell, o[2] + k * cell);
  const vi = new Int32Array(nx * ny * nz).fill(-1), pos = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, c = 0;
    const v = (a, b, d) => f[id(i + a, j + b, k + d)];
    const edge = (a, b) => {
      const p = v(...a), q = v(...b);
      if ((p < 0) === (q < 0)) return;
      const t = p / (p - q); sx += lerp(a[0], b[0], t); sy += lerp(a[1], b[1], t); sz += lerp(a[2], b[2], t); c++;
    };
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { edge([0, a, b], [1, a, b]); edge([a, 0, b], [a, 1, b]); edge([a, b, 0], [a, b, 1]); }
    if (!c) continue;
    let x = o[0] + (i + sx / c) * cell, y = o[1] + (j + sy / c) * cell, z = o[2] + (k + sz / c) * cell;
    for (let s = 0; s < 2; s++) { const g = gradient(x, y, z), d = sdf(x, y, z) * .8; x -= g.x * d; y -= g.y * d; z -= g.z * d; }
    vi[id(i, j, k)] = pos.length / 3; pos.push(x, y, z);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = f[id(i, j, k)] < 0;
    if (s !== f[id(i + 1, j, k)] < 0) quad(vi[id(i, j, k)], vi[id(i, j - 1, k)], vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], s);
    if (s !== f[id(i, j + 1, k)] < 0) quad(vi[id(i, j, k)], vi[id(i, j, k - 1)], vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], s);
    if (s !== f[id(i, j, k + 1)] < 0) quad(vi[id(i, j, k)], vi[id(i - 1, j, k)], vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], s);
  }
  const nv = pos.length / 3, nor = new Float32Array(nv * 3), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4), tail = new Float32Array(nv);
  for (let i = 0; i < nv; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], g = gradient(x, y, z);
    nor.set([g.x, g.y, g.z], i * 3);
    const w = {}; let dm = 9; const ds = PRIMS.map(p => { const d = prim(p, x, y, z); dm = Math.min(dm, d); return d; });
    PRIMS.forEach((p, q) => { const e = Math.exp(-(ds[q] - dm) / .016); if (e > .02) w[p.bone] = Math.max(w[p.bone] || 0, e); });
    const top = Object.entries(w).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, b) => a + b[1], 0);
    top.forEach(([b, e], q) => { si[i * 4 + q] = +b; sw[i * 4 + q] = e / sum; });
    // how far along the tail this vertex sits (for the rings)
    let bt = -1, bd = 9;
    if (z < -.09) for (let q = 0; q < 6; q++) {
      const a = TAIL[q], b = TAIL[q + 1], ax = b[1] - a[1], az = b[2] - a[2], t = clamp(((y - a[1]) * ax + (z - a[2]) * az) / (ax * ax + az * az), 0, 1);
      const d = Math.hypot(x, y - a[1] - ax * t, z - a[2] - az * t); if (d < bd) { bd = d; bt = (q + t) / 6; }
    }
    const nearest = ds.indexOf(dm), isTail = PRIMS[nearest].bone >= BI.tail0 ? smooth(-.1, -.2, z) : 0; tail[i] = isTail > 0 ? bt : 0;
  }
  // make sure triangles face outward
  const A = V(), B = V(), C = V(); let vote = 0;
  for (let q = 0; q < idx.length; q += 300) {
    A.fromArray(pos, idx[q] * 3); B.fromArray(pos, idx[q + 1] * 3).sub(A); C.fromArray(pos, idx[q + 2] * 3).sub(A);
    vote += Math.sign(B.cross(C).dot(A.fromArray(nor, idx[q] * 3)));
  }
  if (vote < 0) for (let q = 0; q < idx.length; q += 3) [idx[q], idx[q + 1]] = [idx[q + 1], idx[q]];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setAttribute('aTail', new THREE.BufferAttribute(tail, 1));
  geo.setIndex(idx);
  return bodyGeo = geo;
}

/* ------------------------------ ink and paint ------------------------------ */
export const INK = { tint: { value: new THREE.Color('#ffffff') }, px: { value: .001 }, beat: { value: 0 }, peek: { value: new THREE.Vector4(0, 0, 0, 0) } }; // shared by every raccoon
// scenery between you and the camera turns to dots, and so does anything right up against the lens
const PEEK = `uniform vec4 uPeek;
void peek(){float vz=1./gl_FragCoord.w;if(vz<uPeek.z){float k=smoothstep(.4,.58,vz/uPeek.z);if(uPeek.w>1.)k=min(k,smoothstep(.66,1.,length(gl_FragCoord.xy-uPeek.xy)/uPeek.w));if(k<.999){vec2 g=mod(gl_FragCoord.xy+vec2(0.,step(8.,mod(gl_FragCoord.x,16.))*4.),8.)-4.;if(length(g)/5.7>=k)discard;}}}
`;
const LINE = '#1c1316';
const CEL = `float nl=dot(normalize(normal),normalize(vec3(-.42,.66,.62))); float sh=smoothstep(-.012,.012,nl+.04);
  vec3 pc=diffuseColor.rgb; outgoingLight=mix(pc*vec3(.70,.57,.66),pc,sh)*uTint;`;
const COAT = `
varying vec3 vRest; varying float vTail; uniform vec3 uCoat; uniform vec3 uDark; uniform vec3 uLight; uniform vec3 uPants; uniform float uShorts;
float oval(vec2 p,vec2 c,vec2 r,float a){p-=c;float s=sin(a),k=cos(a);p=vec2(k*p.x-s*p.y,s*p.x+k*p.y);return length(p/r);}
float in1(float d){float w=clamp(fwidth(d),.004,.2);return 1.-smoothstep(1.-w,1.+w,d);}
float above(float v,float e){float w=clamp(fwidth(v),.0004,.02);return smoothstep(e-w,e+w,v);}
vec3 coat(vec3 p){
 vec2 q=vec2(abs(p.x),p.y); vec3 c=uCoat; vec3 ink=vec3(.012,.007,.008);
 if(vTail>.02){float r=sin(vTail*28.-.6);float w=clamp(fwidth(vTail)*28.,.02,.5);c=mix(mix(uCoat,uLight,.55),uDark,smoothstep(-w,w,r));return mix(c,uDark,above(vTail,.9));}
 if(p.y<.49){c=mix(c,uLight,in1(oval(q,vec2(0.,.31),vec2(.074,.125),0.))*step(0.,p.z));
  if(uShorts>.5){float top=.262+.012*cos(p.x*20.);c=mix(c,uPants,1.-above(p.y,top));c=mix(c,ink,(1.-above(p.y,top+.003))*above(p.y,top-.003));if(p.z>0.){float b=length(q-vec2(.036,.226))/.0125;c=mix(c,ink,in1(b/1.3));c=mix(c,uLight,in1(b));}}
  return c;}
 if(p.z>-.03){float f=above(p.z,.0);
  c=mix(c,uLight,in1(oval(q,vec2(.15,.548),vec2(.125,.062),-.22))*f);
  c=mix(c,uLight,in1(oval(q,vec2(.092,.705),vec2(.082,.036),.36))*f);
  c=mix(c,uDark,in1(oval(q,vec2(.094,.628),vec2(.108,.06),.36))*f);
  c=mix(c,uDark,(1.-above(q.x,.02))*above(q.y,.6)*(1.-above(q.y,.735+q.x))*f);
  c=mix(c,uLight,in1(oval(q,vec2(0.,.553),vec2(.092,.058),0.))*f);
  c=mix(c,vec3(.93,.29,.22),in1(oval(q,vec2(.158,.562),vec2(.028,.02),0.))*f*.75);}
 if(p.y>.745&&q.x>.07)c=mix(c,uDark,in1(oval(q,vec2(.134,.782),vec2(.036,.044),-.2))*step(.0,p.z));
 return c;}
`;
let LOOK = { line: 1, mono: 0 }; // set while a raccoon is being built
function paint(color, o = {}) {
  const mono = LOOK.mono; // flat colour with one hard shadow edge
  const m = new THREE.MeshLambertMaterial({ color, side: o.side || THREE.FrontSide, toneMapped: false, vertexColors: !!o.vc });
  m.onBeforeCompile = s => {
    s.uniforms.uTint = INK.tint; s.uniforms.uPeek = INK.peek; let f = 'uniform vec3 uTint;\n' + PEEK + s.fragmentShader.replace('void main() {', 'void main() {\npeek();');
    if (o.coat) { Object.assign(s.uniforms, o.coat); f = COAT + f.replace('#include <color_fragment>', 'diffuseColor.rgb=coat(vRest);'); s.vertexShader = 'attribute float aTail;varying vec3 vRest;varying float vTail;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=position;vTail=aTail;'); }
    s.fragmentShader = f.replace('#include <opaque_fragment>', (o.flat ? 'outgoingLight=diffuseColor.rgb*uTint;' : CEL) + (mono ? 'float gy=pow(dot(outgoingLight,vec3(.3,.59,.11)),.92);outgoingLight=vec3(gy)*vec3(1.,.965,.89);' : '') + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'paint' + mono + (o.coat ? 'c' : '') + (o.flat ? 'f' : '') + (o.vc ? 'v' : ''); return m;
}
const lines = {}; const outline = () => lines[LOOK.line] ||= (() => {
  const weight = LOOK.line; // the same shape pushed outward and seen from behind
  const m = new THREE.MeshLambertMaterial({ color: LINE, side: THREE.BackSide, toneMapped: false });
  m.onBeforeCompile = s => {
    s.uniforms.uPx = INK.px; s.uniforms.uBeat = INK.beat; s.uniforms.uTint = INK.tint; s.uniforms.uPeek = INK.peek;
    s.vertexShader = 'uniform float uPx;uniform float uBeat;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      float ib=.86+.28*(.5+.5*sin(position.x*31.+position.y*23.+position.z*27.+uBeat*2.4)); float iw=clamp(-mvPosition.z*uPx*1.7,.0056,.03)*${weight.toFixed(2)}*ib;
      mvPosition.xyz-=normalize(transformedNormal)*iw; gl_Position=projectionMatrix*mvPosition;`);
    s.fragmentShader = 'uniform vec3 uTint;\n' + PEEK + s.fragmentShader.replace('void main() {', `void main() {\npeek(); if(uPeek.z>0.){float vz=1./gl_FragCoord.w; if(abs(dot(normalize(vNormal),normalize(vViewPosition)))>.16&&(vz<uPeek.z*.86||(uPeek.w>1.&&vz<uPeek.z+1.2&&length(gl_FragCoord.xy-uPeek.xy)<uPeek.w)))discard;}`).replace('#include <opaque_fragment>', 'outgoingLight=diffuseColor.rgb*uTint;\n#include <opaque_fragment>');
  }; m.customProgramCacheKey = () => 'inkline' + weight; return m;
})();
const std = (color, r, o = {}) => paint(color, { side: o.side }), flat = c => paint(c, { flat: 1 }), inkM = flat(LINE);
function lined(m) { const o = new THREE.Mesh(m.geometry, outline()); o.raycast = () => { }; o.frustumCulled = m.frustumCulled; m.add(o); return m; }
function mesh(geo, mat, p, parent, bone, line = true) {
  const m = new THREE.Mesh(geo, mat); m.position.copy(p); if (bone) m.position.sub(REST[bone]); m.castShadow = true; parent.add(m); return line ? lined(m) : m;
}

/* gloves and shoes */
const put = (g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => put(new THREE.SphereGeometry(r, 16, 12), x, y, z, 0, 0, 0, sx, sy, sz), stick = (r, l, x, y, z, rx = 0, rz = 0) => put(new THREE.CapsuleGeometry(r, l, 5, 12), x, y, z, rx, 0, rz);
const PARTS = {};
function parts() { // fingers point up +y, back of the hand faces +z, thumb toward +x
  if (PARTS.open) return PARTS; const cuff = () => put(new THREE.TorusGeometry(.027, .0125, 10, 22), 0, .004, 0, Math.PI / 2, 0, 0);
  PARTS.open = mergeGeometries([cuff(), ball(.041, 0, .042, 0, 1, 1, .72), stick(.0155, .034, -.031, .088, 0, 0, .34), stick(.0165, .042, -.001, .099, 0), stick(.0155, .034, .029, .09, 0, 0, -.32), stick(.0155, .026, .047, .04, 0, 0, -1.02)]);
  PARTS.fist = mergeGeometries([cuff(), ball(.047, 0, .05, -.002, 1.02, .98, .9), ball(.0185, -.027, .078, -.024), ball(.0195, -.002, .084, -.026), ball(.0185, .023, .078, -.024), stick(.0165, .02, .022, .048, -.036, 0, 1.0)]);
  PARTS.darts = mergeGeometries([-.017, 0, .017].map(x => stick(.0028, .021, x, .046, .031 - Math.abs(x) * .14, -.12, -x * 6)));
  PARTS.shoe = mergeGeometries([ball(.05, 0, -.004, .062, 1.06, .78, 1.12), ball(.042, 0, .0, -.006, .98, .95, 1.05)]);
  PARTS.sole = mergeGeometries([put(new THREE.CylinderGeometry(.055, .056, .014, 26), 0, -.038, .06, 0, 0, 0, 1, 1, 1.1), put(new THREE.CylinderGeometry(.043, .044, .014, 22), 0, -.038, -.008)]);
  PARTS.sock = put(new THREE.TorusGeometry(.027, .013, 10, 22), 0, .034, -.004, Math.PI / 2, 0, 0); return PARTS;
}
class Hose { // a limb with no bones in it, just a bend
  constructor(root, mat, r, L) {
    const N = this.N = 14, K = this.K = 9, g = this.g = new THREE.BufferGeometry(), idx = []; this.r = r; this.L = L; this.p = new Float32Array(N * K * 3); this.n = new Float32Array(N * K * 3); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n, 3));
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < K; j++) { const a = i * K + j, b = i * K + (j + 1) % K; idx.push(a, b, a + K, b, b + K, a + K); } g.setIndex(idx); const m = this.m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = true; m.raycast = () => { }; root.add(lined(m)); this.end = new THREE.Vector3();
  }
  bend(a, b, bow) {
    const { N, K, p, n, L } = this, d = HA.subVectors(b, a).length() || .001; HA.divideScalar(d); HB.copy(bow).addScaledVector(HA, -bow.dot(HA)); if (HB.lengthSq() < 1e-5) HB.set(HA.z, .01, -HA.x); HB.normalize(); HC.crossVectors(HA, HB);
    const h = d < L ? Math.min(L * .46, Math.sqrt(.375 * Math.max(d, .03) * (L - d)) * 1.25) : 0, r = this.r * Math.min(1, Math.sqrt(L / d));
    for (let i = 0; i < N; i++) { const t = i / (N - 1), o = 4 * h * t * (1 - t), k = 4 * h * (1 - 2 * t) / d, q = 1 / Math.hypot(1, k); for (let j = 0; j < K; j++) { const an = j / K * 6.2832, c = Math.cos(an), s = Math.sin(an), nx = (HB.x - HA.x * k) * q * c + HC.x * s, ny = (HB.y - HA.y * k) * q * c + HC.y * s, nz = (HB.z - HA.z * k) * q * c + HC.z * s, u = (i * K + j) * 3; n[u] = nx; n[u + 1] = ny; n[u + 2] = nz; p[u] = a.x + HA.x * d * t + HB.x * o + nx * r; p[u + 1] = a.y + HA.y * d * t + HB.y * o + ny * r; p[u + 2] = a.z + HA.z * d * t + HB.z * o + nz * r; } }
    this.end.copy(HA).addScaledVector(HB, -4 * h / d).normalize(); this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
}
const HA = V(), HB = V(), HC = V();
const pieGeo = (() => { let g; return () => g ||= (() => { const s = new THREE.Shape(); s.moveTo(0, 0); for (let i = 0; i <= 40; i++) { const a = 1.12 + i / 40 * (Math.PI * 2 - .78); s.lineTo(Math.cos(a), Math.sin(a)); } s.lineTo(0, 0); return new THREE.ShapeGeometry(s); })(); })();

/* ------------------------------ hats and outfits ------------------------------ */
const HATS = {
  beanie(g, c) {
    const wool = std(c, .95), pts = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * .125, Math.sin(a) * .105)); }
    mesh(new THREE.LatheGeometry(pts, 28), wool, V(0, .015, 0), g);
    const r = mesh(new THREE.TorusGeometry(.124, .024, 10, 32), std(new THREE.Color(c).offsetHSL(0, 0, .1), .95), V(0, .018, 0), g); r.rotation.x = Math.PI / 2; r.scale.z = 1.25;
    mesh(new THREE.IcosahedronGeometry(.036, 2), std('#fff3e0', 1), V(0, .135, 0), g);
  },
  flower(g, c) {
    const f = new THREE.Group(); f.position.set(.075, .015, .06); f.rotation.set(-.2, .3, -.4); g.add(f);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, p = mesh(new THREE.SphereGeometry(.026, 14, 10), std(c, .7), V(Math.cos(a) * .032, Math.sin(a) * .032, 0), f); p.scale.z = .45; }
    mesh(new THREE.SphereGeometry(.018, 14, 10), std('#f6b52e', .7), V(0, 0, .01), f);
  },
  bucket(g, c) {
    const m = std(c, .9, { side: THREE.DoubleSide });
    mesh(new THREE.LatheGeometry([[.001, .1], [.085, .098], [.1, .085], [.122, .01], [.128, 0], [.185, -.035], [.187, -.03], [.13, .008]].map(p => new THREE.Vector2(...p)), 32), m, V(0, .02, 0), g);
    const b = mesh(new THREE.TorusGeometry(.122, .008, 8, 32), std('#fff3e0', .9), V(0, .042, 0), g); b.rotation.x = Math.PI / 2;
  },
  cap(g, c) {
    const m = std(c, .85, { side: THREE.DoubleSide }), pts = []; for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI / 2; pts.push(new THREE.Vector2(Math.cos(a) * .124 + .0001, Math.sin(a) * .095)); }
    mesh(new THREE.LatheGeometry(pts, 28), m, V(0, .008, 0), g); const b = mesh(new THREE.CylinderGeometry(.1, .1, .01, 28, 1, false, -Math.PI / 2, Math.PI), std('#fff3e0', .85), V(0, .012, .085), g); b.scale.set(1.05, 1, 1.05); b.rotation.x = .14; mesh(new THREE.SphereGeometry(.013, 10, 8), std('#fff3e0'), V(0, .104, 0), g);
  },
  crown(g, c) {
    const m = std(c, .25, { metalness: .75, side: THREE.DoubleSide }), s = new THREE.CylinderGeometry(.098, .09, .05, 40, 1, true), p = s.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, .025 + Math.abs(((i % 41) / 40 * 5 % 1) - .5) * .1); s.computeVertexNormals();
    mesh(s, m, V(0, .055, 0), g); for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; mesh(new THREE.SphereGeometry(.012, 12, 8), std(['#e4572e', '#19a7a0'][i % 2], .2), V(Math.sin(a) * .1, .135, Math.cos(a) * .1), g); }
  },
  headphones(g, c) {
    const m = std(c, .5), b = mesh(new THREE.TorusGeometry(.19, .014, 10, 36, Math.PI), std('#2b2430', .5), V(0, -.13, 0), g); b.scale.y = 1.12;
    for (const s of [-1, 1]) { const e = mesh(new THREE.CylinderGeometry(.052, .058, .044, 26), m, V(s * .205, -.135, 0), g); e.rotation.z = Math.PI / 2; const k = mesh(new THREE.TorusGeometry(.042, .016, 10, 24), std('#2b2430', .9), V(s * .186, -.135, 0), g); k.rotation.y = Math.PI / 2; }
  },
  party(g, c) { const k = mesh(new THREE.ConeGeometry(.07, .17, 28), std(c, .7), V(0, .1, 0), g); k.rotation.x = -.1; for (let i = 0; i < 3; i++) { const t = mesh(new THREE.TorusGeometry(.066 - i * .02, .005, 8, 28), std('#fff3e0', .7), V(0, .03 + i * .047, 0), g); t.rotation.x = Math.PI / 2 - .1; } mesh(new THREE.IcosahedronGeometry(.025, 1), std('#ff8fa3', 1), V(0, .188, -.01), g); },
  none() { },
};
const GLASSES = {
  none() { },
  round(h, c, dark) {
    const g = new THREE.Group(), m = std(c, .3, { metalness: .4 }), z = frontZ(.058, .65) + .03; g.position.set(0, .65, 0).sub(REST.head); h.add(g);
    for (const s of [-1, 1]) { const r = mesh(new THREE.TorusGeometry(.055, .006, 10, 32), m, V(s * .061, 0, z), g); r.rotation.y = s * .3; if (dark) { const l = mesh(new THREE.CircleGeometry(.054, 28), std('#19141c', .08, {}), V(s * .061, 0, z + .002), g); l.rotation.y = s * .3; } const t = mesh(new THREE.CylinderGeometry(.004, .004, .15, 8), m, V(s * .15, .006, z - .09), g); t.rotation.x = Math.PI / 2; t.rotation.z = -s * .38; }
    const b = mesh(new THREE.CylinderGeometry(.005, .005, .064, 8), m, V(0, .008, z + .014), g); b.rotation.z = Math.PI / 2; return g;
  },
  shades(h, c) { return GLASSES.round(h, c, 1); },
};
const WEAR = {
  none() { },
  scarf(chest, c) {
    const m = std(c, .95), t = mesh(new THREE.TorusGeometry(.107, .034, 12, 36), m, V(0, .478, .012), chest, 'chest'); t.rotation.x = Math.PI / 2 - .1; t.scale.z = .85;
    const e = mesh(new THREE.CapsuleGeometry(.026, .075, 6, 12), m, V(.052, .405, .108), chest, 'chest'); e.scale.z = .5; e.rotation.set(-.18, 0, .16); return e;
  },
  bow(chest, c) {
    const m = std(c, .7), g = new THREE.Group(); g.position.set(0, .47, .13).sub(REST.chest); chest.add(g);
    for (const s of [-1, 1]) { const w = mesh(new THREE.ConeGeometry(.036, .062, 18), m, V(s * .034, 0, 0), g); w.rotation.z = s * Math.PI / 2; w.scale.z = .55; }
    mesh(new THREE.SphereGeometry(.017, 12, 10), m, V(0, 0, .004), g);
    const t = mesh(new THREE.TorusGeometry(.107, .012, 8, 36), m, V(0, .474, .012), chest, 'chest'); t.rotation.x = Math.PI / 2 - .1; return g;
  },
  bandana(chest, c) {
    const m = std(c, .9, { side: THREE.DoubleSide }), t = mesh(new THREE.TorusGeometry(.108, .022, 10, 36), m, V(0, .474, .012), chest, 'chest'); t.rotation.x = Math.PI / 2 - .1;
    const s = new THREE.Shape(); s.moveTo(-.09, .02); s.quadraticCurveTo(0, .045, .09, .02); s.quadraticCurveTo(.03, -.05, 0, -.095); s.quadraticCurveTo(-.03, -.05, -.09, .02);
    const e = mesh(new THREE.ExtrudeGeometry(s, { depth: .008, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 2, curveSegments: 10 }), m, V(0, .452, .1), chest, 'chest'); e.rotation.x = -.12; return e;
  },
};
/* ------------------------------ poses ------------------------------ */
// A pose is a flat list of channels; angles in radians, positions in metres.
const CH = ['hx', 'hy', 'hz', 'hrx', 'hry', 'hrz', 'srx', 'sry', 'srz', 'crx', 'cry', 'crz', 'nrx', 'nry', 'nrz',
  'lax', 'lay', 'laz', 'rax', 'ray', 'raz', 'lfx', 'lfy', 'lfz', 'lfp', 'rfx', 'rfy', 'rfz', 'rfp', 'fk', 'sq', 'tp', 'ty', 'eye', 'joy', 'mouth', 'ear', 'look'];
const S = Math.sin, Co = Math.cos, TAU = Math.PI * 2;
const bop = (t, lag = 0) => GROOVE.on ? S((GROOVE.beats() - lag * GROOVE.rate) * Math.PI * (GROOVE.rate > 1.5 ? 1 : 2)) : S((t - lag) * 7.2); // bounce with the record, if one is playing
const base = t => ({
  hx: 0, hy: S(t * 2.1) * .003 - .006, hz: 0, hrx: 0, hry: 0, hrz: 0, srx: S(t * 2.1) * .012, sry: 0, srz: 0, crx: S(t * 2.1 + .4) * .02, cry: 0, crz: 0, nrx: -S(t * 2.1) * .015, nry: 0, nrz: 0,
  lax: .095, lay: -.15 + S(t * 2.1) * .004, laz: .045, rax: -.095, ray: -.15 + S(t * 2.1) * .004, raz: .045,
  lfx: .086, lfy: .045, lfz: 0, lfp: 0, rfx: -.086, rfy: .045, rfz: 0, rfp: 0, fk: 0, sq: 1 + S(t * 2.1) * .008, tp: 0, ty: S(t * 1.3) * .16, eye: 1, joy: 0, mouth: 0, ear: 0, look: 1,
});
const foot = (ph, stride, lift) => { // stance slides back at body speed, swing arcs forward
  ph = ((ph % 1) + 1) % 1; const st = .56;
  if (ph < st) return { z: lerp(.5, -.5, ph / st) * stride, y: 0, p: ph > st - .16 ? (ph - st + .16) * 3.4 : 0 };
  const u = (ph - st) / (1 - st), e = u * u * (3 - 2 * u); return { z: lerp(-.5, .5, e) * stride, y: S(u * Math.PI) * lift, p: lerp(.6, -.35, u) };
};
export const strideOf = sp => lerp(.2, .34, smooth(.75, 1.25, sp)) * clamp(sp / .5, .55, 1) * (1 + .85 * smooth(1.5, 4.5, sp));
export const POSES = {
  idle(t, r) {
    const p = base(t), w = S(t * .55 + r.seed), T = t + r.seed, b = bop(T), l = bop(T, .11); p.hy = -.022 + b * .017; p.sq = 1 + b * .034; p.lay += l * .022; p.ray += l * .022; p.lax += .022 - l * .012; p.rax -= .022 - l * .012; p.nrx = -l * .07; p.tp = l * .16; p.ear = l * .12; p.hx = w * .016; p.hrz = -w * .05; p.srz = w * .06; p.nrz = -w * .05; p.cry = S(t * .37 + r.seed) * .08;
    p.crz = S(T * 3.6) * .05; return p;
  },
  walk(t, r) {
    const p = base(t), sp = r.speed, run = smooth(.75, 1.25, sp), stride = strideOf(sp), ph = r.phase;
    const L = foot(ph, stride, lerp(.045, .085, run)), R = foot(ph + .5, stride, lerp(.045, .085, run)), c = Co(ph * TAU), b = Co(ph * TAU * 2 - .5);
    p.lfz = L.z; p.lfy = .045 + L.y + L.p * .012; p.lfp = L.p; p.rfz = R.z; p.rfy = .045 + R.y; p.rfp = R.p; p.lfx = .07; p.rfx = -.07;
    p.hy = -.012 + b * lerp(.012, .028, run) + run * .008; p.hx = S(ph * TAU) * lerp(.018, .008, run); p.hrz = -S(ph * TAU) * .09 * (1 - run * .5); p.hry = c * .16;
    p.srx = lerp(.07, .34, run); p.cry = -c * .26; p.srz = S(ph * TAU) * .07; p.nrx = lerp(-.05, -.3, run) + b * .05; p.nry = c * .1; p.nrz = S(ph * TAU) * .05;
    const sw = lerp(.07, .13, run); p.laz = .03 - c * sw; p.raz = .03 + c * sw; p.lay = -.145 + run * .045 + Math.abs(c) * .02; p.ray = p.lay; p.lax = .085; p.rax = -.085;
    p.sq = 1 + b * lerp(.045, .075, run); p.lax += Math.abs(c) * .05; p.rax -= Math.abs(c) * .05; p.lay += lerp(.02, .05, run) * -b; p.ray += lerp(.02, .05, run) * -b; p.tp = run * .35 + b * .08; p.ty = -c * .3; p.ear = run * .5; p.mouth = run * .25; return p;
  },
  paws(t, r) { // the little hand-rub raccoons do
    const p = POSES.idle(t, r), a = t * 9; p.lax = -.06 + S(a) * .014; p.lay = -.105 + Co(a) * .013; p.laz = .172; p.rax = .06 + S(a) * .014; p.ray = -.105 - Co(a) * .013; p.raz = .172;
    p.crx += .12; p.nrx = .16 + S(t * 2.4) * .04; p.nrz = S(t * 1.2) * .08; p.look = .15; p.joy = 0; return p;
  },
  scratch(t, r) {
    const p = POSES.idle(t, r), a = S(t * 26) * .014; p.rax = -.02; p.ray = .165 + a; p.raz = .06 + a; p.nrz = -.3 + a * 1.5; p.nrx = .08; p.crz = -.1; p.joy = .85; p.look = 0; p.lay = -.13; return p;
  },
  stretch(t, r, k) {
    const p = base(t), e = smooth(0, .5, k) * smooth(2, 1.5, k); p.lax = lerp(.095, .06, e); p.lay = lerp(-.15, .19, e); p.laz = .02; p.rax = -p.lax; p.ray = p.lay; p.raz = .02;
    p.srx = -.16 * e; p.crx = -.16 * e; p.nrx = -.24 * e; p.hy += .008 * e; p.sq = 1 + .09 * e; p.lfp = p.rfp = .45 * e; p.lfy = p.rfy = .045 + .012 * e; p.mouth = e; p.eye = 1 - e * .95; p.look = 1 - e; p.tp = .5 * e; return p;
  },
  inspect(t, r) {
    const p = base(t), n = S(t * 11) * .5 + .5; p.srx = .24 + S(t * 1.4) * .06; p.crx = .2; p.hz = -.02; p.nrx = -.28 + n * .06; p.nrz = S(t * 1.1) * .22; p.nry = S(t * .8) * .2; p.look = .25;
    p.raz = .16 + S(t * 3) * .015; p.ray = -.05; p.rax = -.03; p.laz = .08; p.tp = .4; p.ty = S(t * 5) * .28; p.ear = -.25; return p;
  },
  sit(t, r) {
    const p = base(t), a = S(t * 2.3 + r.seed) * .5; p.sq = 1 + bop(t) * .02; p.hy = -r.k.legs - .1 + S(t * 2.1) * .003; p.hz = -.02; p.hrx = -.1; p.srx = .08 + S(t * 2.1) * .012; p.crz = S(t * .6 + r.seed) * .05;
    p.lfx = .1; p.lfz = .15 + a * .012; p.lfy = .062 + a * .022; p.lfp = -.75 - a * .25; p.rfx = -.1; p.rfz = .15 - a * .012; p.rfy = .062 - a * .022; p.rfp = -.75 + a * .25;
    p.lax = .035; p.lay = -.145; p.laz = .11; p.rax = -.035; p.ray = -.145; p.raz = .11; p.tp = .75; p.ty = .45 + S(t * 1.1) * .2; return p;
  },
  // both arms up in the front seat
  whee(t, r) { const p = POSES.sit(t, r), q = S(t * 19) * .012, u = r.tilt || 0; p.hrx = u; p.lax = .11 + q; p.lay = .17 + q; p.laz = .05; p.rax = -.11 + q; p.ray = .17 - q; p.raz = .05; p.mouth = .9; p.joy = 1; p.crz = S(t * 7) * .06; p.nrx = -.12; p.ear = -.35; p.tp = 1; return p; },
  sleep(t, r) { // belly up, paws folded
    const p = base(t), b = S(t * 1.25); p.hrx = -1.5; p.hy = -r.k.legs - .095; p.hz = .28; p.srx = .1 + b * .015; p.crx = .1 + b * .03; p.nrx = .1 - b * .025; p.nrz = .22; p.nry = .12; p.sq = 1 + b * .022;
    p.fk = 1; p.lfx = .125; p.lfy = .075; p.lfz = .08 + S(t * 7) * .004 * smooth(.8, 1, S(t * .31)); p.lfp = -.3; p.rfx = -.13; p.rfy = .07; p.rfz = .07; p.rfp = -.25;
    p.lax = -.045; p.lay = -.12; p.laz = .15 + b * .006; p.rax = .02; p.ray = -.08; p.raz = .165 + b * .006; p.eye = 0; p.mouth = .22 + b * .12; p.look = 0; p.ty = .7; p.tp = .6; return p;
  },
  dance(t, r) {
    const p = base(t), bt = GROOVE.on ? GROOVE.beats() : t * 2.05, B = bt * Math.PI, bar = Math.floor(bt / 8) % 3, d = Math.abs(S(B)), s = S(B), h = S(B * .5); p.hy = -.055 + d * .065; p.sq = 1 - .1 + d * .17; p.look = .35; p.joy = bar === 1 ? 1 : .15; p.mouth = .4 + d * .25; p.ty = h * .8; p.tp = .35 + d * .2; p.ear = d * .2;
    p.hx = h * .042; p.hrz = -h * .15; p.srz = h * .2; p.nrz = -h * .22; p.nrx = -.06 + d * .1;
    if (bar === 0) { p.lax = .07; p.lay = .05 + h * .13; p.laz = .08; p.rax = -.07; p.ray = .05 - h * .13; p.raz = .08; p.lfy += Math.max(0, h) * .045; p.rfy += Math.max(0, -h) * .045; }
    else if (bar === 1) { p.lax = .06 + s * .03; p.lay = .17; p.laz = .03; p.rax = -.06 + s * .03; p.ray = .17; p.raz = .03; p.hry = h * .3; }
    else { p.lax = .02; p.lay = -.06 + s * .05; p.laz = .17; p.rax = -.02; p.ray = -.06 - s * .05; p.raz = .17; p.hry = s * .35; p.cry = -s * .3; p.lfy += Math.max(0, h) * .04; p.rfy += Math.max(0, -h) * .04; }
    return p;
  },
  wave(t, r) {
    const p = base(t), w = S(t * 11); p.rax = -.1 + w * .05; p.ray = .16; p.raz = .05; p.crz = .09; p.nrz = -.13 + w * .02; p.hx = .012; p.joy = .9; p.mouth = .45; p.hy += Math.abs(S(t * 5.5)) * .008; p.ty = S(t * 9) * .4; return p;
  },
  cheer(t, r) {
    const p = base(t), u = (t * 1.75) % 1, j = u > .3 ? Math.max(0, 1 - ((u - .65) / .35) ** 2) : 0, c = u < .3 ? S(u / .3 * Math.PI) : 0; p.hy = j * .13 - c * .05; p.lfy = p.rfy = .045 + j * .12; p.lfp = p.rfp = j * .6; p.lfx = .086 + j * .03; p.rfx = -p.lfx;
    p.sq = 1 + j * .15 - c * .24; p.lax = .085; p.lay = lerp(-.08, .19, smooth(0, .5, j + .3 - c)); p.laz = .04; p.rax = -.085; p.ray = p.lay; p.raz = .04; p.joy = 1; p.mouth = .75; p.nrx = -.15 * j; p.tp = .5; p.ear = j * -.3 + c * .3; return p;
  },
  hug(t, r) {
    const p = base(t), s = S(t * 2.2 + (r.mirror ? Math.PI : 0)); p.srx = .13; p.crx = .1; p.lax = -.01; p.lay = .015; p.laz = .2; p.rax = .01; p.ray = -.045; p.raz = .2; p.hrz = s * .06; p.hx = -s * .014; p.nrz = (r.mirror ? -.28 : .28); p.nry = .32; p.nrx = .06; p.joy = 1; p.look = 0; p.ty = S(t * 6) * .4; p.sq = .98 + S(t * 2.2) * .012; return p;
  },
  five(t, r, k) {
    const p = base(t), up = smooth(0, .3, k), hit = smooth(.45, .55, k) * smooth(.95, .7, k); p.rax = lerp(-.095, .03, up); p.ray = lerp(-.15, .13, up); p.raz = lerp(.045, .1, up) + hit * .07; p.cry = lerp(0, -.2, up) + hit * .5; p.srx = hit * .15; p.lfp = p.rfp = hit * .4; p.hy += hit * .015; p.joy = hit > .1 || k > .5 ? 1 : 0; p.mouth = .3 + hit * .4; p.nrx = -.08; return p;
  },
  talk(t, r) {
    const p = POSES.idle(t, r), a = S(t * 3.1 + r.seed), b = S(t * 2.3 + r.seed * 2); p.rax = -.05 + a * .02; p.ray = -.04 + a * .05; p.raz = .13 + b * .03; p.lax = .05 - b * .02; p.lay = -.05 - b * .05; p.laz = .12 - a * .03;
    p.mouth = Math.max(0, S(t * 13) * .5 + S(t * 8.3) * .4); p.nrx = S(t * 3.7) * .08; p.nrz = b * .09; p.ear = a * .1; return p;
  },
  listen(t, r) { const p = POSES.idle(t, r); p.nrx = Math.max(0, S(t * 4)) * .14 * smooth(.2, .6, S(t * .7 + r.seed)); p.nrz += .1; p.ear = -.2; p.ty = S(t * 3) * .3; return p; },
  pet(t, r) { // leaning into the hand, foot thumping
    const p = base(t); p.nrz = .2 + S(t * 3) * .1; p.nrx = -.12; p.srz = .1; p.joy = 1; p.look = 0; p.rfy += Math.abs(S(t * 19)) * .028; p.rfp = -.2; p.ty = S(t * 10) * .5; p.tp = .4; p.lay = -.1; p.laz = .1; p.rax = -.07; p.ray = -.09; p.raz = .1; p.mouth = .15; p.ear = .35; return p;
  },
  eat(t, r) {
    const p = base(t), n = S(t * 15); p.lax = -.075; p.lay = .015 + n * .004; p.laz = .175; p.rax = .075; p.ray = .015 + n * .004; p.raz = .175; p.crx = .08; p.nrx = .12 + n * .025; p.mouth = .3 + n * .25; p.joy = S(t * 1.1) > .3 ? 1 : 0; p.ear = n * .06; p.look = .1; p.ty = S(t * 4) * .3; return p;
  },
  crouch(t, r) { const p = base(t); p.hy = -.1; p.sq = .76; p.srx = .3; p.nrx = -.25; p.laz = -.05; p.raz = -.05; p.lay = p.ray = -.14; p.ear = .35; p.tp = .1; return p; },
  air(t, r) { const p = base(t); p.hy = .01; p.sq = 1.2; p.lay = p.ray = .1; p.laz = p.raz = .08; p.lax = .15; p.rax = -.15; p.lfy = .075; p.rfy = .085; p.lfz = .05; p.rfz = -.05; p.lfp = .5; p.rfp = .6; p.mouth = .5; p.tp = -.2; p.ear = -.4; p.nrx = .05; return p; },
  skate(t, r) { // sideways on a board, one foot pushing now and then
    const p = base(t), u = (t * .9) % 1, push = r.speed > .5 && u < .42 ? S(u / .42 * Math.PI) : 0, b = S(t * 13) * .004 * Math.min(1, r.speed); p.hry = -.95; p.hy = .105 - .03 + b; p.hrz = -.05; p.srx = .16 + push * .12; p.crx = .06; p.cry = .25; p.nry = .55; p.nrx = -.12; p.look = .1; p.lfx = .02; p.lfz = .2; p.lfy = .19; p.lfp = 0; p.rfx = -.02 - push * .16; p.rfz = -.2 - push * .1; p.rfy = .19 - push * .145; p.rfp = push * .3;
    p.lax = .2; p.lay = -.02 + S(t * 3) * .02; p.laz = .03; p.rax = -.2; p.ray = .0 - S(t * 3) * .02; p.raz = -.03; p.tp = .5; p.ear = .4; p.mouth = .35; p.sq = .97 + b * 4; return p;
  },
  kick(t, r, k) { // lean back, swing through
    const p = base(t), w = smooth(0, .12, k) * smooth(.2, .13, k), s = smooth(.12, .2, k), e = smooth(.5, .28, k); p.rfz = -.16 * w + .3 * s * e; p.rfy = .045 + .05 * w + .17 * s * e; p.rfp = .5 * w - .9 * s * e; p.srx = .12 * w - .22 * s * e; p.hrx = -.1 * s * e; p.lax = .17; p.lay = .02; p.laz = -.05 + .12 * s; p.rax = -.17; p.ray = .03; p.raz = .08 - .16 * s; p.mouth = .4 * s; p.hy = -.02; p.nrx = .12; p.tp = .4; p.sq = 1 - .07 * w + .06 * s * e; return p;
  },
  flip(t, r, k) { const p = base(t), u = clamp(k / (r.flipT || .8), 0, 1), e = u * u * (3 - 2 * u); p.hrx = -TAU * e; p.fk = 1; p.hy = .06; p.lfx = .1; p.lfy = .1; p.lfz = .12; p.rfx = -.1; p.rfy = .1; p.rfz = .12; p.lax = .04; p.lay = -.12; p.laz = .15; p.rax = -.04; p.ray = -.12; p.raz = .15; p.srx = .4; p.joy = 1; p.mouth = .6; p.look = 0; return p; },
  climb(t, r) { // hugging a trunk, paw over paw
    const p = base(t), a = S(r.phase * TAU), c = Math.max(0, a), d = Math.max(0, -a); p.hz = -.015; p.hy = .01 + Math.abs(a) * .025; p.sq = 1 + Math.abs(a) * .1; p.srx = .05; p.nrx = -.32; p.hrz = a * .13; p.srz = -a * .12; p.lax = .07; p.rax = -.07; p.laz = p.raz = .17; p.lay = .02 + c * .15; p.ray = .02 + d * .15; p.lfx = .1; p.rfx = -.1; p.lfz = p.rfz = .12; p.lfy = .07 + d * .11; p.rfy = .07 + c * .11; p.lfp = p.rfp = -.7; p.tp = .3; p.ty = -a * .5; p.look = .2; p.joy = 0; p.mouth = .25; return p;
  },
  wire(t, r) { // tightrope: arms out, wobbling
    const p = POSES.walk(t, r), k = Math.min(1, r.speed / .5), w = S(t * 2.7 + r.seed) * .6 + S(t * 4.3) * .4; if (k < .4) { p.lfz = .06; p.rfz = -.06; p.lfy = p.rfy = .045; p.lfp = p.rfp = 0; p.hy = -.03 + S(t * 3) * .008; } p.lfx = .02; p.rfx = -.02; p.srx *= .35; p.hry *= .4; p.hrz = w * .1; p.srz = -w * .22; p.nrz = -w * .1; p.lax = .2; p.rax = -.2; p.laz = .02; p.raz = .02; p.lay = .015 + w * .09; p.ray = .015 - w * .09; p.ty = -w * .8; p.tp = .35; p.eye = 1; p.look = .3; p.mouth = Math.max(0, w) * .3; return p;
  },
  dash(t, r, k) { const p = base(t); p.hrx = 1.05; p.fk = 1; p.hy = .02; p.nrx = -.95; p.lax = .13; p.rax = -.13; p.lay = p.ray = -.1; p.laz = p.raz = -.16; p.lfx = .06; p.rfx = -.06; p.lfy = p.rfy = .04; p.lfz = -.06; p.rfz = -.02; p.sq = 1.24; p.ear = .7; p.mouth = .3; p.tp = .5; p.look = 0; return p; },
  hurt(t, r, k) { const p = base(t), w = S(k * 40) * .1; p.hrx = -.35; p.hy = .02; p.lax = .19 + w; p.rax = -.19 + w; p.lay = p.ray = .12; p.laz = p.raz = .05; p.lfx = .12; p.rfx = -.12; p.lfz = .13; p.rfz = .1; p.lfy = p.rfy = .09; p.lfp = p.rfp = -.7; p.mouth = 1; p.eye = 1; p.joy = 0; p.nrz = w * 1.5; p.ear = .6; p.tp = .8; p.sq = 1.1; p.look = 0; return p; },
  land(t, r) { const p = base(t); p.hy = -.11; p.sq = .7; p.lax = .15; p.lay = -.11; p.rax = -.15; p.ray = -.11; p.eye = .4; p.ear = .5; p.srx = .15; return p; },
};

/* ------------------------------ the character ------------------------------ */
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), e1 = new THREE.Euler();
const v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), v6 = V(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
const TREST = TAIL.slice(0, 6).map((p, i) => V(...TAIL[i + 1]).sub(V(...p))), TLEN = TREST.map(v => v.length()); TREST.forEach(v => v.normalize());

export const STYLE = { hats: Object.keys(HATS), wears: Object.keys(WEAR), glasses: Object.keys(GLASSES), pants: ['none', 'shorts'] };
export class Raccoon {
  constructor(o) {
    Object.assign(this, { name: 'Raccoon', coat: '#8f8894', dark: '#2b2430', light: '#fbf1e3', hat: 'none', hatColor: '#e4572e', wear: 'scarf', wearColor: '#19a7a0', glasses: 'none', eyeColor: LINE, pants: 'none', pantsColor: '#c98a1b', shoeColor: '#8a4a2a' }, o);
    this.k = { legs: .065, head: 1, hands: 1.12, shoes: 1.06, arms: 1.1, line: 1, mono: 0, bounce: 1.25, eyes: 1, body: 1, fast: 24, slow: 12, ...o.k }; LOOK = this.k;
    this.seed = o.seed ?? Math.random() * 10; this.root = new THREE.Group(); this.root.userData.raccoon = this;
    this.yaw = 0; this.speed = 0; this.phase = 0; this.t = this.seed * 3; this.floor = 0; this.pose = 'idle'; this.poseT = 0; this.off = {}; this.blendT = 9; this.blendD = .3; this.out = null;
    this.blink = 2; this.lookAt = null; this.lk = { y: 0, p: 0, vy: 0, vp: 0 }; this.earS = [0, 0]; this.headPrev = V(); this.earV = 0; this.lean = 0; this.squashV = 0; this.squashX = 0;
    const geo = buildBody(); this.bones = {}; const list = BONES.map(([n, par, p]) => { const b = new THREE.Bone(); b.name = n; b.position.set(...p); if (par) { b.position.sub(REST[par]); this.bones[par].add(b); } return this.bones[n] = b; });
    this.root.add(this.bones.hips);
    this.U = { uCoat: { value: new THREE.Color(this.coat) }, uDark: { value: new THREE.Color(this.dark) }, uLight: { value: new THREE.Color(this.light) }, uPants: { value: new THREE.Color(this.pantsColor) }, uShorts: { value: 0 } };
    this.root.updateMatrixWorld(true); this.skel = new THREE.Skeleton(list); this.acc = 1;
    for (const mat of [paint('#fff', { coat: this.U }), outline()]) { const m = new THREE.SkinnedMesh(geo, mat); m.frustumCulled = false; m.bind(this.skel, new THREE.Matrix4()); m.castShadow = mat !== outline(); m.raycast = () => { }; this.root.add(m); }
    const K = parts(); this.limbM = paint(this.dark); this.gloveM = paint('#fffaf0'); this.shoeM = paint(this.shoeColor); this.limb = {};
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1, hand = new THREE.Group(), shoe = new THREE.Group(), o0 = V(); this.root.add(hand, shoe); const open = mesh(K.open, this.gloveM, o0, hand), fist = mesh(K.fist, this.gloveM, o0, hand); mesh(K.darts, inkM, o0, hand, null, false).castShadow = false; hand.userData.sg = sg;
      mesh(K.shoe, this.shoeM, o0, shoe); mesh(K.sole, flat('#2a191a'), o0, shoe, null, false); mesh(K.sock, this.gloveM, o0, shoe);
      this.limb[s] = { arm: new Hose(this.root, this.limbM, .0195, .25), leg: new Hose(this.root, this.limbM, .021, .205), hand, shoe, open, fist };
    }
    const hit = new THREE.Mesh(new THREE.CapsuleGeometry(.2, .45, 4, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.position.y = .42; hit.userData.raccoon = this; this.root.add(hit); this.hit = hit;
    this.face(); this.tail = TAIL.map(p => ({ p: V(...p), v: V() })); this.tailReady = false;
  }
  face() {
    const h = this.bones.head; this.eyes = []; this.arcs = []; this.brows = []; const eg = new THREE.SphereGeometry(1, 28, 20), white = flat('#fffdf4'), arcM = flat('#fff3dc'); this.eyeMat = flat(this.eyeColor);
    for (const s of [1, -1]) {
      const x = s * .056, y = .65, z = frontZ(x, y), g = new THREE.Group(); g.position.set(x, y, z - .002).sub(REST.head); g.rotation.set(-.14, s * .24, -s * .05); h.add(g);
      const e = new THREE.Group(); g.add(e); const w = mesh(eg, white, V(0, 0, 0), e); w.scale.set(.0445, .063, .014); w.castShadow = false; 
      const pu = new THREE.Mesh(pieGeo(), this.eyeMat); pu.position.z = .0155; pu.scale.set(.0205, .036, 1); if (s < 0) pu.rotation.z = 0; e.add(pu); this.eyes.push({ e, pu, s });
      const a = new THREE.Mesh(new THREE.TorusGeometry(.031, .0062, 8, 20, Math.PI), arcM); a.position.set(0, -.012, .02); g.add(a); a.visible = false; this.arcs.push(a);
      const bx = s * .062, bz = frontZ(bx, .728), b = mesh(new THREE.CapsuleGeometry(.0068, .03, 4, 10), inkM, V(bx, .728, bz + .008), h, 'head', false); b.rotation.set(0, s * .3, Math.PI / 2 - s * .2); this.brows.push({ b, y: b.position.y, s });
    }
    const nz = frontZ(0, .592), n = mesh(new THREE.SphereGeometry(1, 20, 14), inkM, V(0, .596, nz + .008), h, 'head', false); n.scale.set(.035, .024, .023); const sh = mesh(new THREE.SphereGeometry(1, 12, 8), white, V(-.011, .605, nz + .028), h, 'head', false); sh.scale.set(.0085, .0052, .003);
    const curve = [], my = .543; for (let i = -8; i <= 8; i++) { const x = i / 8 * .066, y = my + x * x * 6.2 - (Math.abs(i) < 2 ? 0 : 0); curve.push(V(x, y, frontZ(x, y) + .0015).sub(REST.head)); }
    this.smile = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve), 28, .0042, 7), inkM); h.add(this.smile); for (const c of [curve[0], curve[16]]) { const d = new THREE.Mesh(new THREE.SphereGeometry(.0062, 10, 8), inkM); d.position.copy(c); h.add(d); }
    { const x = V(0, my - .02, frontZ(0, my - .012) - .004).sub(REST.head), mo = new THREE.Group(); mo.position.copy(x); h.add(mo); mesh(new THREE.SphereGeometry(1, 20, 14), flat('#5a1420'), V(0, 0, 0), mo); const to = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), flat('#e8564f')); to.scale.set(.66, .5, .8); to.position.set(0, -.42, .42); mo.add(to); this.mouth = mo; }
    const top = new THREE.Group(); top.position.set(0, .752, -.005).sub(REST.head); h.add(top); this.hatG = top; this.dress();
    // something to hold
    this.hold = new THREE.Group(); this.hold.position.set(0, .435, .2).sub(REST.chest); this.bones.chest.add(this.hold); this.hold.visible = false;
    const cookie = mesh(new THREE.CylinderGeometry(.046, .046, .018, 22), std('#c98a45', .9), V(0, 0, 0), this.hold); cookie.rotation.x = Math.PI / 2;
    for (let i = 0; i < 6; i++) mesh(new THREE.SphereGeometry(.008, 8, 6), std('#4a2a1a', .6), V(Math.cos(i * 2.4) * .009 * (i ** .5 + 1), Math.sin(i * 2.4) * .009 * (i ** .5 + 1), .01), this.hold);
  }
  dress() {
    LOOK = this.k;
    this.hatG.clear(); if (this.wearParts) this.wearParts.forEach(m => m.removeFromParent());
    (HATS[this.hat] || HATS.none)(this.hatG, this.hatColor); this.gl?.removeFromParent(); this.gl = (GLASSES[this.glasses] || GLASSES.none)(this.bones.head, this.hatColor); this.eyeMat.color.set(this.eyeColor); this.limbM.color.set(this.dark); this.shoeM.color.set(this.shoeColor); this.U.uPants.value.set(this.pantsColor); this.U.uShorts.value = this.pants === 'shorts' ? 1 : 0; const c = this.bones.chest, before = new Set(c.children); (WEAR[this.wear] || WEAR.none)(c, this.wearColor); this.wearParts = c.children.filter(x => !before.has(x));
    this.U.uCoat.value.set(this.coat); this.U.uDark.value.set(this.dark); this.U.uLight.value.set(this.light);
  }
  // switch pose; the difference decays away so nothing ever snaps
  play(name, blend = .32) {
    if (this.pose === name) return; this.pose = name; this.poseT = 0;
    if (this.out) { this.pending = this.out; } this.blendT = 0; this.blendD = blend;
  }
  get pos() { return this.root.position; }
  // bodies are redrawn 24 times a second when moving fast, 12 otherwise, like film
  update(dt) {
    this.acc += dt; this.root.rotation.set(0, this.yaw, 0); const quick = this.speed > .3 || this.blendT < .25 || ['air', 'land', 'crouch', 'cheer', 'dance', 'five', 'flip', 'skate', 'kick', 'climb', 'wire', 'dash', 'hurt'].includes(this.pose);
    if (this.acc < 1 / (quick ? this.k.fast : this.k.slow) - .002) return; const d = Math.min(this.acc, .12); this.acc = 0; this.draw(d);
  }
  draw(dt) {
    this.t += dt; this.poseT += dt; this.blendT += dt; const B = this.bones, name = this.pose;
    const P = POSES[name](name === 'dance' ? performance.now() / 1000 : this.t, this, this.poseT);
    if (this.pending) { for (const c of CH) this.off[c] = this.pending[c] - P[c]; for (const c of ['hrx', 'hry', 'hrz']) this.off[c] = Math.atan2(S(this.off[c]), Co(this.off[c])); this.pending = null; }
    const u = clamp(this.blendT / this.blendD, 0, 1), k = 1 - u * u * u * (u * (u * 6 - 15) + 10); if (k > 0) for (const c of CH) P[c] += (this.off[c] || 0) * k;
    // paws wrap around whatever it is carrying
    const cw = this.carry && ['idle', 'walk', 'sit', 'listen', 'inspect', 'land'].includes(name) ? 1 : 0; this.cw = (this.cw || 0) + (cw - (this.cw || 0)) * Math.min(1, dt * 9);
    if (this.carry) { const w = this.cw; for (const [c, v] of [['lax', -.03], ['lay', -.1], ['laz', .175], ['rax', .03], ['ray', -.1], ['raz', .175]]) P[c] = lerp(P[c], v + (c === 'lay' || c === 'ray' ? S(this.phase * TAU * 2) * .006 * this.speed : 0), w); this.carry.visible = w > .05; this.carry.scale.setScalar(Math.max(.001, w) * this.carryS); }
    if (this.toss > .01) { const g = this.toss, f = Math.exp(-(this.tossT || 0) * 16), c = Math.cos(this.tossA || 0), s = S(this.tossA || 0); P.rax = lerp(P.rax, -.02, g); P.ray = lerp(P.ray, -.02 + s * .17, g); P.raz = lerp(P.raz, .1 + c * (.1 + f * .06), g); P.cry = lerp(P.cry, .12 + f * .1, g * .7); P.look *= 1 - g * .3; }
    this.out = { ...P };
    // impact spring: landing and stopping make the body jiggle
    const sub = Math.ceil(dt / .012), hd = dt / sub; for (let i = 0; i < sub; i++) { this.squashV += (-this.squashX * 420 - this.squashV * 13) * hd; this.squashX += this.squashV * hd; }
    // head follows what the raccoon cares about
    let ty = 0, tp = 0; if (this.lookAt && P.look > .01) {
      v1.copy(this.lookAt.isVector3 ? this.lookAt : this.lookAt.pos).sub(this.root.position); if (this.lookAt.pos) v1.y += .5; v1.y -= .6; const d = Math.hypot(v1.x, v1.z);
      let a = Math.atan2(v1.x, v1.z) - this.yaw; a = Math.atan2(S(a), Co(a)); ty = clamp(a, -1.25, 1.25) * (Math.abs(a) > 2.4 ? 0 : 1); tp = clamp(-Math.atan2(v1.y, Math.max(d, .3)), -.6, .5);
    }
    const L = this.lk; for (let i = 0; i < sub; i++) { L.vy += ((ty * P.look - L.y) * 70 - L.vy * 13) * hd; L.y += L.vy * hd; L.vp += ((tp * P.look - L.p) * 70 - L.vp * 13) * hd; L.p += L.vp * hd; }
    this.root.rotation.set(0, this.yaw, 0);
    // spine chain
    const Z = this.k; B.head.scale.setScalar(Z.head);
    B.hips.position.set(P.hx, REST.hips.y + this.k.legs + P.hy, P.hz); B.hips.quaternion.setFromEuler(e1.set(P.hrx, P.hry, P.hrz + this.lean));
    const sq = clamp(1 + (P.sq - 1) * Z.bounce + this.squashX * 1.04 * Z.bounce, .55, 1.5), w = 1 / Math.sqrt(sq); B.spine.scale.set(w * Z.body, sq, w * Z.body); B.head.scale.divide(v1.set(Z.body, 1, Z.body)); B.spine.quaternion.setFromEuler(e1.set(P.srx, P.sry + L.y * .1, P.srz));
    B.chest.quaternion.setFromEuler(e1.set(P.crx + L.p * .15, P.cry + L.y * .2, P.crz)); B.head.quaternion.setFromEuler(e1.set(P.nrx + L.p * .8, P.nry + L.y * .68, P.nrz - L.y * .1, 'YXZ')); e1.order = 'XYZ';
    // noodle arms and legs
    this.root.updateMatrixWorld(true); m1.copy(this.root.matrixWorld).invert().multiply(B.chest.matrixWorld); const openHand = ['wave', 'five', 'cheer', 'dance', 'air', 'hug', 'talk', 'stretch', 'pet', 'sleep', 'land', 'skate', 'climb', 'wire', 'hurt'].includes(name) || (this.carry && this.cw > .5), hq = B.hips.quaternion;
    for (const s of ['L', 'R']) {
      const sg = s === 'L' ? 1 : -1, l = this.limb[s], o = s === 'L' ? 'la' : 'ra', f = s === 'L' ? 'lf' : 'rf';
      v3.copy(REST['arm' + s]).sub(REST.chest).add(v2.set(P[o + 'x'], P[o + 'y'], P[o + 'z']).multiplyScalar(Z.arms)).applyMatrix4(m1); l.hand.scale.set(Z.hands * sg, Z.hands, Z.hands); l.shoe.scale.setScalar(Z.shoes); l.arm.L = .227 * Z.arms; l.leg.L = .14 + Z.legs; v4.set(sg * .07, .025, .005).applyMatrix4(m1); v5.set(sg * .9, -.5, -.5).transformDirection(m1); l.arm.bend(v4, v3, v5);
      v6.copy(l.arm.end); const up = P[o + 'y'] > .02; v1.set(up || (openHand && P[o + 'z'] < .12) ? 0 : sg, 0, up ? -1 : .15).transformDirection(m1); v1.addScaledVector(v6, -v1.dot(v6)); if (v1.lengthSq() < .01) v1.set(0, 1, 0).addScaledVector(v6, -v6.y); v1.normalize(); v2.crossVectors(v6, v1); l.hand.position.copy(v3).addScaledVector(v6, -.004); l.hand.quaternion.setFromRotationMatrix(m2.makeBasis(v2, v6, v1)); l.open.visible = openHand; l.fist.visible = !openHand;
      v4.set(sg * .058, .165, 0).sub(REST.hips).applyQuaternion(hq).add(B.hips.position); v3.set(P[f + 'x'], P[f + 'y'], P[f + 'z']); if (P.fk > 0) { v6.copy(v3).sub(REST.hips).applyQuaternion(hq).add(B.hips.position); v3.lerp(v6, P.fk); }
      qa.setFromEuler(e1.set(P[f + 'p'], sg * .26, 0)); if (P.fk > 0) { qb.copy(hq).multiply(qa); qa.slerp(qb, P.fk); } l.shoe.position.copy(v3); l.shoe.quaternion.copy(qa); v5.set(sg * .55, 0, 1); if (P.fk > .5) v5.applyQuaternion(hq); v3.add(v6.set(0, .03, -.004).applyQuaternion(qa)); l.leg.bend(v4, v3, v5);
    }
    // face
    this.blink -= dt; if (this.blink < -.14) this.blink = 1.2 + Math.random() * 3.6; const bl = this.blink < 0 ? Math.abs(this.blink + .07) / .07 : 1, open = clamp(P.eye, 0, 1) * bl, joy = P.joy > .5, shut = P.eye < .12;
    this.eyes.forEach(({ e, pu, s }, i) => { e.visible = !joy && !shut; e.scale.set(this.k.eyes, this.k.eyes * Math.max(open, .08), 1); pu.position.x = clamp(L.y * .03 - s * .008, -.02, .02); pu.position.y = clamp(-L.p * .05, -.018, .018); const a = this.arcs[i]; a.visible = joy || shut; a.rotation.z = joy ? 0 : Math.PI; a.position.y = joy ? -.014 : .012; });
    const mo = clamp(P.mouth, 0, 1), fierce = name === 'walk' && this.speed > 1; for (const { b, y, s } of this.brows) { b.position.y = y + mo * .012 + (joy ? .008 : 0) - (fierce ? .006 : 0); b.rotation.z = Math.PI / 2 + s * (fierce ? .3 : shut ? -.3 : -.2 - mo * .12); }
    this.mouth.visible = mo > .06; this.mouth.scale.set(.03 + mo * .012, .004 + mo * .034, .016); this.mouth.position.y = .541 - REST.head.y - mo * .03; this.hold.visible = name === 'eat';
    // ears lag behind the head
    this.root.updateMatrixWorld(true); v1.setFromMatrixPosition(B.head.matrixWorld); const vy = clamp((v1.y - this.headPrev.y) / Math.max(dt, .001), -2, 2); v2.subVectors(v1, this.headPrev).divideScalar(Math.max(dt, .001)); this.headPrev.copy(v1);
    for (let i = 0; i < sub; i++) { this.earV += ((-vy * .3 - this.earS[0]) * 260 - this.earV * 14) * hd; this.earS[0] += this.earV * hd; } const ea = clamp(this.earS[0], -.6, .6), tw = S(this.t * 23) * .16 * smooth(.985, 1, S(this.t * .9 + this.seed));
    B.earL.quaternion.setFromEuler(e1.set(-P.ear * .5, tw, -ea - P.ear * .45 + tw)); B.earR.quaternion.setFromEuler(e1.set(-P.ear * .5, 0, ea + P.ear * .45));
    this.tailStep(dt, P);
  }
  tailStep(dt, P) {
    const B = this.bones, T = this.tail; B.hips.updateWorldMatrix(true, false); B.hips.matrixWorld.decompose(v1, qa, v2); v3.copy(REST.tail0).sub(REST.hips).applyQuaternion(qa).add(v1);
    const far = !this.tailReady || T[0].p.distanceTo(v3) > .6, n = clamp(Math.ceil(dt / .009), 1, 14), h = dt / n; q1.setFromEuler(e1.set(P.tp, P.ty, 0)); T[0].p.copy(v3);
    const want = this.want ||= TREST.map(() => new THREE.Quaternion()); q2.copy(qa);
    for (let i = 0; i < 6; i++) { q3.setFromEuler(e1.set(P.tp * .22, P.ty * .3 + S(this.t * 1.7 - i * .55) * .05, 0)); q2.multiply(q3); want[i].copy(q2); }
    if (far) { for (let i = 0; i < 6; i++) { T[i + 1].p.copy(TREST[i]).applyQuaternion(want[i]).multiplyScalar(TLEN[i]).add(T[i].p); T[i + 1].v.set(0, 0, 0); } this.tailReady = true; }
    for (let s = 0; s < n; s++) for (let i = 0; i < 6; i++) {
      const a = T[i], b = T[i + 1], K = 230 - i * 26; v4.copy(TREST[i]).applyQuaternion(want[i]).multiplyScalar(TLEN[i]).add(a.p).sub(b.p); b.v.addScaledVector(v4, K * h); b.v.y -= .9 * h; b.v.multiplyScalar(Math.exp(-9 * h)); v5.copy(b.p);
      b.p.addScaledVector(b.v, h); if (b.p.y < this.floor + .075) b.p.y = lerp(b.p.y, this.floor + .075, .5); v4.subVectors(b.p, a.p).setLength(TLEN[i]); b.p.copy(a.p).add(v4); b.v.copy(b.p).sub(v5).divideScalar(h).clampLength(0, 6);
    }
    q3.copy(qa); for (let i = 0; i < 6; i++) { v4.copy(TREST[i]).applyQuaternion(want[i]); v5.subVectors(T[i + 1].p, T[i].p).normalize(); q1.setFromUnitVectors(v4, v5).multiply(want[i]); B['tail' + i].quaternion.copy(q3.invert()).multiply(q1); q3.copy(q1); }
  }
  setCarry(obj, size) { // a tiny version of a keepsake
    this.carry?.removeFromParent(); this.carry = null; if (!obj) return; this.carryS = .2 / Math.max(size.x, size.y, size.z); const g = this.carry = new THREE.Group(); g.add(obj); g.position.set(0, .335, .215).sub(REST.chest); this.bones.chest.add(g); g.scale.setScalar(.001);
  }
  get style() { const o = {}; for (const k of ['name', 'coat', 'dark', 'light', 'hat', 'hatColor', 'wear', 'wearColor', 'glasses', 'eyeColor', 'pants', 'pantsColor', 'shoeColor']) o[k] = this[k]; return o; }
  jolt(v) { this.squashV -= v; }
  dispose() { this.root.removeFromParent(); for (const s of ['L', 'R']) { this.limb[s].arm.g.dispose(); this.limb[s].leg.g.dispose(); } }
}

/* the same pens and paints, for the rest of the town */
export const PEN = { paint, flat, lined, Hose, parts, pieGeo, LINE, get ink() { return inkM; }, line(w = 1) { LOOK = { line: w, mono: 0 }; return outline(); }, bop };
