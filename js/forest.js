// The woods past the end of the street: big sleepy trees, a brook, a campfire and things that bounce.
import * as THREE from 'three';
import { PEN } from './raccoon.js';
import { Pile, shapes } from './town.js';
import { Caps } from './fun.js';

const { rb, cyl, ball, tor } = shapes, V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI, R = Math.random, S = Math.sin, C = Math.cos;
export const FOREST = { w: 36, d: 20, h: 4 };
export const GATE = { x: -16.6, z: 2.2 }, HIVE = { x: 12.6, z: -4.2 }, RING = { x: 3.2, z: 5.6 };
export const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const TREES = [[-14.5, -5.5, 1.5], [-10.2, -7, 1.9], [-5.4, -5.8, 1.6], [-.6, -7.4, 2.1], [4.6, -6.2, 1.7], [9.2, -7.3, 2], [12.6, -4.2, 2.3], [16, -6.4, 1.6], [-15.6, 6.8, 1.7], [-9.6, 7.6, 1.5], [-12.2, .6, 1.3], [8.4, 7.6, 1.8], [14.6, 6.2, 1.6], [16.9, 8.2, 1.4], [-3.8, 1.2, 1.25], [6.6, -1.2, 1.3]];
const BROOK = x => 2.6 + S(x * .32) * 1.5 + S(x * .11 + 1) * .8; // z of the middle of the brook at x
const STONES = [-9, -1.5, 9.8];
// a wooden signpost; tap it to walk to another place
export function post(label, to, dir = 1) { const P = new Pile(); P.add(cyl(.06, .07, 1.5, 10), '#8a5a2c', 0, .75, 0); P.add(rb(1.1, .34, .07, .03), '#e9cf9a', dir * .1, 1.3, .02); P.add(new THREE.ConeGeometry(.2, .3, 3), '#e9cf9a', dir * .78, 1.3, .02, 0, 0, -dir * PI / 2, 1, 1, .2); const m = P.mesh({ line: 1.4 }), lab = new THREE.Mesh(new THREE.PlaneGeometry(.95, .26), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, map: paint(380, 104, (g, w, h) => { g.fillStyle = '#2b2430'; g.font = '700 ' + (label.length > 10 ? 50 : 60) + 'px Figtree, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, w / 2, h / 2 + 4, w - 16); }) })); lab.position.set(dir * .1, 1.3, .065); m.add(lab); m.traverse(o => { o.userData.trail = to; }); return m; }
export class Forest {
  constructor(sim, room, got) {
    this.sim = sim; const G = this.g = new THREE.Group(), K = new Pile(); this.t = 0; this.picks = []; this.solid = []; this.lamps = [V(-6.2, .8, 4.9)]; this.lampOff = new Set(); PEN.line(1.5);
    let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    const std = map => new THREE.MeshStandardMaterial({ map, roughness: 1, envMapIntensity: .35 }), W = FOREST.w, D = FOREST.d;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(W + 30, D + 22), std(paint(2048, 1536, (g, w, h) => {
      g.fillStyle = '#5c9a4a'; g.fillRect(0, 0, w, h); const X = x => (x + (W + 30) / 2) / (W + 30) * w, Z = z => (z + (D + 22) / 2) / (D + 22) * h, k = w / (W + 30);
      for (let i = 0; i < 900; i++) { g.fillStyle = ['rgba(120,180,90,.35)', 'rgba(50,110,60,.3)', 'rgba(150,200,110,.25)'][i % 3]; g.beginPath(); g.ellipse(r() * w, r() * h, 12 + r() * 40, 7 + r() * 16, r() * 3, 0, 7); g.fill(); }
      // the path from the gate to the hive, and the brook
      g.lineCap = g.lineJoin = 'round'; const path = (c, lw) => { g.strokeStyle = c; g.lineWidth = lw * k; g.beginPath(); g.moveTo(X(-19), Z(2.2)); g.bezierCurveTo(X(-10), Z(2.6), X(-8), Z(-1.5), X(-2), Z(-1.6)); g.bezierCurveTo(X(4), Z(-1.7), X(8), Z(-3.4), X(12.4), Z(-2.6)); g.stroke(); }; path('#3d6b3a', 1.75); path('#c9a877', 1.45); path('#d8ba8a', 1.0);
      const brook = (c, lw) => { g.strokeStyle = c; g.lineWidth = lw * k; g.beginPath(); for (let x = -34; x <= 34; x += .5) g.lineTo(X(x), Z(BROOK(x))); g.stroke(); }; brook('#2b2430', 1.5); brook('#4fb3c4', 1.3); brook('#8fdde0', .5);
      g.fillStyle = '#fff6e2'; for (let i = 0; i < 160; i++) { g.beginPath(); g.arc(r() * w, r() * h, 3, 0, 7); g.fill(); } g.fillStyle = '#f7a3b4'; for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(r() * w, r() * h, 3.5, 0, 7); g.fill(); }
    }))); ground.rotation.x = -PI / 2; ground.receiveShadow = true; G.add(ground); this.ground = ground;
    // a wall of far trees all round
    const far = paint(1024, 256, (g, w, h) => { g.clearRect(0, 0, w, h); for (let L = 0; L < 3; L++) { g.fillStyle = ['#1f4a3a', '#2a5f43', '#37764c'][L]; for (let i = 0; i < 26; i++) { const x = (i * 41 + L * 17) % w, t = 30 + L * 34 + r() * 40; g.beginPath(); g.moveTo(x - 46, h); g.quadraticCurveTo(x - 50, t + 40, x, t); g.quadraticCurveTo(x + 50, t + 40, x + 46, h); g.fill(); g.fillRect(x - 6, h - 40, 12, 40); } } }); far.wrapS = THREE.RepeatWrapping;
    for (const [x, z, ry, len] of [[0, -D / 2 - 2.5, 0, W + 14], [-W / 2 - 3, 0, PI / 2, D + 10], [W / 2 + 3, 0, -PI / 2, D + 10]]) { const t = far.clone(); t.repeat.x = len / 16; t.needsUpdate = true; const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 8), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false })); m.position.set(x, 3.7, z); m.rotation.y = ry; m.raycast = () => { }; G.add(m); }
    // living trees
    this.trees = TREES.map(([x, z, k], i) => {
      const g = new THREE.Group(), T = new Pile(), leaf = ['#3f8a4e', '#2e7d4f', '#5a9a42', '#4f9d62'][i % 4]; T.add(cyl(.26 * k, .36 * k, 2.2 * k, 12), '#7d4f2e', 0, 1.1 * k, 0); for (const sx of [-1, 1]) T.add(cyl(.07 * k, .1 * k, .7 * k, 8), '#7d4f2e', sx * .42 * k, 1.5 * k, 0, 0, 0, -sx * .9);
      T.add(ball(1.15 * k, 18, 13), leaf, 0, 2.9 * k, 0); T.add(ball(.8 * k, 16, 12), leaf, -.8 * k, 2.4 * k, .1); T.add(ball(.85 * k, 16, 12), leaf, .78 * k, 2.5 * k, -.1); T.add(ball(.6 * k, 14, 10), leaf, .1 * k, 3.7 * k, 0);
      for (const sx of [-1, 1]) { T.add(ball(1, 14, 10), '#fff6e2', sx * .13 * k, 1.35 * k, .3 * k, 0, 0, 0, .09 * k, .12 * k, .05 * k); T.add(ball(.045 * k, 10, 8), '#1c1316', sx * .13 * k, 1.33 * k, .345 * k); } T.add(tor(.09 * k, .022 * k, 12, PI), '#1c1316', 0, 1.14 * k, .32 * k, 0, 0, PI);
      const m = T.mesh({ line: 1.5 }); m.traverse(o => { o.userData.woods = { tree: i }; }); g.add(m); g.position.set(x, 0, z); g.rotation.y = (r() - .5) * .5; G.add(g); this.picks.push(g); this.solid.push({ x, z, r: .4 * k }); return { g, x, z, k, v: 0, a: 0, ph: r() * 6 };
    });
    // the hive hangs from the biggest tree
    K.add(cyl(.09, .13, 3.4, 8), '#7d4f2e', HIVE.x - .7, 3.75, HIVE.z + 1.5, 1.05, .45, 0);
    // bushes, logs, rocks
    for (const [x, z, q] of [[-13, -2.6, 1], [-7.8, -3.2, .8], [1.6, -4.2, 1.1], [10.6, 1.4, .9], [-1, 7.9, 1.1], [15.2, 3.4, 1], [-16.4, -1.6, .9], [5.6, 2.2, .7]]) { K.add(ball(1, 14, 10), '#4f9d62', x, .3 * q, z, 0, 0, 0, .7 * q, .45 * q, .55 * q); K.add(ball(1, 12, 9), '#5fae6c', x + .45 * q, .26 * q, z + .1, 0, 0, 0, .45 * q, .34 * q, .4 * q); for (let i = 0; i < 4; i++) K.add(ball(.05, 8, 6), i % 2 ? '#f7a3b4' : '#d8431c', x - .3 * q + i * .22 * q, .5 * q + (i % 2) * .08, z + .42 * q); this.solid.push({ x: x + .1, z, r: .55 * q }); }
    for (const [x, z, ry] of [[-6.2, 6.3, .3], [-7.7, 4.6, -1.1], [10.2, -1.2, .2]]) { K.add(cyl(.2, .2, 1.3, 14), '#8a5a2c', x, .2, z, 0, ry, PI / 2); for (const e of [-1, 1]) K.add(cyl(.17, .17, .02, 14), '#e9cf9a', x + C(ry) * e * .66, .2, z - S(ry) * e * .66, 0, ry, PI / 2); this.solid.push({ x, z, r: .5 }); }
    for (const [x, z, q] of [[-11, 4.4, .5], [.4, .4, .4], [13.2, 2.2, .6], [7.6, 5.2, .45], [-3, -4.2, .5]]) { K.add(ball(1, 9, 7), '#9aa3ad', x, .2 * q, z, 0, r() * 3, 0, .7 * q, .5 * q, .6 * q); this.solid.push({ x, z, r: .5 * q }); }
    for (const x of STONES) for (const o of [-.45, 0, .45]) K.add(cyl(.2, .22, .08, 12), '#b9bfc8', x + o * .2, .03, BROOK(x) + o);
    // campfire
    { const [x, z] = [-6.2, 4.9]; for (let i = 0; i < 8; i++) K.add(ball(.1, 8, 6), '#8d8798', x + C(i * .785) * .42, .06, z + S(i * .785) * .42); for (const a of [.4, 1.5, 2.6]) K.add(cyl(.05, .06, .6, 8), '#5a3a2a', x, .12, z, PI / 2 - .25, a, 0); this.solid.push({ x, z, r: .5 }); const F = new Pile(); F.add(new THREE.ConeGeometry(.2, .55, 10), '#f2b632', 0, .3, 0); F.add(new THREE.ConeGeometry(.12, .36, 8), '#fff0a8', 0, .24, .02); F.add(new THREE.ConeGeometry(.1, .3, 8), '#e4572e', .12, .2, 0); const f = this.fire = F.mesh({ mat: PEN.flat('#ffffff'), line: 1.1, shadow: false }); f.position.set(x, .08, z); f.raycast = () => { }; G.add(f); const L = this.glow = new THREE.PointLight('#ffb35a', 6, 7, 1.6); L.position.set(x, .8, z); G.add(L); }
    // mushrooms in a ring: step on them to bounce
    this.shrooms = []; for (let i = 0; i < 7; i++) { const a = i / 7 * 2 * PI, x = RING.x + C(a) * 1.25, z = RING.z + S(a) * .95, c = ['#d8431c', '#f7a3b4', '#f2b632', '#6a4c93'][i % 4], M = new Pile(); M.add(cyl(.09, .12, .3, 10), '#fff1dc', 0, .15, 0); M.add(ball(1, 16, 10), c, 0, .34, 0, 0, 0, 0, .3, .17, .3); for (const [dx, dz] of [[.1, .12], [-.12, .05], [0, -.14]]) M.add(ball(.045, 8, 6), '#fff6e2', dx, .47, dz); const m = M.mesh({ line: 1.3 }); m.position.set(x, 0, z); m.traverse(o => { o.userData.woods = { shroom: i }; }); G.add(m); this.picks.push(m); this.shrooms.push({ m, x, z, v: 0, y: 0, cool: 0 }); }
    for (const [lab, to, dir, x, z] of [['The block', 'town', -1, GATE.x, GATE.z], ['The docks', 'cove', 1, 16.8, -1.6]]) { const m = post(lab, to, dir); m.position.set(x, 0, z); G.add(m); this.picks.push(m); this.solid.push({ x, z, r: .2 }); }
    const fix = K.mesh({ line: 1.4 }); fix.raycast = () => { }; G.add(fix);
    // fireflies and falling leaves
    const dot = paint(64, 64, g => { const q = g.createRadialGradient(32, 32, 1, 32, 32, 31); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.4, 'rgba(255,255,255,.4)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); });
    this.flies = Array.from({ length: 26 }, (_, i) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: '#e8f29a', transparent: true, depthWrite: false, toneMapped: false })); m.scale.setScalar(.16); m.raycast = () => { }; G.add(m); return { m, x: (r() - .5) * W, z: (r() - .5) * D, y: .5 + r() * 1.6, ph: r() * 9, sp: .4 + r() * .6 }; });
    this.block = (x, z) => { if (Math.abs(x) > W / 2 - .5 || Math.abs(z) > D / 2 - .5) return true; if (Math.abs(z - BROOK(x)) < .62 && !STONES.some(q => Math.abs(x - q) < .6)) return true; for (const o of this.solid) if (Math.hypot(x - o.x, z - o.z) < o.r + .16) return true; return false; };
    this.night = n => { room.scene.background.set(new THREE.Color('#9fd0b0').lerp(new THREE.Color('#12213a'), n)); room.hemi.intensity = 1.9 - n * .9; room.sun.intensity = 2.3 - n * 1.7; room.sun.color.set(n > .5 ? '#9fb4ff' : '#fff0c8'); room.scene.environmentIntensity = .3 - n * .15; this.n = n; };
    const sp = []; for (let i = 0; i < 60 && sp.length < 18; i++) { const p = [(r() - .5) * (W - 4), (r() - .5) * (D - 3)]; if (!this.block(...p) && !sp.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 3)) sp.push(p); } this.caps = new Caps(G, sp, got, 'w');
  }
  inside(p) { return p.y < 3.6 * 2.3 && this.trees.some(T => Math.hypot(p.x - T.x, p.z - T.z) < (p.y > 1.7 * T.k ? 1.1 * T.k : .3 * T.k) && p.y < 4.2 * T.k); }
  // tap a tree to shake it, a mushroom to bounce on it
  label(w) { return w.tree !== undefined ? 'Shaking a tree' : 'Bouncing'; } verb(w) { return w.tree !== undefined ? 'Shake the tree' : 'Bounce'; }
  near(x, z) { const i = this.trees.findIndex(T => Math.hypot(x - T.x, z - T.z) < .5 * T.k + .9); if (i >= 0) return { tree: i }; const s = this.shrooms.findIndex(M => Math.hypot(x - M.x, z - M.z) < .8); return s >= 0 ? { shroom: s } : null; }
  *poke(a, w, on) {
    const { sim } = this; if (w.tree !== undefined) { const T = this.trees[w.tree], d = Math.atan2(a.pos.x - T.x, a.pos.z - T.z); yield* sim.walk(a, { x: T.x + S(d) * (.5 * T.k + .35), z: T.z + C(d) * (.5 * T.k + .35) }, { run: true, stop: .25 }); yield* sim.face(a, T); a.jolt?.(2); T.v += 5; on.sfx?.('boing', .6); sim.burst(V(T.x, 2.6 * T.k, T.z), 'confetti', 16, ['#3f8a4e', '#5a9a42', '#8fc31f', '#f2b632']); if (!T.gave && R() < .5) { T.gave = 1; yield* sim.wait(a, .35); on.cap(); sim.say(a, 'bang', 1); } else yield* sim.wait(a, .3); }
    else if (w.shroom !== undefined) { const M = this.shrooms[w.shroom]; yield* sim.walk(a, { x: M.x, z: M.z + .35 }, { run: true, stop: .2 }); for (let i = 0; i < 3; i++) { M.v = -7; on.sfx?.('boing', 1.2 + i * .2); yield* sim.hop(a, V(M.x + (i === 2 ? .5 : 0), 0, M.z + (i === 2 ? .6 : .02)), 0, .55 + i * .25); } }
  }
  tick(dt, me, on) {
    const { sim } = this; this.t += dt; const t = this.t, n = this.n || 0; this.caps.tick(dt, t, me, on, sim);
    for (const T of this.trees) { T.v += (-T.a * 60 - T.v * 3) * Math.min(dt, .03); T.a += T.v * Math.min(dt, .03); T.g.rotation.z = S(t * .9 + T.ph) * .02 + T.a * .12; T.g.scale.y = 1 + PEN.bop(t + T.ph) * .012 + Math.abs(T.a) * .03; }
    for (const M of this.shrooms) { M.cool -= dt; if (M.cool < 0 && !me.up && me.pos.y < .1 && Math.hypot(me.pos.x - M.x, me.pos.z - M.z) < .3) { M.cool = .8; M.v = -6; on.sfx?.('boing', 1.3); } M.v += (-M.y * 160 - M.v * 7) * Math.min(dt, .03); M.y += M.v * Math.min(dt, .03); const k = 1 + M.y; M.m.scale.set(1 / Math.sqrt(Math.max(.4, k)), Math.max(.4, k), 1 / Math.sqrt(Math.max(.4, k))); }
    const f = this.fire; f.scale.set(1 + S(t * 13) * .08, 1 + S(t * 17) * .14 + S(t * 7) * .08, 1); f.rotation.y = t * 2; this.glow.intensity = (4 + S(t * 15) * 1.2 + S(t * 9.3) * .8) * (.6 + n * .9);
    for (const F of this.flies) { F.m.position.set(F.x + S(t * F.sp + F.ph) * 1.4, F.y + S(t * 1.7 + F.ph) * .3, F.z + C(t * F.sp * .8 + F.ph) * 1.2); F.m.material.opacity = (.35 + n * .65) * (.5 + .5 * S(t * 3 + F.ph)); }
  }
}
