// Small living things around the street: ducks on the pond, butterflies by day, fireflies by night.
import * as THREE from 'three';
import { Pile, shapes } from './town.js';
const { ball } = shapes, S = Math.sin, C = Math.cos, PI = Math.PI;
export function townDetails() {
  const g = new THREE.Group(), quiet = m => { m.traverse(o => { o.raycast = () => { }; }); return m; };
  // a duck and her two ducklings, paddling round the pond in a line
  const duck = (k, c) => { const K = new Pile(); K.add(ball(1, 16, 12), c, 0, .1, 0, 0, 0, 0, .2, .13, .14); K.add(ball(.085, 14, 10), c, .15, .26, 0); K.add(new THREE.ConeGeometry(.035, .1, 8), '#f29a2e', .26, .25, 0, 0, 0, -PI / 2); K.add(ball(.014, 6, 5), '#1c1316', .2, .29, .06); K.add(ball(.014, 6, 5), '#1c1316', .2, .29, -.06); K.add(ball(1, 10, 8), c, -.2, .16, 0, 0, 0, .5, .07, .05, .08); const m = quiet(K.mesh({ line: 1.1 })); m.scale.setScalar(k); g.add(m); return m; };
  const ducks = [duck(1, '#fffaf1'), duck(.55, '#ffd65c'), duck(.55, '#ffd65c')], PX = -5.6, PZ = 6.3;
  // butterflies: two wings that clap
  const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, .09, .07, 0, .1, -.05, 0, 0, 0, 0, .1, -.05, 0, .05, -.09, 0]), 3));
  const flies = ['#f7a3b4', '#ffd65c', '#8fd3f2', '#fff6e2', '#f29a2e', '#c9a0f0', '#ffd65c'].map((c, i) => { const b = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, toneMapped: false }), L = new THREE.Mesh(wing, m), R = new THREE.Mesh(wing, m); R.scale.x = -1; b.add(L, R); for (const o of [L, R]) o.raycast = () => { }; g.add(b); return { b, L, R, ax: [-7.5, -3.4, -9.2, 4.4, 9.6, -1, 1.8][i], az: [5.2, 7.6, 3.6, 6.6, 6.2, 8.4, 4.2][i], p: i * 1.7 }; });
  // fireflies
  const N = 36, P = new Float32Array(N * 3), seed = []; for (let i = 0; i < N; i++) seed.push([(i * 7.31 % 1) * 24 - 12, .4 + (i * 3.17 % 1) * 1.8, 3.2 + (i * 5.73 % 1) * 6, i * 2.1]); const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const glow = new THREE.Points(fg, new THREE.PointsMaterial({ color: '#e8f29a', size: 5, sizeAttenuation: false, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); glow.raycast = () => { }; glow.frustumCulled = false; g.add(glow);
  g.tick = (t, night) => {
    ducks.forEach((d, i) => { const a = t * .22 - i * .42, x = PX + C(a) * 1.45, z = PZ + S(a) * .88; d.position.set(x, .03 + S(t * 3 + i) * .012, z); d.rotation.y = Math.atan2(C(a) * .88, S(a) * 1.45) + PI; d.rotation.z = S(t * 2.4 + i * 2) * .06; });
    const day = night < .5; for (const f of flies) { f.b.visible = day; if (!day) continue; const q = t * .5 + f.p; f.b.position.set(f.ax + S(q) * 1.5 + S(q * 2.3) * .5, .7 + S(q * 1.7) * .35 + S(t * 6 + f.p) * .05, f.az + C(q * .8) * 1.1); f.b.rotation.y = q * 1.3; const w = Math.abs(S(t * 13 + f.p)) * 1.2; f.L.rotation.y = -w; f.R.rotation.y = w; }
    glow.visible = night > .3; if (glow.visible) { for (let i = 0; i < N; i++) { const [x, y, z, p] = seed[i]; P[i * 3] = x + S(t * .4 + p) * .8; P[i * 3 + 1] = y + S(t * .7 + p * 2) * .3; P[i * 3 + 2] = z + C(t * .3 + p) * .8; } fg.attributes.position.needsUpdate = true; glow.material.opacity = (night - .3) / .7 * (.65 + S(t * 2.2) * .25); }
  };
  return g;
}
