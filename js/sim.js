// Life in the room: what raccoons need, what they decide, and what they do together.
import * as THREE from 'three';
import { Raccoon, strideOf } from './raccoon.js';
import { toWorld, place } from './items.js';
import { GROOVE } from './music.js';
import { clamp, shade } from './world.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI, R = Math.random, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), pick = a => a[R() * a.length | 0], dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const low = n => /^.[A-Z]/.test(n) ? n : n[0].toLowerCase() + n.slice(1);
/* -------- little drawn icons for thought bubbles -------- */
const ICON = {
  heart(g) { g.fillStyle = '#f0476a'; g.beginPath(); g.moveTo(0, 26); g.bezierCurveTo(-46, -4, -26, -36, 0, -14); g.bezierCurveTo(26, -36, 46, -4, 0, 26); g.fill(); },
  note(g) { g.strokeStyle = g.fillStyle = '#6a4c93'; g.lineWidth = 6; g.beginPath(); g.moveTo(-10, 18); g.lineTo(-10, -22); g.lineTo(20, -28); g.lineTo(20, 12); g.stroke(); for (const [x, y] of [[-18, 19], [12, 13]]) { g.beginPath(); g.ellipse(x, y, 10, 8, -.3, 0, 7); g.fill(); } },
  zzz(g) { g.fillStyle = '#3d5bd9'; g.font = '700 40px sans-serif'; g.textAlign = 'center'; g.fillText('Z', -10, 24); g.font = '700 26px sans-serif'; g.fillText('z', 17, -2); },
  bang(g) { g.fillStyle = '#e4572e'; g.beginPath(); g.moveTo(-8, -30); g.lineTo(8, -30); g.lineTo(4, 8); g.lineTo(-4, 8); g.fill(); g.beginPath(); g.arc(0, 21, 6.5, 0, 7); g.fill(); },
  star(g) { g.fillStyle = '#f2a81d'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 - PI / 2, r = i % 2 ? 13 : 30; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); },
  tag(g) { g.save(); g.rotate(-.5); g.fillStyle = '#19a7a0'; g.beginPath(); g.roundRect(-20, -17, 46, 34, 6); g.moveTo(-20, -17); g.lineTo(-36, 0); g.lineTo(-20, 17); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(-20, 0, 5, 0, 7); g.fill(); g.font = '700 28px sans-serif'; g.textAlign = 'center'; g.fillText('$', 7, 10); g.restore(); },
  cookie(g) { g.fillStyle = '#c98a45'; g.beginPath(); g.arc(0, 0, 27, 0, 7); g.fill(); g.fillStyle = '#4a2a1a'; for (const [x, y] of [[-10, -9], [9, -12], [2, 5], [-13, 9], [14, 10]]) { g.beginPath(); g.arc(x, y, 4.6, 0, 7); g.fill(); } },
  sofa(g) { g.fillStyle = '#e4572e'; g.beginPath(); g.roundRect(-26, -20, 52, 28, 9); g.fill(); g.fillStyle = '#f58a5e'; g.beginPath(); g.roundRect(-34, -6, 68, 26, 9); g.fill(); g.fillStyle = '#7a3a1e'; g.fillRect(-26, 20, 7, 8); g.fillRect(19, 20, 7, 8); },
  paw(g) { g.fillStyle = '#2b2430'; g.beginPath(); g.ellipse(0, 11, 17, 14, 0, 0, 7); g.fill(); for (const [x, y] of [[-20, -6], [-8, -19], [8, -19], [20, -6]]) { g.beginPath(); g.ellipse(x, y, 6.5, 8.5, x * .02, 0, 7); g.fill(); } },
};
const texs = {};
function iconTex(n, bubble) {
  return texs[n + bubble] ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); if (bubble) { g.fillStyle = '#fffaf1'; g.beginPath(); g.roundRect(12, 8, 104, 92, 36); g.fill(); g.beginPath(); g.moveTo(52, 96); g.lineTo(64, 120); g.lineTo(78, 96); g.fill(); } g.translate(64, bubble ? 54 : 64); if (!bubble) g.scale(1.6, 1.6); ICON[n](g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
}

export class Sim {
  constructor(scene, room, nav) { Object.assign(this, { scene, room, nav, items: [], racs: [], fx: [], t: 0, ui: () => { } }); this.confGeo = new THREE.PlaneGeometry(.035, .05); }
  // somewhere to go: anywhere indoors, somewhere close by outdoors
  rand(p, r = 5) { if (!this.room.town || !p) return this.nav.random(); for (let i = 0; i < 40; i++) { const a = R() * 6.283, d = .6 + R() * r, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; if (Math.abs(x) < this.room.o.w / 2 - .4 && Math.abs(z) < this.room.o.d / 2 - .4 && this.nav.free(x, z)) return { x, z }; } return { x: p.x, z: p.z }; }
  refresh() { this.nav.rebuild(this.room, this.items); }

  /* ---------------- raccoons ---------------- */
  addRaccoon(o, at) {
    const a = new Raccoon(o), p = at || this.nav.random(); a.pos.set(p.x, 0, p.z); a.yaw = R() * 6.28; a.needs = { energy: .6 + R() * .4, fun: .4 + R() * .4, snack: .5 + R() * .5, social: .4 + R() * .4 }; a.wait = .5 + R() * 2; a.doing = 'Hanging out'; a.remote = !!o.remote;
    this.scene.add(a.root); this.racs.push(a); return a;
  }
  removeRaccoon(a) { this.letGo(a); a.dispose(); a.em?.removeFromParent(); this.racs = this.racs.filter(x => x !== a); }
  letGo(a) { if (a.perch) { delete a.perch.item.users[a.perch.key]; } a.perchWas = a.perch; }
  run(a, gen, label, user) { a.kicking = 0; if (a === this.me) { a.root.scale.setScalar(1); if (a.pos.y < 0) a.pos.y = 0; } a.script = gen; a.scriptStarted = false; a.doing = label || a.doing; a.token = (a.token || 0) + 1; a.asked = !!user; if (user) a.manual = this.t; }
  say(a, icon, time = 2) { a.em?.removeFromParent(); const s = a.em = new THREE.Sprite(new THREE.SpriteMaterial({ map: iconTex(icon, 1), depthTest: false, transparent: true })); s.renderOrder = 50; s.userData = { t: 0, end: time }; s.raycast = () => { }; this.scene.add(s); }

  update(dt) {
    this.t += dt;
    for (const a of this.racs) {
      const N = a.needs, sl = a.pose === 'sleep', sit = a.pose === 'sit'; N.energy = clamp(N.energy + (sl ? .05 : sit ? .012 : -.0035) * dt, 0, 1); N.fun = clamp(N.fun - .006 * dt + (a.pose === 'dance' || a.playing ? .05 * dt : 0), 0, 1); N.snack = clamp(N.snack - .0045 * dt + (a.pose === 'eat' ? .16 * dt : 0), 0, 1); N.social = clamp(N.social - .005 * dt + (['hug', 'talk', 'listen', 'five'].includes(a.pose) ? .07 * dt : 0), 0, 1);
      if (a.control) this.drive(a, dt);
      else if (a.script) { if (!a.scriptStarted) { a.scriptStarted = true; a.script.next(); } else if (a.script.next(dt).done) { a.script = null; a.wait = a.manual > this.t - 60 ? 4 : .6 + R() * 2.4; a.doing = a.pose === 'sit' ? 'Sitting' : 'Hanging out'; if (!['sit', 'sleep', 'wire'].includes(a.pose)) a.play('idle'); } }
      else if (!a.remote && !this.paused) { a.wait -= dt; if (a.wait <= 0) this.decide(a); }
      if (!a.script && !a.control) { a.speed *= Math.exp(-dt * 10); a.lean *= Math.exp(-dt * 8); }
      if (!a.perch) this.apart(a, dt);
      this.gaze(a, dt); a.update(dt);
      const s = a.em; if (s) { s.userData.t += dt; const u = s.userData, k = clamp(u.t / .28, 0, 1), o = clamp((u.end - u.t) / .2, 0, 1), e = k < 1 ? 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2 : 1; s.scale.setScalar(Math.max(.001, .27 * e * o)); a.bones.head.getWorldPosition(s.position); s.position.y += .5 + Math.sin(this.t * 3) * .01; if (o <= 0) { s.removeFromParent(); s.material.dispose(); a.em = null; } }
      if (sl && !a.em && R() < dt * .5) this.say(a, 'zzz', 2.2); if (a.pose === 'dance' && R() < dt * .9) this.float(a, 'note');
    }
    this.balls(dt); this.effects(dt);
  }
  apart(a, dt) { if (a.up) return; for (const b of this.racs) { if (b === a || b.perch || b.up || a.close === b) continue; const d = dist(a.pos, b.pos); if (d < .36 && d > .001) { const k = (.36 - d) * dt * 5 / d, x = a.pos.x + (a.pos.x - b.pos.x) * k, z = a.pos.z + (a.pos.z - b.pos.z) * k; if (this.nav.free(x, z)) { a.pos.x = x; a.pos.z = z; } } } }
  gaze(a, dt) { // glance around: friends, new things, the player
    a.gz = (a.gz || 0) - dt; if (a.focus) { a.lookAt = a.focus; return; } if (a.gz > 0) return; a.gz = 1 + R() * 2.6; const r = R(), o = this.racs.filter(b => b !== a && dist(a.pos, b.pos) < 2.4);
    a.lookAt = r < .5 && o.length ? pick(o) : r < .68 && this.cam ? this.cam : r < .85 && this.items.length ? pick(this.items).g.position.clone().setY(.5) : null;
  }

  /* ---------------- moving ---------------- */
  gait(a) { return a.skate ? 'skate' : 'walk'; }
  pace(a, run) { const m = a === this.me, out = !!this.room.town; return a.skate ? 8 : out ? run ? (m ? 4.8 : 2.8) : m ? 2.6 : 1.3 : run ? (m ? 3 : 2) : m ? 1.7 : .9; } // you are always quicker than the neighbors
  step(a, dt, want, speed) { // turn toward a heading and move along it
    const d = wrap(want - a.yaw), top = 9 + a.speed * 2.2, rate = clamp(d * 13, -top, top); a.yaw += rate * dt; a.lean += (clamp(-rate * a.speed * .05, -.22, .22) - a.lean) * Math.min(1, dt * 9); const s = speed * clamp(1.25 - Math.abs(d) * .8, .12, 1); a.speed += clamp(s - a.speed, -(5 + a.speed * 5) * dt, (a === this.me ? 22 : speed > 1.7 ? 11 : 4) * dt);
    a.phase += .56 * a.speed / strideOf(a.speed) * dt; a.pos.x += Math.sin(a.yaw) * a.speed * dt; a.pos.z += Math.cos(a.yaw) * a.speed * dt;
    if (a.speed > 1 && Math.floor(a.phase * 2) !== a.stepN) { a.stepN = Math.floor(a.phase * 2); this.puff(a.pos, 1); }
  }
  *wait(a, s) { while (s > 0) s -= yield; }
  *walk(a, p, o = {}) {
    yield* this.down(a); const path = this.nav.path(a.pos, p) || [p]; if (a === this.me && this.onWalk) this.onWalk(a, path); const run = this.pace(a, o.run); if (o.run && a.speed < .6 && dist(a.pos, p) > 1.6 && !a.skate) { this.puff(a.pos, 6, .09); a.jolt(-2.4); } a.play(this.gait(a), .22); // wind up, then go
    for (let i = 0; i < path.length; i++) {
      const q = path[i], last = i === path.length - 1; let stuck = 0; for (;;) { const d = dist(a.pos, q); if (d < (last ? (o.stop || .05) : Math.min(.42, .13 + a.speed * .07))) break; const dt = yield; let left = d; for (let k = i; k < path.length - 1; k++) left += dist(path[k], path[k + 1]); this.step(a, dt, Math.atan2(q.x - a.pos.x, q.z - a.pos.z), Math.min(this.pace(a, o.run) , .4 + left * (run > 1.6 ? 6 : 3))); stuck += dt; if (stuck > 5) break; }
    }
    a.speed = 0; if (a === this.me && this.onArrive) this.onArrive(a); if (o.run) { a.jolt(-1.6); if (a.pos.y < .05 + (a.gd || 0) && !a.skate) this.puff(a.pos, 4, .08); } a.play('idle', .25); return true;
  }
  *face(a, p) { const w = Math.atan2(p.x - a.pos.x, p.z - a.pos.z); let t = 0; if (Math.abs(wrap(w - a.yaw)) > .5) a.play('walk', .15); while (Math.abs(wrap(w - a.yaw)) > .05 && t < 1.2) { const dt = yield; t += dt; const d = wrap(w - a.yaw); a.yaw += clamp(d * 8, -5.5, 5.5) * dt; a.speed = .22; a.phase += dt * 1.6; } a.speed = 0; a.play('idle', .2); }
  *hop(a, to, yaw, high = .22) { // crouch, fly, land
    a.play('crouch', .1); yield* this.wait(a, .15); const p0 = a.pos.clone(), y0 = a.yaw, dy = yaw === undefined ? 0 : wrap(yaw - y0), T = .36 + Math.abs(to.y - p0.y) * .2 + dist(p0, to) * .1; a.play('air', .09); let t = 0;
    while (t < T) { t += yield; const u = Math.min(1, t / T); a.pos.lerpVectors(p0, to, u); a.pos.y = p0.y + (to.y - p0.y) * u + 4 * u * (1 - u) * (high + Math.max(0, to.y - p0.y) * .3); a.yaw = y0 + dy * (u * u * (3 - 2 * u)); if (u > .6) a.floor = to.y; }
    a.pos.copy(to); a.floor = to.y; a.play('land', .07); a.jolt(3.4); if (to.y < .02) this.puff(a.pos, 5); yield* this.wait(a, .13);
  }
  *down(a) { const p = a.perch || a.perchWas; if (!p) { a.wire = 0; a.up = null; if (a.pos.y > .02 + (a.gd || 0)) { const [x, z] = this.nav.at(...this.nav.near(a.pos.x, a.pos.z)); yield* this.hop(a, V(x, this.deck?.(x, z) || 0, z), undefined, .06); a.play('idle', .2); } return; } if (p.item.users[p.key] === a) delete p.item.users[p.key]; a.perch = a.perchWas = null; if (a.pose === 'sleep') { a.play('sit', .5); yield* this.wait(a, .5); } const [i, j] = this.nav.near(a.pos.x + Math.sin(a.yaw) * .4, a.pos.z + Math.cos(a.yaw) * .4), [x, z] = this.nav.at(i, j); yield* this.hop(a, V(x, 0, z), Math.atan2(x - a.pos.x, z - a.pos.z), .1); a.play('idle', .2); }

  /* ---------------- things to do ---------------- */
  front(it, x = 0, off = .34) { const p = toWorld(it, x, 0, it.d / 2 + off), [i, j] = this.nav.near(p.x, p.z), q = this.nav.at(i, j); return { x: q[0], z: q[1] }; }
  *sit(a, it, time = 9) {
    const seats = it.a.seats || [], k = seats.findIndex((_, i) => !it.users['s' + i] && !it.users.bed); if (k < 0) return yield* this.look(a, it); it.users['s' + k] = a; const s = seats[k]; if (!(yield* this.walk(a, this.front(it, s[0])))) { delete it.users['s' + k]; return; }
    yield* this.face(a, toWorld(it, s[0], 0, 0)); a.perch = { item: it, key: 's' + k }; yield* this.hop(a, toWorld(it, s[0], s[1] * it.scale, s[2]), it.g.rotation.y); a.play('sit', .3); yield* this.wait(a, time);
  }
  *nap(a, it, time = 16) {
    const b = it?.a.bed, sofa = it && !it.a.bed2 && it.a.seats?.length > 1; let key = 'bed', q = b; if (b && it.a.bed2 && it.users.bed) { key = 'bed2'; q = it.a.bed2; }
    if (!b || it.users[key] || (sofa && Object.keys(it.users).length)) { yield* this.down(a); yield* this.wait(a, .1); a.play('stretch'); yield* this.wait(a, 1.6); a.play('sleep', .8); yield* this.wait(a, time); a.play('sit', .6); yield* this.wait(a, .7); return; }
    it.users[key] = a; const p = this.front(it, q[0]); if (!(yield* this.walk(a, p))) { delete it.users[key]; return; } a.play('stretch', .3); yield* this.wait(a, 1.7); a.perch = { item: it, key }; yield* this.hop(a, toWorld(it, q[0], q[1], q[2]), it.g.rotation.y + q[3]); a.play('sleep', .7); yield* this.wait(a, time);
  }
  *look(a, it, icon) { if (!(yield* this.walk(a, this.front(it, 0, .3)))) return; yield* this.face(a, it.g.position); a.focus = it.g.position.clone().setY(it.a.wall ? 1.5 : Math.min(it.h * .6, .9)); a.play(it.a.wall ? 'idle' : 'inspect'); yield* this.wait(a, 1.6 + R()); this.say(a, icon || (it.tag ? 'tag' : pick(['heart', 'star', 'heart']))); a.needs.fun = clamp(a.needs.fun + .1, 0, 1); yield* this.wait(a, 1.1); a.focus = null; it.seen = 1; if (R() < .4 || it.tag) { a.play('cheer', .15); yield* this.wait(a, 1.1); } }
  *snack(a, it) { if (!(yield* this.walk(a, this.front(it)))) return; yield* this.face(a, it.g.position); a.play('inspect', .25); if (it.a.lid) it.lidT = 1; yield* this.wait(a, 1.1); a.play('eat', .25); this.say(a, 'cookie', 1.6); yield* this.wait(a, 4.6); if (it.a.lid) it.lidT = 0; a.play('pet', .3); yield* this.wait(a, .9); }
  *pickRecord(a, it) { this.recT = this.t; if (!(yield* this.walk(a, this.front(it)))) return; yield* this.face(a, it.g.position); a.play('inspect', .25); yield* this.wait(a, 1.5); this.say(a, 'note', 1.6); this.onRecord(); this.jig(it.body); a.jolt(2); a.play('dance', .3); yield* this.wait(a, 7); }
  *dance(a, p, time = 9) { if (p) yield* this.walk(a, p); else yield* this.down(a); if (this.cam) yield* this.face(a, this.cam); a.play('dance', .3); yield* this.wait(a, time); }
  *fidget(a, n, time) { yield* this.down(a); a.play(n, .3); yield* this.wait(a, time); }
// Every kick works the same way: get behind the ball, face the target, swing, connect.
  stance(b, d, r) { const a0 = Math.atan2(-d.x, -d.z); for (let i = 0; i < 19; i++) { const k = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .35, x = b.x + Math.sin(k) * r, z = b.z + Math.cos(k) * r; if (this.nav.free(x, z)) return { x, z }; } const q = this.nav.at(...this.nav.near(b.x - d.x * r, b.z - d.z * r)); return { x: q[0], z: q[1] }; } // behind the ball, or the nearest open side when a wall or sofa is in the way
  *kick(a, it, aim, power = 3.4) {
    yield* this.down(a); a.kicking = 1; const b = it.g.position; let t = 0, d = null; const run = this.pace(a, true);
    while (t < 6) { const v = it.v || V(0, 0, 0), lead = Math.min(.35, dist(a.pos, b) / run), px = b.x + v.x * lead, pz = b.z + v.z * lead, to = aim(); d = V(to.x - px, 0, to.z - pz); if (d.lengthSq() < .01) d.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)); d.normalize(); const back = .34 + it.w / 2, st = this.stance({ x: px, z: pz }, d, back), sx = st.x, sz = st.z, g = Math.hypot(sx - a.pos.x, sz - a.pos.z); if (g < .16 || (g < .5 && !this.nav.free(sx, sz) && dist(a.pos, b) < .75)) break;
      if (!this.nav.clear(a.pos, { x: sx, z: sz }) && g > .6) { const w = this.walk(a, { x: sx, z: sz }, { run: true }); let r = w.next(), u = 0; while (!r.done && u < .5) { const dt = yield; u += dt; t += dt; r = w.next(dt); } if (u) continue; }
      if (a.pose !== this.gait(a)) a.play(this.gait(a), .12); const dt = yield; t += dt; let h = Math.atan2(sx - a.pos.x, sz - a.pos.z); if (dist(a.pos, b) < it.w / 2 + .4 && Math.cos(h - Math.atan2(b.x - a.pos.x, b.z - a.pos.z)) > .3) h += .9; this.step(a, dt, h, Math.min(run, .7 + g * 5)); const ex = this.room.o.w / 2 - .22, ez = this.room.o.d / 2 - .22; a.pos.x = clamp(a.pos.x, -ex, ex); a.pos.z = clamp(a.pos.z, -ez, ez); }
    a.speed = 0; if (dist(a.pos, b) > 1.1) { a.kicking = 0; a.play('idle'); return false; } { const to = aim(); d = V(to.x - b.x, 0, to.z - b.z); if (d.lengthSq() < .01) d.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)); d.normalize(); } if (it.v) it.v.multiplyScalar(.1); a.play('kick', .07); const p0 = a.pos.clone(), y0 = a.yaw, st = this.stance(b, d, .3 + it.w / 2), dy = wrap(Math.atan2(b.x - st.x, b.z - st.z) - y0); t = 0; while (t < .17) { t += yield; const u = Math.min(1, t / .17); a.yaw = y0 + dy * u; a.pos.x = p0.x + (st.x - p0.x) * u; a.pos.z = p0.z + (st.z - p0.z) * u; }
    it.v = V(d.x * power, power * .34, d.z * power); it.kt = this.t; this.sfx?.('boing', 1.25); this.puff(b, 5); yield* this.wait(a, .3); a.kicking = 0; a.play('idle', .2); return true;
  }
  // kick it to a friend, who kicks it back
  *rally(a, b, it, n = 5) { let me = a, you = b; a.playing = b ? 1 : 0; for (let i = 0; i < n; i++) { if (!(yield* this.kick(a, it, () => b ? b.pos : this.rand(it.g.position, 4), b ? clamp(1.6 + dist(it.g.position, b.pos) * 1.1, 2.2, 6) : 3.4))) break; if (!b) { yield* this.wait(a, .5); continue; } if (b.control || b.remote || b.perch) break; yield* this.wait(a, .1); const s = { d: 0 }, sim = this; this.run(b, (function* () { yield* sim.wait(b, .25); yield* sim.kick(b, it, () => a.pos, clamp(1.6 + dist(b.pos, a.pos) * 1.1, 2.2, 6)); s.d = 1; b.focus = null; })(), 'Playing ball with ' + a.name, 1); a.focus = b; let t = 0; while (!s.d && t < 7) t += yield; a.focus = null; yield* this.wait(a, .25); } a.playing = 0; a.needs.fun = clamp(a.needs.fun + .4, 0, 1); a.play('cheer', .15); yield* this.wait(a, 1); if (b) { b.needs.fun = clamp(b.needs.fun + .4, 0, 1); this.onSocial?.(a, b, 'ball'); } }
  *ball(a, it) { const pal = this.racs.filter(b => b !== a && !b.perch && !b.up && !b.script && !b.control && !b.remote && dist(b.pos, a.pos) < 6); yield* this.rally(a, pal.length && R() < .75 ? pick(pal) : null, it, 3); }

  /* ---------------- together ---------------- */
  pair(a, b, kind, user) {
    const m = V((a.pos.x + b.pos.x) / 2, 0, (a.pos.z + b.pos.z) / 2), gap = { hug: .5, five: .56, chat: .72 }[kind] || .7; let best = null;
    for (let i = 0; i < 40 && !best; i++) { const c = i < 8 ? m : this.rand(m, 2.5), an = i * .8 + R(), p = { x: c.x + Math.sin(an) * gap / 2, z: c.z + Math.cos(an) * gap / 2 }, q = { x: c.x - Math.sin(an) * gap / 2, z: c.z - Math.cos(an) * gap / 2 }; if (this.nav.free(p.x, p.z) && this.nav.free(q.x, q.z)) best = dist(a.pos, p) + dist(b.pos, q) < dist(a.pos, q) + dist(b.pos, p) ? [p, q] : [q, p]; } if (!best) return;
    const s = { n: 0 }, L = { hug: 'Hugging ', five: 'High five with ', chat: 'Chatting with ', tag: 'Playing tag with ' }[kind]; b.mirror = true; a.mirror = false; this.run(a, this.scene2(a, b, s, 0, kind, best[0], gap), L + b.name, user); this.run(b, this.scene2(b, a, s, 1, kind, best[1], gap), L + a.name, user); s.tk = [a.token, b.token]; s.who = [a, b];
  }
  *scene2(a, b, s, i, kind, p, gap) {
    const alive = () => s.who[1 - i].token === s.tk[1 - i] && s.who[1 - i].script; if (kind === 'tag') return yield* this.tag(a, b, i, alive);
    yield* this.walk(a, p, { run: kind !== 'chat' }); a.focus = b; yield* this.face(a, b.pos); s.n++; let t = 0; while (s.n < 2) { t += yield; if (t > 9 || !alive()) { a.focus = null; return; } } yield* this.face(a, b.pos); a.close = b;
    if (kind === 'hug') { const o = a.pos.clone(), c = V((a.pos.x + b.pos.x) / 2, 0, (a.pos.z + b.pos.z) / 2), e = c.clone().addScaledVector(o.clone().sub(c).normalize(), .128); a.play('hug', .4); t = 0; while (t < 3.6) { t += yield; const u = clamp(t / .45, 0, 1); a.pos.lerpVectors(o, e, u * u * (3 - 2 * u)); if (i && t > .5 && R() < .06) this.float(a, 'heart'); if (!alive()) break; } a.play('idle', .4); t = 0; while (t < .4) { t += yield; a.pos.lerpVectors(e, o, Math.min(1, t / .4)); } this.say(a, 'heart', 1.4); }
    if (kind === 'five') { a.play('five', .15); yield* this.wait(a, .5); if (!i) this.burst(a.pos.clone().lerp(b.pos, .5).setY(.62), 'star', 6); a.jolt(1.6); yield* this.wait(a, .55); a.play('cheer', .15); yield* this.wait(a, 1.15); }
    if (kind === 'chat') { const T = 2 + (R() * 2 | 0); for (let k = 0; k < 6; k++) { const me = k % 2 === i; a.play(me ? 'talk' : 'listen', .3); if (me) this.say(a, pick(this.items.some(x => x.tag) ? ['tag', 'heart', 'sofa'] : ['heart', 'sofa', 'cookie', 'star', 'note', 'paw']), 1.7); yield* this.wait(a, 2); if (!alive()) break; } }
    a.close = null; a.focus = null; if (!i) this.onSocial?.(a, b, kind); yield* this.wait(a, .3);
  }
  *tag(a, b, i, alive) {
    let t = 0; a.playing = 1; if (i) { this.say(a, 'bang', 1); while (t < 9 && alive()) { let g = null, gd = -1; for (let k = 0; k < 7; k++) { const q = this.rand(a.pos, 5), d = dist(q, b.pos) - dist(q, a.pos) * .4; if (d > gd) { gd = d; g = q; } } const w = this.walk(a, g, { run: true, stop: .2 }); let r = w.next(); if (r.done) t += yield; while (!r.done && !a.caught) { const dt = yield; t += dt; r = w.next(dt); } if (a.caught) break; } a.caught = 0; a.play('cheer', .15); yield* this.wait(a, 1.4); }
    else { yield* this.wait(a, .8); while (t < 9 && alive()) { const w = this.walk(a, b.pos, { run: true, stop: .3 }); let r = w.next(), u = 0; while (u < .5) { const dt = yield; t += dt; u += dt; if (!r.done) r = w.next(dt * 1.06); if (dist(a.pos, b.pos) < .46) { b.caught = 1; this.burst(b.pos.clone().setY(.8), 'star', 6); a.speed = 0; a.play('five', .12); yield* this.wait(a, .7); t = 99; break; } } } a.play('cheer', .15); yield* this.wait(a, 1.2); }
    a.playing = 0; a.speed = 0; a.needs.fun = clamp(a.needs.fun + .4, 0, 1);
  }
  party(time = 11, user) { const c = this.racs.length, sp = this.items.find(i => i.a.dance), m = sp ? toWorld(sp, 0, 0, 1.25) : V(0, 0, 0); this.racs.forEach((a, i) => { const an = i / c * PI * 2 + .5, r = c > 1 ? .28 + c * .085 : 0, [x, z] = this.nav.at(...this.nav.near(m.x + Math.sin(an) * r, m.z + Math.cos(an) * r)); this.run(a, this.dance(a, { x, z }, time + R()), 'Dancing', user); }); }

  /* ---------------- deciding ---------------- */
  decide(a) { if (a.up) return void (this.high ? this.high.idle(a) : (a.up = null));
    const N = a.needs, out = !!this.room.town, I = this.items.filter(i => !i.hidden && (!out || dist(a.pos, i.g.position) < 9)), by = f => I.filter(f), O = [], add = (w, l, g) => w > 0 && O.push([w, l, g]), night = this.room.night, pals = this.racs.filter(b => b !== a && !b.script && !b.control && !b.remote && !b.up && b.pose !== 'sleep' && (!out || dist(a.pos, b.pos) < 7));
    const beds = by(i => i.a.bed && !i.users.bed), seats = by(i => i.a.seats?.some((_, k) => !i.users['s' + k]) && !i.users.bed), looks = by(i => !i.seen || i.tag || i.a.look), fresh = by(i => !i.seen);
    if (!out && (N.energy < .5 || night > .5)) add((1 - N.energy) ** 2 * 5 + night * .9, 'Napping', () => this.nap(a, pick(beds)));
    if (seats.length) add(1.3, 'Sitting', () => this.sit(a, pick(seats), 7 + R() * 9)); if (looks.length) { const it = fresh.length ? pick(fresh) : pick(looks); add(fresh.length ? 4 : 1.1, 'Checking out the ' + low(it.name), () => this.look(a, it)); }
    const bin = by(i => i.a.snack)[0]; if (bin) add((1 - N.snack) ** 2 * 5, 'Raiding the snack bin', () => this.snack(a, bin)); const sp = by(i => i.a.dance)[0]; if (sp && (GROOVE.on || !sp.a.player)) add((1 - N.fun) * 1.6 + (GROOVE.on ? 2.6 : 0), 'Dancing', () => this.dance(a, this.front(sp, (R() - .5) * 1.2, .7))); const ball = by(i => i.a.play && i.a.ball)[0]; if (ball) add((1 - N.fun) * 2.2, 'Playing ball', () => this.ball(a, ball));
    if (sp?.a.player && GROOVE.on && this.onRecord && this.t - (this.recT || 0) > 75) add(.5, 'Picking a record', () => this.pickRecord(a, sp)); add(out ? 1.8 : .8, out ? 'Out for a stroll' : 'Wandering', () => this.walk(a, this.rand(a.pos, 7))); if (out && this.high && a !== this.me) add(.7, 'Climbing up', () => this.high.up(a)); add(.7, 'Rubbing paws', () => this.fidget(a, 'paws', 3)); add(.35, 'Scratching an itch', () => this.fidget(a, 'scratch', 1.8)); add(.35, 'Stretching', () => this.fidget(a, 'stretch', 2));
    if (pals.length) { const b = pick(pals), k = pick(['chat', 'chat', 'hug', 'five', 'tag']); add((1 - N.social) * 3.4 + .5, '', () => (this.pair(a, b, k), null)); }
    let s = O.reduce((q, o) => q + o[0], 0) * R(); for (const [w, l, g] of O) if ((s -= w) <= 0) { const x = g(); if (x) this.run(a, x, l); else a.wait = 1; return; }
  }

  /* ---------------- playing as a raccoon ---------------- */
  drive(a, dt) { if (a.up && this.high) { if (a.script) { if (!a.scriptStarted) { a.scriptStarted = true; a.script.next(); } else if (a.script.next(dt).done) { a.script = null; a.doing = 'With you'; } } if (a.up) this.high.steer(a, Math.atan2(this.joy.x, this.joy.y) + this.joy.yaw, Math.min(1, Math.hypot(this.joy.x, this.joy.y))); return; }
    if (a.script) { if (!a.scriptStarted) { a.scriptStarted = true; a.script.next(); } else if (a.script.next(dt).done) { a.script = null; a.doing = 'With you'; } const m = Math.hypot(this.joy.x, this.joy.y); if (m > .3 && !['air', 'crouch', 'land'].includes(a.pose)) { this.run(a, this.down(a), 'With you'); a.focus = a.close = null; } return; }
    const m = Math.min(1, Math.hypot(this.joy.x, this.joy.y)); if (m < .08) { a.speed *= Math.exp(-dt * 12); a.lean *= Math.exp(-dt * 8); if (a.pose === 'walk' || (a.pose === 'skate' && a.speed < .25)) { if (a.speed > .6) a.jolt(-1); a.play('idle', .25); } return; }
    if (a.pose !== this.gait(a)) a.play(this.gait(a), .16); const h = Math.atan2(this.joy.x, this.joy.y) + this.joy.yaw, x = a.pos.x, z = a.pos.z; this.step(a, dt, h, this.room.town ? this.pace(a, m > .85) * (m > .85 ? 1 : Math.max(.3, m)) : this.pace(a, m > .85) * (m > .85 ? 1 : Math.max(.4, m)));
    if (!this.nav.free(a.pos.x, a.pos.z)) { if (this.nav.free(a.pos.x, z)) a.pos.z = z; else if (this.nav.free(x, a.pos.z)) a.pos.x = x; else if (this.nav.free(x, z)) { a.pos.x = x; a.pos.z = z; } }
  }
  context(a) { // what can this raccoon do right here?
    if (a.up) return { label: 'Climb down', go: () => this.run(a, this.down(a), 'With you', 1) };
    if (a.perch) return { label: 'Hop down', go: () => this.run(a, this.down(a), 'With you', 1) }; let b = null, bd = .95;
    for (const o of this.racs) if (o !== a && !o.perch && !o.up && !o.remote) { const d = dist(o.pos, a.pos) - .1; if (d < bd) { bd = d; b = { label: 'Hug ' + o.name, go: () => this.pair(a, o, 'hug', 1) }; } }
    for (const it of this.items) { if (it.a.flat || it.a.ball) continue; const p = toWorld(it, 0, 0, 0), d = Math.max(0, dist(p, a.pos) - Math.max(it.w, it.d) / 2); if (d < bd) { const n = low(it.name), [l, g] = it.a.bed2 || it.kind === 'bed' ? ['Nap', () => this.nap(a, it, 60)] : it.a.seats ? ['Sit', () => this.sit(a, it, 90)] : it.a.snack ? ['Snack', () => this.snack(a, it)] : it.a.dance ? ['Dance', () => this.dance(a, null, 14)] : ['Look', () => this.look(a, it)]; bd = d; b = { label: l, go: () => this.run(a, g(), l + ': ' + n, 1) }; } } return b;
  }
  use(a, it) { const g = it.kind === 'bed' ? this.nap(a, it, 30) : it.a.seats ? this.sit(a, it, 30) : it.a.snack ? this.snack(a, it) : it.a.dance ? this.dance(a, this.front(it, 0, .7), 12) : it.a.ball ? this.ball(a, it) : this.look(a, it); this.run(a, g, 'Using the ' + low(it.name), 1); }

  /* ---------------- deliveries ---------------- */
  deliver(at, w, open) { // a box drops in, everyone runs over, it pops
    const s = clamp(w, .4, 1), g = new THREE.Group(), card = new THREE.MeshStandardMaterial({ color: '#c99860', roughness: .9 }), tape = new THREE.MeshStandardMaterial({ color: '#19a7a0', roughness: .5 }); const b = new THREE.Mesh(new RoundedBoxGeometry(s, s * .75, s * .85, 3, .015), card); b.position.y = s * .375; b.castShadow = b.receiveShadow = true; g.add(b); const t = new THREE.Mesh(new RoundedBoxGeometry(s * .16, s * .76, s * .86, 2, .01), tape); t.position.y = s * .378; g.add(t);
    const pw = new THREE.Mesh(new THREE.PlaneGeometry(s * .34, s * .34), new THREE.MeshBasicMaterial({ map: iconTex('paw', ''), transparent: true })); pw.position.set(s * .26, s * .36, s * .43); g.add(pw); g.position.set(at.x, 3.4, at.z); g.rotation.y = R() - .5; this.scene.add(g); const others = this.racs.filter(a => !a.control && !a.remote && !a.up && a.pose !== 'sleep' && !(a === this.me && a.script && a.manual > this.t - 60));
    others.forEach((a, i) => { this.say(a, 'bang', 1.1); a.focus = V(at.x, .4, at.z); const an = i / others.length * PI * 2 + .6, r = s * .6 + .42, q = this.nav.at(...this.nav.near(at.x + Math.sin(an) * r, at.z + Math.cos(an) * r)); const me = this; this.run(a, function* () { yield* me.wait(a, .15 + i * .12); yield* me.walk(a, { x: q[0], z: q[1] }, { run: true }); yield* me.face(a, at); a.play('inspect', .3); while (g.parent) yield; a.play('cheer', .12); yield* me.wait(a, 1.7 + i * .15); a.focus = null; }(), 'Something came!'); });
    const f = { v: 0, t: 0, sq: 0, sv: 0, hit: 0 }; this.fx.push({ up: dt => { f.t += dt; f.v -= 11 * dt; g.position.y += f.v * dt; if (g.position.y < 0) { g.position.y = 0; if (f.v < -1.2) { f.sv -= -f.v * 1.3; if (!f.hit) this.puff(g.position, 14, s * .6); f.hit = 1; f.v *= -.24; } else f.v = 0; } f.sv += (-f.sq * 260 - f.sv * 11) * dt; f.sq += f.sv * dt; const wig = f.t > 2 ? Math.sin(f.t * 34) * .05 * Math.min(1, f.t - 2) : 0; g.scale.set(1 - f.sq * .5, 1 + f.sq, 1 - f.sq * .5); g.rotation.z = wig; if (f.t > 3) { g.removeFromParent(); this.burst(V(at.x, s * .5, at.z), 'confetti', 46); this.puff(at, 12, s * .5); open(); return false; } return true; } });
  }
  takeAway(it, done) { // packed up: squash, spin, gone
    const g = it.g; let t = 0; it.hidden = true; for (const a of Object.values(it.users)) this.run(a, this.down(a), 'Hopping off'); this.jig(it.body); this.fx.push({ up: dt => { t += dt; if (t < .5) return true; const u = clamp((t - .5) / .5, 0, 1), k = 1 - u * u * (2.7 * u - 1.7); g.scale.setScalar(Math.max(.001, k)); g.rotation.y += dt * 9 * u; g.position.y = it.y + u * u * .7 + (it.a.wall ? 1.25 : 0); if (u >= 1) { this.burst(g.position.clone(), 'star', 9); g.removeFromParent(); done?.(); return false; } return true; } });
  }
  pop(o) { let v = 0, x = -.96; o.scale.setScalar(.04); this.fx.push({ up: dt => { v += (-x * 210 - v * 13) * dt; x += v * dt; o.scale.set(1 + x * .8, Math.max(.03, 1 + x), 1 + x * .8); if (Math.abs(x) < .003 && Math.abs(v) < .02) { o.scale.setScalar(1); return false; } return true; } }); }
  jig(o) { let v = 1.8, x = 0; this.fx.push({ up: dt => { v += (-x * 300 - v * 14) * dt; x += v * dt; o.scale.set(1 - x * .5, 1 + x, 1 - x * .5); if (Math.abs(x) < .002 && Math.abs(v) < .02) { o.scale.setScalar(1); return false; } return true; } }); }

  /* ---------------- balls, puffs, hearts ---------------- */
  balls(dt) {
    for (const it of this.items) { if (it.a.lid) { it.lk = (it.lk || 0) + ((it.lidT || 0) - (it.lk || 0)) * Math.min(1, dt * 12); it.a.lid.position.y = it.h * .87 + it.lk * .2; it.a.lid.rotation.z = .16 + it.lk * .9; it.a.lid.position.x = it.lk * .16; } if (it.a.dance) { const b = GROOVE.on ? Math.abs(Math.sin(GROOVE.beats() * PI)) : 0; it.g.traverse(m => { if (m.userData.beat) m.scale.y = .3 + b * .3; if (m.userData.spin && GROOVE.on) m.rotation.y -= dt * 8; if (m.userData.pulse) m.scale.set(1 + b * .07, 1 + (1 - b) * .05, 1 + b * .07); }); if (it.a.player && GROOVE.on && !it.hidden && R() < dt * 1.5) this.float({ pos: toWorld(it, R() * .2, it.h - .95, .15) }, 'note'); }
      if (it.a.ball && !it.hidden) this.roll(it, dt);
    }
  }
  roll(it, dt) {
    const p = it.g.position, r = it.w / 2, { w, d } = this.room.o, v = it.v || V(0, 0, 0), n = Math.max(1, Math.ceil((v.length() * dt) / .06)), h = dt / n; let hit = 0;
    for (let q = 0; q < n; q++) {
      // paws: a running raccoon nudges the ball ahead of it, always the way it is going
      for (const a of this.racs) { if (a.kicking || a.perch || p.y > .45 || a.pos.y > .25) continue; const dx = p.x - a.pos.x, dz = p.z - a.pos.z, g = Math.hypot(dx, dz), R0 = r + .17; if (g >= R0) continue; const ux = g > .01 ? dx / g : Math.sin(a.yaw), uz = g > .01 ? dz / g : Math.cos(a.yaw); p.x = a.pos.x + ux * R0; p.z = a.pos.z + uz * R0; const sp = a.speed, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), mx = fx * .75 + ux * .25, mz = fz * .75 + uz * .25, out = sp > .3 ? sp * 1.22 + .35 : .35, now = v.x * mx + v.z * mz; if (now < out) { v.x = (sp > .3 ? mx : ux) * out; v.z = (sp > .3 ? mz : uz) * out; if (sp > 2 && v.y < .1) v.y = .7; } }
      v.y -= 9 * h; p.addScaledVector(v, h); if (p.y < 0) { p.y = 0; if (v.y < -1.2) { v.y *= -.52; hit = 1; } else v.y = 0; } const k = Math.exp(-h * (p.y < .01 ? 1.05 : .08)); v.x *= k; v.z *= k;
      const push = (nx, nz, dep) => { p.x += nx * dep; p.z += nz * dep; const c = v.x * nx + v.z * nz; if (c < 0) { v.x -= 1.72 * c * nx; v.z -= 1.72 * c * nz; if (c < -.8) hit = 1; } };
      if (p.x > w / 2 - r) push(-1, 0, p.x - w / 2 + r); if (p.x < r - w / 2) push(1, 0, r - w / 2 - p.x); if (p.z > d / 2 - r) push(0, -1, p.z - d / 2 + r); if (p.z < r - d / 2) push(0, 1, r - d / 2 - p.z);
      const box = (x, z, W, D, ry, top) => { if (p.y > top) return; const s = Math.sin(ry), c = Math.cos(ry), dx = p.x - x, dz = p.z - z, lx = dx * c - dz * s, lz = dx * s + dz * c, ax = Math.abs(lx) - W / 2, az = Math.abs(lz) - D / 2; if (ax > r || az > r) return; let nx, nz, dep; if (ax > 0 && az > 0) { const g = Math.hypot(ax, az); if (g >= r) return; nx = Math.sign(lx) * ax / g; nz = Math.sign(lz) * az / g; dep = r - g; } else if (ax > az) { nx = Math.sign(lx); nz = 0; dep = r - ax; } else { nx = 0; nz = Math.sign(lz); dep = r - az; } push(nx * c + nz * s, -nx * s + nz * c, dep); };
      for (const o of this.items) if (o !== it && !o.hidden && !o.a.flat && !o.a.wall && !o.a.ball && !o.on) box(o.g.position.x, o.g.position.z, o.w * .94, o.d * .94, o.g.rotation.y, o.h);
      if (this.room.town) for (const o of this.room.town.solid) { if (o.ell) continue; if (o.r) { const dx = p.x - o.x, dz = p.z - o.z, g = Math.hypot(dx, dz) || .01; if (g < o.r + r) push(dx / g, dz / g, o.r + r - g); } else box(o.x, o.z, o.w, o.d, 0, 3); }
    }
    if (this.room.town) { const e = this.room.town.solid.find(o => o.ell); if (e && Math.hypot((p.x - e.x) / (e.ell[0] - .2), (p.z - e.z) / (e.ell[1] - .2)) < 1 && p.y < .02) { this.splash(p); v.set((p.x - e.x) * .5, 3.6, 3.4); } }
    if (hit && this.t - (it.ht || 0) > .12) { it.ht = this.t; this.sfx?.('pop', .7); } const s = Math.hypot(v.x, v.z); if (s > .01) it.a.ball.rotateOnWorldAxis(V(v.z, 0, -v.x).normalize().applyAxisAngle(V(0, 1, 0), -it.g.rotation.y), s * dt / r); it.x = p.x; it.z = p.z; it.v = s < .03 && p.y < .01 && Math.abs(v.y) < .05 ? null : v;
  }
  splash(p) { this.sfx?.('pop', .6); for (let i = 0; i < 12; i++) { const m = this.sprite(this.dot, V(p.x, .08, p.z), .1, { color: '#9fe0f2' }), v = V((R() - .5) * 2, 1.5 + R() * 1.8, (R() - .5) * 2); let q = 0; this.fx.push({ up: d => { q += d; v.y -= 7 * d; m.position.addScaledVector(v, d); m.scale.setScalar(.1 + q * .2); m.material.opacity = clamp(1.3 - q * 1.6, 0, 1); if (q > .8) { m.removeFromParent(); m.material.dispose(); return false; } return true; } }); } }
  sprite(map, p, s, o = {}) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, ...o })); m.position.copy(p); m.scale.setScalar(s); m.raycast = () => { }; this.scene.add(m); return m; }
  smoke(p) { this.puff(p, 0); const m = this.sprite(this.dot, p, .3); let t = 0; const w = R() * 6; this.fx.push({ up: dt => { t += dt; m.position.y += dt * .7; m.position.x += (.18 + Math.sin(t * 2 + w) * .2) * dt; m.scale.setScalar(.3 + t * .34); m.material.opacity = clamp((2.6 - t) * .45, 0, .8); if (t > 2.6) { m.removeFromParent(); m.material.dispose(); return false; } return true; } }); }
  floatAt(p, n, s = .11) { this.float({ pos: V(p.x, p.y - .75, p.z) }, n, s / .11); }
  float(a, n, big = 1) { const p = a.pos.clone(); p.y += .75; p.x += (R() - .5) * .4; const m = this.sprite(iconTex(n, ''), p, .1); let t = 0; const w = R() * 6; this.fx.push({ up: dt => { t += dt; m.position.y += dt * .38 * big ** .6; m.position.x += Math.sin(t * 4 + w) * dt * .13; m.material.opacity = clamp((1.7 - t) * 2, 0, 1); m.scale.setScalar(.11 * big * Math.min(1, t * 6)); if (t > 1.7) { m.removeFromParent(); m.material.dispose(); return false; } return true; } }); }
  puff(p, n, r = .06) { this.dot ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, 'rgba(255,248,235,.8)'); q.addColorStop(1, 'rgba(255,248,235,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })(); for (let i = 0; i < n; i++) { const an = R() * 6.28, m = this.sprite(this.dot, V(p.x + Math.sin(an) * r, .03, p.z + Math.cos(an) * r), .05); let t = 0; const s = .2 + R() * .5; this.fx.push({ up: dt => { t += dt; m.position.x += Math.sin(an) * s * dt * (1 - t); m.position.z += Math.cos(an) * s * dt * (1 - t); m.position.y += dt * .12; m.scale.setScalar(.05 + t * .22); m.material.opacity = Math.max(0, .7 - t * 1.2); if (t > .6) { m.removeFromParent(); m.material.dispose(); return false; } return true; } }); } }
  burst(p, kind, n, cols = ['#e4572e', '#f2b632', '#19a7a0', '#3d5bd9', '#ff8fa3', '#fff6e6']) { for (let i = 0; i < n; i++) { const conf = kind === 'confetti', m = conf ? new THREE.Mesh(this.confGeo, new THREE.MeshBasicMaterial({ color: pick(cols), side: 2, transparent: true })) : this.sprite(iconTex(kind, ''), p, .07); if (conf) { m.position.copy(p); m.raycast = () => { }; this.scene.add(m); } const v = V((R() - .5) * 2.6, conf ? 1.8 + R() * 2.4 : .5 + R(), (R() - .5) * 2.6).multiplyScalar(conf ? 1 : .5), w = V(R() * 9, R() * 9, R() * 9); let t = 0; const L = conf ? 2.2 : .8; this.fx.push({ up: dt => { t += dt; v.y -= (conf ? 3.4 : 2) * dt; if (conf) { v.multiplyScalar(Math.exp(-dt * 1.4)); m.rotation.x += w.x * dt; m.rotation.y += w.y * dt; } m.position.addScaledVector(v, dt); if (m.position.y < .012) { m.position.y = .012; v.set(0, 0, 0); w.set(0, 0, 0); if (conf) m.rotation.set(-PI / 2, 0, m.rotation.z); } m.material.opacity = clamp((L - t) * 2, 0, 1); if (t > L) { m.removeFromParent(); m.material.dispose(); return false; } return true; } }); } }
  effects(dt) { const cur = this.fx; this.fx = []; const keep = cur.filter(f => f.up(dt)); this.fx = keep.concat(this.fx); }
}
