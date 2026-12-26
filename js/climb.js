// Up high: treetops, rooftops, telephone poles and the wires between them.
import * as THREE from 'three';
import { PEN } from './raccoon.js';
import { Pile, shapes } from './town.js';

const { rb, cyl, ball, tor } = shapes, V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI, R = Math.random, S = Math.sin, C = Math.cos, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(S(a), C(a)), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const H = 4.3, FAR = 6.9, POLES = [[-15.8, 2.85], [-9, 2.85], [-3, 2.85], [4.4, 2.7], [9.95, 2.85], [15.8, 2.85], [-15.8, -2.95], [-3.95, -2.95], [15.8, -2.95]], SPANS = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [0, 6], [2, 7], [5, 8]];

export class High {
  constructor(town, sim) {
    this.town = town; this.sim = sim; const N = this.nodes = [], G = town.g; G.updateMatrixWorld(true);
    // treetops
    for (const s of town.spots) if (s.kind === 'tree' && !s.back) { const a = s.L.ry[s.i], n = { kind: 'tree', x: s.x + C(a) * .1 * s.s, z: s.z - S(a) * .1 * s.s, y: 2.72 * s.s, s, r: .17 * s.s + .16, tx: s.x, tz: s.z }; s.node = n; N.push(n); }
    // rooftops: the highest spot that is not a spike
    const ray = new THREE.Raycaster(), hit = (h, x, z) => { ray.set(V(x, 9, z), V(0, -1, 0)); return ray.intersectObject(h.m, false)[0]?.point.y ?? 0; };
    town.houses.forEach((h, i) => { const o = town.solid[i]; let b = null; for (let a = -3; a <= 3; a++) for (let e = -3; e <= 3; e++) { const x = o.x + a * .22, z = o.z + e * .22, y = hit(h, x, z), m = Math.min(y, hit(h, x + .14, z), hit(h, x - .14, z), hit(h, x, z + .14), hit(h, x, z - .14)), sc = m - Math.hypot(a, e) * .05; if (!b || sc > b.sc) b = { sc, x, z, y }; } const n = { kind: 'roof', x: b.x, z: b.z, y: b.y - .02, h, i }; h.node = n; N.push(n); });
    // telephone poles, a little sleepy
    const K = new Pile(), P = POLES.map(([x, z], i) => { const turn = i < 6 ? PI / 2 : 0; K.add(cyl(.085, .125, H, 14), '#8a5a38', x, H / 2, z); K.add(cyl(.15, .17, .16, 14), '#5e3c28', x, .08, z); K.add(rb(1.15, .1, .1, .03), '#a56c43', x, H - .28, z, 0, turn); K.add(rb(.8, .09, .09, .03), '#a56c43', x, H - .62, z, 0, turn); for (const k of [-.48, .48]) K.add(cyl(.045, .06, .13, 10), '#19a7a0', x + C(turn) * k, H - .17, z - S(turn) * k); K.add(cyl(.11, .11, .05, 14), '#5e3c28', x, H + .01, z); for (let k = 0; k < 5; k++) K.add(rb(.3, .035, .035, .012), '#5e3c28', x, .8 + k * .55, z + (k % 2 ? .02 : -.02)); for (const s of [-1, 1]) { K.add(ball(1, 12, 9), '#fffdf4', x + s * .062, 2.32, z + .095, 0, 0, 0, .055, .085, .03); K.add(ball(1, 8, 6), PEN.LINE, x + s * .058, 2.3, z + .122, 0, 0, 0, .026, .045, .012); } K.add(tor(.05, .011, 10, PI), PEN.LINE, x, 2.17, z + .115, 0, 0, PI); town.solid.push({ x, z, r: .15 }); const n = { kind: 'pole', x, z, tx: x, tz: z, y: H + .035, r: .27 }; N.push(n); town.spots.push({ kind: 'pole', x, z, node: n, c: [V(x, H, z), V(x, 3.4, z), V(x, 2.6, z), V(x, 1.8, z), V(x, 1, z), V(x, .4, z)], r: [.42, .4, .4, .38, .36, .34] }); return n; });
    // the wires: you can walk the top one, the other two are just for looks
    const K2 = new Pile(); this.spans = SPANS.map(([i, j]) => { const a = P[i], b = P[j], L = flat(a, b), sag = .1 + L * .055, at = u => V(a.x + (b.x - a.x) * u, H + .035 - sag * 4 * u * (1 - u), a.z + (b.z - a.z) * u), pts = Array.from({ length: 13 }, (_, k) => at(k / 12)), geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'chordal'), 28, .021, 5); const m = new THREE.Mesh(geo, PEN.ink); m.raycast = () => { }; m.castShadow = true; m.frustumCulled = false; G.add(m); const nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L; for (const s of [-.48, .48]) K2.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, k) => { const u = k / 8; return V(a.x + (b.x - a.x) * u + nx * s, H - .12 - (sag + .22) * 4 * u * (1 - u), a.z + (b.z - a.z) * u + nz * s); })), 18, .008, 4), PEN.LINE);
      const sp = { a, b, L, at, m, y0: Float32Array.from({ length: geo.attributes.position.count }, (_, k) => geo.attributes.position.getY(k)), d: 0, v: 0, u: .5, load: 0 }; const n = Math.round(L / .5); town.spots.push({ kind: 'wire', sp, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, c: Array.from({ length: n - 1 }, (_, k) => at((k + 1) / n)), us: Array.from({ length: n - 1 }, (_, k) => (k + 1) / n), r: Array(n - 1).fill(.17) }); return sp; });
    const fix = K.mesh({ line: 1.2 }); const thin = K2.mesh({ line: 0, mat: PEN.ink, shadow: false }); for (const m of [fix, thin]) { m.raycast = () => { }; G.add(m); }
    // who can reach whom
    for (const n of N) n.to = []; for (const sp of this.spans) { sp.a.to.push({ n: sp.b, sp, c: sp.L }); sp.b.to.push({ n: sp.a, sp, c: sp.L }); }
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) { const a = N[i], b = N[j], d = flat(a, b); if (d > FAR || this.spans.some(s => (s.a === a && s.b === b) || (s.a === b && s.b === a)) || !this.clear(a, b)) continue; a.to.push({ n: b, c: d * 1.15 + .8 }); b.to.push({ n: a, c: d * 1.15 + .8 }); }
    this.caps = []; N.forEach((n, i) => { if (n.kind === 'roof' || (n.kind === 'tree' && i % 3 !== 1)) this.caps.push([n.x, n.z, n.y]); }); for (const s of this.spans) for (let k = 1; k * 1.25 < s.L; k++) { const p = s.at(k * 1.25 / s.L); this.caps.push([p.x, p.z, p.y]); }
  }
  arc(p, q) { const d = flat(p, q); return { T: .4 + d * .072 + Math.abs(q.y - p.y) * .03, h: .5 + d * .14 + Math.max(0, q.y - p.y) * .3 }; }
  clear(a, b) { const { h } = this.arc(a, b); for (let k = 1; k < 14; k++) { const u = k / 14, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u, y = a.y + (b.y - a.y) * u + 4 * u * (1 - u) * h; for (const [i, e] of this.town.houses.entries()) { const o = this.town.solid[i]; if (a.h === e || b.h === e) continue; if (y < e.node.y + .1 && Math.abs(x - o.x) < o.w / 2 && Math.abs(z - o.z) < o.d / 2) return false; } } return true; }
  dip(sp, u) { return sp.d * Math.min(u / Math.max(.05, sp.u), (1 - u) / Math.max(.05, 1 - sp.u)); }
  onWire(sp, u) { const p = sp.at(u); p.y -= this.dip(sp, u); return p; }
  place(up) { return up.sp ? this.onWire(up.sp, up.u) : V(up.x, up.y, up.z); }
  // shortest way between two perches; a perch is a node or a spot along a wire
  route(from, to) {
    if (from.sp && to.sp === from.sp) return [{ sp: to.sp, u: to.u }]; const D = new Map(), prev = new Map(), open = new Set(), set = (n, d, p) => { if (d < (D.get(n) ?? 1e9)) { D.set(n, d); prev.set(n, p); open.add(n); } }; if (from.sp) { set(from.sp.a, from.u * from.sp.L, { sp: from.sp, u: 0 }); set(from.sp.b, (1 - from.u) * from.sp.L, { sp: from.sp, u: 1 }); } else set(from, 0, null);
    while (open.size) { let u = null; for (const n of open) if (!u || D.get(n) < D.get(u)) u = n; open.delete(u); for (const e of u.to) set(e.n, D.get(u) + e.c, { from: u, sp: e.sp, u: e.sp ? (e.sp.b === e.n ? 1 : 0) : 0, n: e.n }); }
    let end = to; const tail = []; if (to.sp) { const a = (D.get(to.sp.a) ?? 1e9) + to.u * to.sp.L, b = (D.get(to.sp.b) ?? 1e9) + (1 - to.u) * to.sp.L; end = a < b ? to.sp.a : to.sp.b; tail.push({ sp: to.sp, u: to.u, enter: a < b ? 0 : 1 }); } if (!D.has(end)) return null; const out = []; for (let n = end; n && prev.get(n);) { const p = prev.get(n); out.unshift({ ...p, n }); n = p.from; } return [...out, ...tail];
  }
  *leap(a, up) { // crouch, fly, flip if it is far
    const { sim } = this, q0 = this.place(up), y0 = a.yaw, dy = wrap(Math.atan2(q0.x - a.pos.x, q0.z - a.pos.z) - y0); a.speed = 0; a.play('crouch', .07); let t = 0; while (t < .15) { t += yield; a.yaw = y0 + dy * Math.min(1, t / .15); } const p0 = a.pos.clone(), d = flat(p0, q0), { T, h } = this.arc(p0, q0); a.up = up; a.wire = 0; a.flipT = T * .96; a.play(d > 3.2 ? 'flip' : 'air', .07); sim.sfx?.('boing', .9 + R() * .3); t = 0;
    while (t < T) { t += yield; const u = Math.min(1, t / T), q = this.place(up); a.pos.lerpVectors(p0, q, u); a.pos.y = p0.y + (q.y - p0.y) * u + 4 * u * (1 - u) * h; a.floor = u < .5 ? 0 : q.y; }
    a.pos.copy(this.place(up)); a.floor = a.pos.y; a.play('land', .05); a.jolt(4); this.land(a, up); yield* sim.wait(a, .14);
  }
  land(a, up) { const f = this.fun, me = a === this.sim.me; if (up.kind === 'tree') { f.shake(up.s, 1); if (me) f.drop(up.s, a, f.on); } else if (up.kind === 'roof') { up.h.poke(6); this.sim.puff(a.pos, 6, .2); if (me) this.sim.sfx?.('boing', .55); } else for (const s of this.spans) if (s.a === up || s.b === up) s.v += .9; }
  *wire(a, sp, u1) { // one foot in front of the other
    const { sim } = this; let u = a.up.sp === sp ? a.up.u : a.up === sp.b ? 1 : 0; a.up = { sp, u }; a.wire = Math.sign(u1 - u) || 1; const w = Math.atan2(sp.b.x - sp.a.x, sp.b.z - sp.a.z) + (a.wire < 0 ? PI : 0), top = a === sim.me ? 2.5 : 1.1; a.play('wire', .2); sp.v += .4;
    while (Math.abs(u1 - u) > .002) { const dt = yield; a.yaw += clamp(wrap(w - a.yaw) * 10, -9, 9) * dt; const go = Math.abs(wrap(w - a.yaw)) < .6 ? Math.min(top, .5 + Math.abs(u1 - u) * sp.L * 4) : 0; a.speed += clamp(go - a.speed, -8 * dt, 7 * dt); a.phase += .5 * a.speed / .3 * dt; const s = a.speed * dt / sp.L; u = Math.abs(u1 - u) <= s ? u1 : u + a.wire * s; a.up.u = u; a.pos.copy(this.onWire(sp, u)); a.floor = a.pos.y; }
    a.speed = 0; a.wire = 0; if (u < .003 || u > .997) { a.up = u < .5 ? sp.a : sp.b; a.pos.copy(this.place(a.up)); }
  }
  *mount(a, n) { // run over, grab on, shimmy up
    const { sim } = this, an = Math.atan2(a.pos.x - n.tx, a.pos.z - n.tz), q = sim.nav.at(...sim.nav.near(n.tx + S(an) * (n.r + .2), n.tz + C(an) * (n.r + .2))); yield* sim.walk(a, { x: q[0], z: q[1] }, { run: true }); if (a.skate) this.fun.ride(a, false); yield* sim.face(a, { x: n.tx, z: n.tz });
    const k = Math.atan2(a.pos.x - n.tx, a.pos.z - n.tz), g = V(n.tx + S(k) * n.r, .32, n.tz + C(k) * n.r); a.play('crouch', .07); yield* sim.wait(a, .1); a.up = n; const p0 = a.pos.clone(); let t = 0; a.play('climb', .1); while (t < .16) { t += yield; a.pos.lerpVectors(p0, g, Math.min(1, t / .16)); } a.yaw = k + PI; const top = n.kind === 'pole' ? n.y - .55 : 1.02 * n.s.s, sp = a === sim.me ? 3 : 1.6; let y = g.y, f = 0;
    while (y < top) { const dt = yield; f += dt * sp * 1.5; y += dt * sp * (.35 + 1.3 * Math.abs(S(f * PI))); a.phase = f / 2; a.pos.set(g.x, Math.min(top, y), g.z); a.floor = 0; if (n.kind === 'tree' && R() < dt * 5) this.fun.shake(n.s); } yield* this.leap(a, n);
  }
  *go(a, to) {
    const { sim } = this; if (a.up && a.pos.distanceTo(this.place(a.up)) > .35) yield* this.leap(a, a.up); let r = a.up && this.route(a.up, to);
    if (!r) { const foot = n => flat(a.pos, n), n = to.sp ? foot(to.sp.a) < foot(to.sp.b) ? to.sp.a : to.sp.b : to.kind === 'roof' ? this.nodes.filter(k => k.kind !== 'roof').map(k => [k, foot(k) + (this.route(k, to) || Array(99)).length * 4]).sort((p, q) => p[1] - q[1])[0][0] : to; if (a.up) yield* sim.down(a); yield* this.mount(a, n); r = this.route(n, to) || []; }
    for (const e of r) { if (e.sp) yield* this.wire(a, e.sp, e.u); else yield* this.leap(a, e.n); } yield* this.rest(a);
  }
  *rest(a) { if (a.up?.sp) { a.play('wire', .25); return; } a.play('cheer', .12); yield* this.sim.wait(a, .7); a.play(R() < .6 ? 'sit' : 'idle', .3); }
  // left alone up there
  idle(a) { const { sim } = this, me = a === sim.me, up = a.up; if (up.sp) { if (me) { a.wait = 5; return; } return sim.run(a, this.go(a, R() < .5 ? up.sp.a : up.sp.b), 'Walking the wire'); } a.high = (a.high || 0) + 1; if (!me && a.high > 3 && R() < .5) { a.high = 0; return sim.run(a, sim.walk(a, sim.rand({ x: a.pos.x, z: a.pos.z }, 4)), 'Climbing down'); } if (!me && R() < .6) return this.next(a); const s = this; sim.run(a, (function* () { a.play(['sit', 'idle', 'wave', 'paws'][R() * 4 | 0], .3); yield* sim.wait(a, 2 + R() * 4); })(), 'Enjoying the view'); }
  next(a) { const e = a.up.to[R() * a.up.to.length | 0]; if (e) this.sim.run(a, this.go(a, e.n), e.sp ? 'Walking the wire' : 'Tree hopping'); }
  up(a) { const n = this.nodes.filter(n => n.kind !== 'roof' && flat(n, a.pos) < 8 && !this.sim.racs.some(b => b !== a && b.up === n)); a.high = 0; return n.length ? this.go(a, n[R() * n.length | 0]) : null; }
  // steering with the stick: pick the perch that way
  toward(a, w) { let b = null; const up = a.up, L = up.sp ? [{ n: up.sp.a, sp: up.sp }, { n: up.sp.b, sp: up.sp }] : up.to; for (const e of L) { const d = C(wrap(Math.atan2(e.n.x - a.pos.x, e.n.z - a.pos.z) - w)), k = d - flat(e.n, a.pos) * .025 + (e.sp ? .08 : 0); if (d > .6 && (!b || k > b.k)) b = { k, e, d }; } return b?.e; }
  steer(a, w, m) {
    const { sim } = this; if (a.script) { if (!a.wire) return; const sp = a.up.sp, W = Math.atan2(sp.b.x - sp.a.x, sp.b.z - sp.a.z) + (a.wire < 0 ? PI : 0); if (m > .3 ? C(wrap(w - W)) > -.3 : !a.steered) return; if (m <= .3) { a.script = null; a.wire = 0; a.speed = 0; a.steered = 0; a.play('wire', .2); return; } } else if (m < .5) return; const e = this.toward(a, w); if (!e) return; const s = this; sim.run(a, (function* () { yield* s.go2(a, e); })(), e.sp ? 'Walking the wire' : 'Jumping', 1); a.steered = 1;
  }
  *go2(a, e) { if (e.sp) yield* this.wire(a, e.sp, e.sp.b === e.n ? 1 : 0); else yield* this.leap(a, e.n); a.play(a.up?.sp ? 'wire' : 'idle', .2); }
  tick(dt) { // springy wires
    for (const s of this.spans) { const a = this.sim.racs.find(r => r.up?.sp === s), goal = a ? .22 : 0; if (a) s.u = clamp(a.up.u, .06, .94); if (!a && Math.abs(s.d) < .002 && Math.abs(s.v) < .01) { if (!s.still) { s.still = 1; s.d = 0; this.bend(s); } continue; } s.still = 0; const n = Math.ceil(dt / .012), h = dt / n; for (let i = 0; i < n; i++) { s.v += ((goal - s.d) * 170 - s.v * (a ? 9 : 4)) * h; s.d += s.v * h; } this.bend(s); if (a && !a.script) { a.pos.copy(this.onWire(s, a.up.u)); a.floor = a.pos.y; } }
  }
  bend(s) { const g = s.m.geometry, p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) p.setY(i, s.y0[i] - this.dip(s, uv.getX(i))); p.needsUpdate = true; }
}
