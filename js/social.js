/* Real people: who is here, what they say, and what they do to each other.
   `net` is anything with presence(patch) and onPeers(fn). Everything that arrives is somebody else's input:
   it is checked here, and only ever set as plain text. */
import * as THREE from 'three';
const V = new THREE.Vector3(), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), num = v => typeof v === 'number' && Number.isFinite(v);
// Words that become stars. Encoded so nobody has to read them here.
const BAD = atob('ZnVja3xzaGl0fGN1bnR8Yml0Y2h8bmlnZ2VyfG5pZ2dhfGZhZ2dvdHxyZXRhcmR8d2hvcmV8c2x1dHxyYXBlfHBvcm58ZGlja3xwdXNzeXxjb2NrfHRyYW5ueXxraWtlfGNoaW5rfHNwaWN8bmF6aXxreXN8cGVuaXN8dmFnaW5hfGFzc2hvbGU=').split('|');
const swap = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i' }, plain = s => s.toLowerCase().replace(/[013457@$!]/g, c => swap[c]).replace(/(.)\1{2,}/g, '$1$1');
const tight = ['kys', 'rape', 'spic', 'cock', 'dick', 'chink', 'kike', 'nazi', 'retard', 'slut'];
export function tidy(s, n = 120) {
  if (typeof s !== 'string') return ''; let t = s.normalize('NFKC').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, ' ').replace(/[\u0300-\u036f]{3,}/g, '').replace(/\s+/g, ' ').trim().slice(0, n);
  t = t.replace(/\S+@\S+\.\S+|(https?:\/\/|www\.)\S+|\b[\w-]+\.(com|net|org|io|co|gg|xyz|me|app|ru|ly|link|site|info)\b\S*/gi, '(link)').replace(/\+?\d(?:[\s().-]*\d){6,}/g, '(number)');
  return t.split(' ').map(w => { const p = plain(w).replace(/[^a-z]/g, ''), once = p.replace(/(.)\1+/g, '$1'); return BAD.some(b => tight.includes(b) ? new RegExp('^' + b + '(s|es|ed|er|ist|ing)?$').test(p) : p.includes(b) || once.includes(b)) ? '*'.repeat(clamp(w.length, 3, 8)) : w; }).join(' ');
}
const KINDS = { wave: ['Wave', 'waved at you'], hug: ['Hug', 'hugged you'], five: ['High five', 'gave you a high five'], dance: ['Dance together', 'wants to dance with you'], tag: ['Play tag', 'started a game of tag with you'] };
export const NEAR = Object.keys(KINDS);
const ACTS = ['idle', 'dance', 'wave', 'cheer', 'sleep', 'paws', 'pet', 'wire', 'flip'], MOST = 8;

export class Social {
  constructor(o) { Object.assign(this, o); this.guests = new Map(); this.people = new Map(); this.log = []; this.mute = new Set(); this.says = []; this.do = null; this.n = Date.now() % 1e9; this.lastSay = -9; this.unread = 0; this.tags = new Map(); this.on = false; this.layer = this.h('div', { id: 'talk', 'aria-hidden': 'true' }); document.body.append(this.layer); }
  join(net) {
    this.net = net; this.on = true; let last = ''; this.beat = setInterval(() => { this.keep(); const m = this.me, up = !!m.up, p = { rac: m.style, in: this.address(), foe: this.foe(), at: [+m.pos.x.toFixed(2), +m.pos.z.toFixed(2), up ? +m.pos.y.toFixed(2) : 0], act: ACTS.includes(m.pose) ? m.pose : 'idle', say: this.says, do: this.do }, s = JSON.stringify(p); if (s !== last) { last = s; Promise.resolve(net.presence(p)).catch(() => { last = ''; }); } }, 200);
    net.onPeers(o => this.hear(o)); this.changed();
  }
  get size() { return this.people.size; }
  /* ---- hearing ---- */
  hear({ peers }) {
    const now = new Set(), first = !this.greeted; this.greeted = true;
    for (const p of peers) {
      if (p.sameTab) { this.self = p.peer; continue; } if (p.kind !== 'viewer') continue; const d = p.presence; if (!d || typeof d !== 'object' || !d.rac) continue; now.add(p.peer);
      let q = this.people.get(p.peer); const st = this.clean(d.rac); st.name = tidy(st.name, 16) || 'Raccoon';
      if (!q) { this.people.set(p.peer, q = { id: p.peer, seen: null, did: null, t: 0 }); if (!first) this.toast(st.name + ' is online'); }
      q.st = st; q.name = st.name; q.in = typeof d.in === 'string' ? d.in.slice(0, 80) : 'home'; q.foe = typeof d.foe === 'string' ? d.foe.slice(0, 12) : ''; q.at = Array.isArray(d.at) ? d.at.slice(0, 3).map(Number) : [0, 0, 0]; q.act = ACTS.includes(d.act) ? d.act : 'idle';
      const says = Array.isArray(d.say) ? d.say.slice(-3).filter(s => Array.isArray(s) && num(s[0]) && typeof s[1] === 'string') : [], top = says.reduce((m, s) => Math.max(m, s[0]), 0);
      if (q.seen === null) q.seen = top; else { for (const s of says) if (s[0] > q.seen && !this.mute.has(p.peer) && this.chat()) { const t = tidy(s[1]); if (t) this.heard(q, t); } q.seen = Math.max(q.seen, top); }
      const a = d.do; if (q.did === null) q.did = num(a?.i) ? a.i : 0; else if (num(a?.i) && a.i > q.did) { q.did = a.i; if (KINDS[a.k] && !this.mute.has(p.peer) && performance.now() - q.t > 900) { q.t = performance.now(); this.did(q, a.k, a.to); } }
    }
    for (const [id, q] of this.people) if (!now.has(id)) { this.people.delete(id); this.drop(id); this.mute.delete(id); }
    this.keep(); this.changed();
  }
  heard(q, t) { this.log.push({ id: q.id, who: q.name, t }); if (this.log.length > 60) this.log.shift(); const a = this.guests.get(q.id); if (a) { this.bubble(a, t); if (!a.script || a.idling) a.jolt(1); } else this.toast(q.name + ': ' + t); if (!this.open) this.unread++; this.onLog?.(); this.changed(); }
  did(q, k, to) {
    const mine = to === this.self, a = this.guests.get(q.id), b = mine ? this.me : this.guests.get(to); if (mine) { this.toast(q.name + ' ' + KINDS[k][1]); this.sfx('pop', 1.3); if (!a) return; }
    if (a) this.act(a, b, k);
  }
  // One raccoon does something to another, played out on this screen.
  act(a, b, k) {
    const { sim } = this; if (a.up || b?.up || b?.perch || a.perch) { sim.float(a, 'heart'); if (b) sim.float(b, 'heart'); return; }
    if (k === 'wave') { const f = function* () { if (b) yield* sim.face(a, b.pos); a.play('wave', .15); yield* sim.wait(a, 2.2); }; sim.run(a, f(), 'Waving', 1); return; }
    if (k === 'dance') { for (const x of [a, b]) if (x && !x.control) sim.run(x, sim.fidget(x, 'dance', 7), 'Dancing', 1); return; }
    if (!b) return; if (a.control || b.control) { const x = a.control ? b : a, o = a.control ? a : b; sim.run(x, (function* () { yield* sim.face(x, o.pos); x.play(k === 'hug' ? 'cheer' : k === 'five' ? 'five' : 'cheer', .15); yield* sim.wait(x, 1.3); })(), 'Saying hi', 1); sim.float(o, 'heart'); return; }
    sim.pair(a, b, k, 1);
  }
  /* ---- the raccoons of the people in the same place ---- */
  drop(id) { const a = this.guests.get(id); if (!a) return; this.gone?.(a); this.untag(a); this.sim.puff(a.pos, 12, .15); this.sim.removeRaccoon(a); this.guests.delete(id); }
  leave() { for (const a of this.guests.values()) { this.untag(a); this.sim.removeRaccoon(a); } this.guests.clear(); this.untag(this.me); }
  keep() {
    if (this.busy()) return; const here = this.address(), ok = here !== 'home' && here !== 'boss'; let n = 0;
    for (const [id, q] of this.people) {
      if (!ok || q.in !== here || this.mute.has(id) || (!this.guests.has(id) && this.guests.size >= MOST)) { if (this.guests.has(id)) { this.drop(id); n++; } continue; }
      let a = this.guests.get(id); const [x, z] = q.at, fine = num(x) && num(z), W = this.bounds();
      const t = fine ? { x: clamp(x, -W.w / 2, W.w / 2), z: clamp(z, -W.d / 2, W.d / 2), y: num(q.at[2]) ? clamp(q.at[2], 0, 6) : 0 } : { x: 0, z: 0, y: 0 };
      if (!a) { a = this.sim.addRaccoon({ ...q.st, remote: true }, t); a.peer = id; a.look = JSON.stringify(q.st); this.guests.set(id, a); this.sim.puff(a.pos, 10, .15); n++; }
      const l = JSON.stringify(q.st); if (a.look !== l) { a.look = l; Object.assign(a, q.st); a.dress(); this.untag(a); }
      a.target = t; a.act = q.act; if (!a.script) { this.sim.run(a, this.mirror(a), 'A real player'); a.idling = 1; } this.tag(a, q.name);
    }
    if (n) this.count();
  }
  *mirror(a) {
    const { sim } = this; for (; ;) {
      const t = a.target, d = Math.hypot(t.x - a.pos.x, t.z - a.pos.z), dt = yield; if (t.y > .25 || a.pos.y - (a.gd || 0) > .25) { a.up = 1; const k = 1 - Math.exp(-dt * 7); if (d > .05) a.yaw = Math.atan2(t.x - a.pos.x, t.z - a.pos.z); a.pos.x += (t.x - a.pos.x) * k; a.pos.z += (t.z - a.pos.z) * k; a.pos.y += (t.y - a.pos.y) * k; const w = t.y > .25 && a.act === 'wire' ? 'wire' : 'idle'; if (a.pose !== w) a.play(w); if (t.y <= .25 && a.pos.y < .27) { a.pos.y = 0; a.up = null; } continue; }
      if (d > 7) { a.pos.x = t.x; a.pos.z = t.z; continue; } if (d > .3) { a.idling = 0; yield* sim.walk(a, { x: t.x, z: t.z }, { run: d > 1.1 }); a.idling = 1; const e = Math.hypot(a.target.x - a.pos.x, a.target.z - a.pos.z); if (e > .3 && e >= d - .02) { a.pos.x += (a.target.x - a.pos.x) * .2; a.pos.z += (a.target.z - a.pos.z) * .2; } } else if (a.pose !== a.act) a.play(a.act);
    }
  }
  /* ---- speaking ---- */
  say(text) {
    const t = tidy(text), now = performance.now() / 1000; if (!t || !this.on) return false; if (now - this.lastSay < .8) { this.toast('One at a time'); return false; } this.lastSay = now; this.says = [...this.says, [++this.n, t]].slice(-3); this.log.push({ who: 'You', t, me: 1 }); if (this.log.length > 60) this.log.shift(); if (this.place() !== 'boss') { this.bubble(this.me, t); this.me.jolt(1); } this.onLog?.(); return true;
  }
  send(id, k) { const q = this.people.get(id); if (!q || !KINDS[k]) return; const now = performance.now(); if (now - (this.sent || -9e3) < 1000) return; this.sent = now; this.do = { i: ++this.n, k, to: id }; const a = this.guests.get(id); if (a) this.act(this.me, a, k); else this.toast('You waved at ' + q.name); }
  /* ---- names and speech over their heads ---- */
  untag(a) { this.tags.get(a)?.el.remove(); this.tags.delete(a); }
  tag(a, name) { let t = this.tags.get(a); if (!t) { const say = this.h('p', { hidden: true }), nm = this.h('b', {}, name || ''); nm.hidden = !name; t = { el: this.h('div', {}, say, nm), say, end: 0 }; this.layer.append(t.el); this.tags.set(a, t); } return t; }
  bubble(a, text) { const t = this.tag(a); t.say.textContent = text; t.say.hidden = false; t.say.style.animation = 'none'; t.say.offsetWidth; t.say.style.animation = ''; t.end = performance.now() + 3200 + text.length * 70; }
  draw(cam, w, h) {
    const hide = this.place() === 'boss' || this.quiet(); this.layer.hidden = hide; if (hide) return; const now = performance.now();
    for (const [a, t] of this.tags) { if (t.end && now > t.end) { t.end = 0; t.say.hidden = true; if (a === this.me) { this.untag(a); continue; } } V.copy(a.pos); V.y += 1.12; V.project(cam); const off = V.z > 1 || Math.abs(V.x) > 1.15 || Math.abs(V.y) > 1.2; t.el.style.display = off ? 'none' : ''; if (!off) { const half = t.say.hidden ? 40 : t.say.offsetWidth / 2 + 8, x = (V.x + 1) / 2 * w, y = Math.max((1 - V.y) / 2 * h, t.say.hidden ? 0 : t.say.offsetHeight + 84); t.el.style.transform = `translate(${clamp(x, half, w - half).toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`; } }
  }
}
export const actName = k => KINDS[k][0];
