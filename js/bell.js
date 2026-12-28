// The strength tester: a pointer runs up and down the tower, and you swing when it is at the top. Three swings.
import * as THREE from 'three';
import { Pile } from './town.js';
import { ball, cone, cyl, rb, tor, V, PI, S, C, clamp, lerp, INK, quiet } from './dress.js';
import { el } from './darts.js';

const TOP = 2.85, BASE = .55, RING = .88, PER = [1.9, 1.55, 1.25];
const P = (shape, pos, size, color, o = {}) => ({ shape, pos, size, color, ...o });
export const CHAMP = { kind: 'plant', name: 'Golden mallet', price: 90, c: '#f7bf3c', c2: '#e0432f', parts: [P('cylinder', [0, .06, 0], [.5, .12, .5], '#7a3f22'), P('cylinder', [0, .15, 0], [.4, .08, .4], '#a5683c'), P('cylinder', [0, .55, 0], [.08, .8, .08], '#c98a50'), P('cylinder', [0, 1.0, 0], [.34, .6, .34], '#f7bf3c', { rot: [0, 0, 90] }), P('cylinder', [-.29, 1.0, 0], [.38, .06, .38], '#e0432f', { rot: [0, 0, 90] }), P('cylinder', [.29, 1.0, 0], [.38, .06, .38], '#e0432f', { rot: [0, 0, 90] }), P('sphere', [0, 1.0, .19], [.14, .14, .05], '#fff6e6')] };
export const mallet = () => { const Q = new Pile(); Q.add(cyl(.032, .038, .95, 9), '#c98a50', 0, .42, 0); Q.add(cyl(.17, .17, .44, 20), '#e0432f', 0, .9, 0, PI / 2); for (const s of [-1, 1]) Q.add(cyl(.185, .185, .06, 20), '#f7bf3c', 0, .9, s * .2, PI / 2); return Q.mesh({ line: 1.3 }); };

export class Bell {
  constructor(sim, fair, at) {
    Object.assign(this, { sim, fair, at, on: false }); const G = this.g = new THREE.Group(); G.visible = false; G.position.set(at.x, 0, at.z); fair.g.add(G);
    const Q = new Pile(); Q.add(cone(.16, .34, 3), '#e0432f', .56, 0, 0, 0, 0, PI / 2, 1, 1, .4); Q.add(rb(.34, .12, .1, .04), '#e0432f', .82, 0, 0); this.ptr = quiet(Q.mesh({ line: 1.5 })); G.add(this.ptr); const Z = this.zone = new THREE.Mesh(new THREE.PlaneGeometry(.5, (1 - RING) * TOP + .12), new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: .6, toneMapped: false, depthWrite: false })); Z.position.set(0, BASE + TOP * (1 + RING) / 2, -.1); Z.raycast = () => { }; G.add(Z);
    this.mal = quiet(mallet()); G.add(this.mal);
  }
  start(a, fx) {
    if (this.on) return; this.on = true; this.a = a; this.fx = fx; this.g.visible = true; this.fair.spare.visible = false; this.fair.crowd.hide(true); this.fair.front.visible = false; document.body.classList.add('darts'); a.pos.set(this.at.x - .12, 0, this.at.z + 1.12); a.yaw = PI; a.floor = 0; a.speed = 0; a.root.visible = true; a.play('idle', .1);
    const me = this; this.sim.run(a, (function* () { while (me.on) yield; })(), 'Ringing the bell', 1); this.tok = a.token; this.hud = el('div', { id: 'darts' }, el('div', { class: 'dtop' }, el('button', { class: 'b', on: () => this.stop() }, 'Done'), this.pts = el('b', {}, ''), this.left = el('span', { class: 'dl', role: 'img' })), this.tip = el('p', {})); document.body.append(this.hud); this.again();
  }
  again() { this.card?.remove(); this.card = null; this.n = 3; this.rings = 0; this.best = 0; this.t = 0; this.st = 'aim'; this.tip.textContent = 'Tap when the arrow is at the top'; this.tip.hidden = false; this.show(); this.view(); this.a.play('idle', .1); }
  view() { this.asp = innerWidth / innerHeight; this.fx.view({ x: this.at.x, y: 2.35, z: this.at.z, pitch: .06, dist: Math.max(9.6, 2.9 / (.611 * this.asp)), raw: 1 }); }
  show() { this.pts.textContent = this.best ? this.best + '%' : '0%'; this.left.replaceChildren(...Array.from({ length: this.n }, () => el('i'))); this.left.setAttribute('aria-label', this.n + ' swings left'); }
  get pos() { const u = this.t / PER[clamp(3 - this.n, 0, 2)] % 1; return u < .5 ? u * 2 : 2 - u * 2; }
  throwAt() { if (!this.on || this.st !== 'aim' || this.card) return; this.pow = this.pos; this.st = 'swing'; this.s = 0; this.tip.hidden = true; this.n--; this.show(); this.a.jolt?.(1.2); }
  finish() {
    this.st = 'done'; const { got } = this.fair, win = this.rings === 3 && !got.has('mallet'), caps = this.rings * 2; if (win) { got.add('mallet'); this.fx.prize({ ...CHAMP }); this.sim.burst(V(this.at.x, 3, this.at.z + .6), 'confetti', 60); } for (let i = 0; i < caps; i++) this.fx.cap(); this.a.play(this.rings ? 'cheer' : 'idle', .1);
    this.card = el('div', { class: 'dcardx' }, el('h2', {}, this.rings === 3 ? 'Three out of three!' : this.rings ? this.rings + ' of 3 rung' : 'No bell this time'), win ? el('img', { src: this.fx.pic(CHAMP), alt: CHAMP.name }) : null, el('p', {}, win ? 'You won the golden mallet! It’s in your bag.' : this.rings === 3 ? 'Strongest raccoon at the fair.' : got.has('mallet') ? 'Your best swing was ' + this.best + '%.' : 'Ring it three times in one go to win the golden mallet.'), caps ? el('p', { class: 's' }, '+' + caps + ' caps') : null, el('div', { class: 'r' }, el('button', { class: 'b p', on: () => this.again() }, 'Play again'), el('button', { class: 'b', on: () => this.stop() }, 'Done'))); this.hud.append(this.card);
  }
  stop() { if (!this.on) return; this.on = false; this.hud.remove(); this.card = null; document.body.classList.remove('darts'); this.g.visible = false; this.fair.spare.visible = true; this.fair.crowd.hide(false); this.fair.front.visible = true; if (this.a.token === this.tok) this.a.script = null; this.a.toss = 0; this.a.play('idle', .2); this.a.doing = 'Out and about'; this.fx.view(null); }
  tick(dt) {
    if (!this.on) return; if (this.a.token !== this.tok) return this.stop(); if (Math.abs(this.asp - innerWidth / innerHeight) > .01) this.view(); const f = this.fair, a = this.a; let ang = .15 + S(this.t * 4) * .06;
    if (this.st === 'aim') { this.t += dt; const p = this.pos; this.ptr.position.set(0, BASE + p * TOP, 0); this.ptr.position.x = S(this.t * 16) * .02; if (p > .97 && !this.tk) { this.tk = 1; this.fx.sfx('tick', 1.9); } if (p < .9) this.tk = 0; this.zone.material.opacity = .4 + S(this.t * 9) * .2; }
    else if (this.st === 'swing') { this.s += dt; const s = this.s; ang = s < .22 ? lerp(.15, 1.0, s / .22) : lerp(1.0, -1.5, clamp((s - .22) / .09, 0, 1)); if (s >= .31) { this.st = 'fly'; this.s = 0; const h = this.pow >= RING ? 1 : this.pow * .97; f.pv = Math.sqrt(2 * 9 * h * TOP) + (h === 1 ? .15 : 0); f.rang = 0; f.want = h === 1; this.best = Math.max(this.best, h === 1 ? 100 : Math.round(this.pow * 100)); this.fx.sfx('boom', 1.1); this.sim.puff({ x: this.at.x, z: this.at.z + .3 }, 7, .22); a.jolt?.(3); } }
    else if (this.st === 'fly') { this.s += dt; ang = -1.5 + clamp((this.s - .5) / .4, 0, 1) * 1.65; if (f.rang && !this.hit) { this.hit = 1; this.rings++; a.play('cheer', .1); this.show(); } if (this.s > (this.hit ? 1.7 : 1.35) && f.py <= .02) { if (!this.hit) { this.tip.textContent = this.pow > RING - .1 ? 'So close' : 'Wait for the top'; this.tip.hidden = false; } this.hit = 0; this.show(); if (this.n > 0) { this.st = 'aim'; this.t = 0; a.play('idle', .15); } else this.finish(); } }
    a.toss = this.st === 'done' ? 0 : 1; a.tossA = -(ang * .8) - .2; a.tossT = 1; this.mal.visible = this.st !== 'done' && !this.hit; this.mal.position.set(-.02, .5, .88); this.mal.rotation.set(ang, 0, 0);
  }
}
