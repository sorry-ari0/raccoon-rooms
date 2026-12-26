// The room, the furniture kit, light, and where paws can walk.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { PEN } from './raccoon.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), PI = Math.PI;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/* ---------------- textures drawn on the fly ---------------- */
const canvas = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
const rnd = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export const shade = (c, l, s = 0) => '#' + new THREE.Color(c).offsetHSL(0, s, l).getHexString();
function tex(c, rx = 1, ry = 1, srgb = true) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
function floorCanvas(type, color) {
  const r = rnd(7);
  return canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    if (type === 'wood') {
      const n = 8, ph = h / n;
      for (let i = 0; i < n; i++) {
        let x = -r() * 400; while (x < w) {
          const L = 330 + r() * 330; g.fillStyle = shade(color, (r() - .5) * .09, (r() - .5) * .05); g.fillRect(x, i * ph, L, ph);
          g.save(); g.beginPath(); g.rect(x, i * ph, L, ph); g.clip(); for (let k = 0; k < 16; k++) { g.strokeStyle = `rgba(60,25,5,${.04 + r() * .08})`; g.lineWidth = 1 + r() * 2.5; const y = i * ph + r() * ph, a = (r() - .5) * 22; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + L * .3, y + a, x + L * .6, y - a, x + L, y + a * .4); g.stroke(); } g.restore();
          g.fillStyle = 'rgba(45,18,4,.55)'; g.fillRect(x, i * ph, 2.5, ph); x += L;
        } g.fillStyle = 'rgba(45,18,4,.5)'; g.fillRect(0, i * ph, w, 2.5); g.fillStyle = 'rgba(255,240,210,.13)'; g.fillRect(0, i * ph + 3, w, 2);
      }
    } else if (type === 'tile') { const n = 8, s = w / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? color : shade(color, .1); g.fillRect(i * s + 2, j * s + 2, s - 4, s - 4); } }
    else for (let i = 0; i < 60000; i++) { g.fillStyle = r() > .5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)'; g.fillRect(r() * w, r() * h, 2.5, 5); }
  });
}
const weave = canvas(128, 128, (g, w, h) => { const r = rnd(3); g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { const v = ((x + y) / 4 % 2 ? 150 : 100) + r() * 40 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 4, 4); } });
const weaveT = tex(weave, 5, 5, false);
const washC = canvas(512, 512, (g, w, h) => { // watercolour: overlapping washes with darker dried edges, on paper
  const r = rnd(21); g.fillStyle = '#f4f0ea'; g.fillRect(0, 0, w, h); for (let i = 0; i < 46; i++) { const x = r() * w, y = r() * h, R = 40 + r() * 120, d = r() > .5; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { g.beginPath(); for (let a = 0; a < 26; a++) { const an = a / 26 * PI * 2, q = R * (.8 + .22 * Math.sin(an * 3 + i) + .1 * Math.sin(an * 7 + i * 2)); g.lineTo(x + ox + Math.cos(an) * q, y + oy + Math.sin(an) * q); } g.closePath(); g.fillStyle = d ? 'rgba(90,70,90,.055)' : 'rgba(255,255,250,.11)'; g.fill(); g.strokeStyle = 'rgba(80,60,80,.075)'; g.lineWidth = 2; g.stroke(); } }
  for (let i = 0; i < 26000; i++) { g.fillStyle = r() > .5 ? 'rgba(255,255,255,.12)' : 'rgba(60,40,50,.06)'; g.fillRect(r() * w, r() * h, 1.6, 1.6); }
}), washT = tex(washC, .42, .42), washT2 = tex(washC, 2, .5);
const blobT = tex(canvas(128, 128, (g, w) => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.45, 'rgba(255,255,255,.62)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); }));
export function blob(w, d, a = .5) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: blobT, color: '#2a1020', transparent: true, opacity: a, depthWrite: false })); m.rotation.x = -PI / 2; m.position.y = .006; m.renderOrder = -1; m.raycast = () => { }; m.userData.blob = 1; return m; }

/* ---------------- furniture kit ---------------- */
const cloth = c => new THREE.MeshStandardMaterial({ color: c, roughness: .95, bumpMap: weaveT, bumpScale: .6 });
const solid = (c, r = .6, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...o });
function add(g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; g.add(m); return m; }
const rb = (w, h, d, r = .04) => { const a = [Math.max(w, .01), Math.max(h, .01), Math.max(d, .01)], q = Math.min(r, w / 2.01, h / 2.01, d / 2.01), g = new RoundedBoxGeometry(...a, 4, q); g.userData.box = [...a, q]; return g; };
const cyl = (a, b, h, n = 28) => new THREE.CylinderGeometry(a, b, h, n);
const legs = (g, w, d, h, m, r = .022, inset = .08) => { for (const x of [-1, 1]) for (const z of [-1, 1]) add(g, cyl(r, r * .7, h, 12), m, x * (w / 2 - inset), h / 2, z * (d / 2 - inset)); };
const WOOD = '#9a5b34';

// every builder: (group, w, h, d, main colour, second colour) -> what raccoons can do with it
export const KIT = {
  sofa(g, w, h, d, c, c2) {
    const m = cloth(c), m2 = cloth(shade(c, .045)), s = h * .5, arm = Math.min(.2, w * .13); legs(g, w, d, .1, solid(WOOD), .026, .1);
    add(g, rb(w, s * .55, d, .06), m, 0, .1 + s * .27, 0); add(g, rb(w - arm, h - .16, .24, .1), m, 0, .12 + (h - .16) / 2, -d / 2 + .13, -.08);
    for (const x of [-1, 1]) add(g, rb(arm, h * .66 - .06, d * .97, .085), m, x * (w - arm) / 2, .1 + (h * .66 - .06) / 2, .01);
    const n = Math.max(1, Math.round((w - 2 * arm) / .72)), cw = (w - 2 * arm) / n, seats = []; for (let i = 0; i < n; i++) { const x = -w / 2 + arm + cw * (i + .5); add(g, rb(cw - .012, .17, d - .27, .065), m2, x, s - .03, .11); add(g, rb(cw - .02, h * .42, .17, .08), m2, x, s + h * .23, -d / 2 + .29, -.2); }
    const p = add(g, rb(.34, .34, .13, .065), cloth(c2), w / 2 - arm - .17, s + .2, -d / 2 + .46, -.32, -.25, .12); p.scale.z = 1;
    const ns = Math.max(1, Math.floor((w - 2 * arm) / .5)); for (let i = 0; i < ns; i++) seats.push([-w / 2 + arm + (w - 2 * arm) * (i + .5) / ns, s + .055, d / 2 - .19]);
    return { seats, bed: w > 1.3 ? [0, s + .055, .1, PI / 2] : null };
  },
  armchair(g, w, h, d, c, c2) { const r = KIT.sofa(g, w, h, d, c, c2); r.bed = null; return r; },
  chair(g, w, h, d, c, c2) {
    const m = solid(c, .55), s = Math.min(h * .52, .47); legs(g, w, d, s, m, .024, .05); add(g, rb(w, .045, d, .02), m, 0, s, 0); add(g, rb(w * .88, .05, d * .84, .025), cloth(c2), 0, s + .035, .01);
    for (const x of [-1, 1]) add(g, cyl(.018, .022, h - s, 12), m, x * (w / 2 - .045), s + (h - s) / 2, -d / 2 + .04, -.08); for (const y of [.45, .8]) add(g, rb(w - .06, .085, .025, .012), m, 0, s + (h - s) * y, -d / 2 + .035, -.08); return { seats: [[0, s + .06, d / 2 - .14]] };
  },
  stool(g, w, h, d, c, c2) { const m = solid(c2 || WOOD, .5); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; add(g, cyl(.02, .016, h, 12), m, Math.cos(a) * w * .3, h / 2, Math.sin(a) * w * .3, Math.sin(a) * .12, 0, -Math.cos(a) * .12); } const t = add(g, rb(w, .11, w, .05), cloth(c), 0, h - .05, 0); return { seats: [[0, h, w / 2 - .15]] }; },
  table(g, w, h, d, c) { const m = solid(c, .45); add(g, rb(w, .045, d, .02), m, 0, h - .022, 0); legs(g, w, d, h - .04, m, .03, .08); return { top: h }; },
  desk(g, w, h, d, c, c2) { const m = solid(c, .45); add(g, rb(w, .045, d, .018), m, 0, h - .022, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) add(g, rb(.05, h - .04, .05, .01), solid(c2), x * (w / 2 - .06), (h - .04) / 2, z * (d / 2 - .06)); add(g, rb(w * .36, .16, d * .84, .015), m, w * .26, h - .13, 0); add(g, new THREE.SphereGeometry(.018, 12, 8), solid(c2), w * .26, h - .13, d * .43); return { top: h }; },
  bed(g, w, h, d, c, c2) {
    const f = solid(WOOD, .5), s = .4; legs(g, w, d, .13, f, .035, .07); add(g, rb(w, .15, d, .04), f, 0, .18, 0); add(g, rb(w, h - .1, .08, .04), f, 0, .1 + (h - .1) / 2, -d / 2 + .02); add(g, rb(w - .05, .2, d - .1, .08), cloth('#fbf4e8'), 0, s - .07, .03);
    add(g, rb(w, .17, d * .62, .08), cloth(c), 0, s - .035, d * .185); add(g, rb(w + .005, .175, .22, .08), cloth(shade(c, .1)), 0, s - .032, -d * .09); const n = w > 1.2 ? 2 : 1; for (let i = 0; i < n; i++) add(g, rb(w / n * .78, .14, .36, .068), cloth(c2), (i - (n - 1) / 2) * w / n, s + .07, -d / 2 + .3, -.24);
    return { bed: [n > 1 ? -w / 4 : 0, s + .05, .02, 0], bed2: n > 1 ? [w / 4, s + .05, .02, 0] : null, seats: [[0, s + .05, d / 2 - .16]] };
  },
  lamp(g, w, h, d, c, c2) {
    const m = solid(c2, .35, { metalness: .5 }); add(g, cyl(w * .36, w * .4, .03), m, 0, .015, 0); add(g, cyl(.012, .012, h - .2, 12), m, 0, h / 2 - .08, 0); const sh = Math.min(.28, h * .4);
    const s = add(g, new THREE.CylinderGeometry(w * .32, w * .5, sh, 32, 1, true), new THREE.MeshStandardMaterial({ color: c, roughness: .9, side: 2, emissive: c, emissiveIntensity: 0 }), 0, h - sh / 2, 0); s.castShadow = false; s.userData.glow = 1.1;
    const b = add(g, new THREE.SphereGeometry(.045, 14, 10), new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffd9a0', emissiveIntensity: 0 }), 0, h - sh * .5, 0); b.castShadow = false; b.userData.glow = 4; return { light: h - sh * .5 };
  },
  plant(g, w, h, d, c, c2) {
    const ph = Math.min(.34, h * .34), r = rnd(Math.round(h * 1000) + 5); add(g, new THREE.LatheGeometry([[0, 0], [.1, 0], [.14, ph * .5], [.16, ph], [.14, ph], [.13, ph - .03], [0, ph - .03]].map(p => new THREE.Vector2(p[0] * w / .55, p[1])), 28), solid(c2, .7), 0, 0, 0);
    const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(.12, .08, .11, .24, 0, .36); s.bezierCurveTo(-.11, .24, -.12, .08, 0, 0); const lg = new THREE.ShapeGeometry(s, 8), p = lg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -Math.abs(p.getX(i)) * -.5 - p.getY(i) ** 2 * .9); lg.computeVertexNormals();
    const n = 15; for (let i = 0; i < n; i++) { const a = i * 2.4, t = i / n, L = add(g, lg, new THREE.MeshStandardMaterial({ color: shade(c, (r() - .5) * .12), roughness: .55, side: 2 }), Math.cos(a) * .03, ph + t * (h - ph) * .52, Math.sin(a) * .03, -.95 + t * .62, 0, 0); L.rotation.order = 'YXZ'; L.rotation.y = a; const k = (h - ph) / .62 * (.85 + r() * .4); L.scale.set(k * .95, k, k); L.userData.sway = a; }
    add(g, cyl(.014, .02, (h - ph) * .6, 8), solid(shade(c, -.1)), 0, ph + (h - ph) * .28, 0); return { look: 1 };
  },
  rug(g, w, h, d, c, c2) {
    const t = tex(canvas(512, 512, (x, W) => { x.fillStyle = c; x.fillRect(0, 0, W, W); x.strokeStyle = c2; x.lineWidth = 16; x.strokeRect(34, 34, W - 68, W - 68); x.lineWidth = 5; x.strokeRect(62, 62, W - 124, W - 124); x.fillStyle = c2; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const X = 112 + i * 96, Y = 112 + j * 96; x.beginPath(); x.moveTo(X, Y - 28); x.lineTo(X + 28, Y); x.lineTo(X, Y + 28); x.lineTo(X - 28, Y); x.fill(); x.fillStyle = (i + j) % 2 ? c2 : shade(c2, -.12); } }));
    const m = add(g, rb(w, .025, d, .012), [0, 1, 2, 3, 4, 5].map(i => new THREE.MeshStandardMaterial(i === 2 ? { map: t, roughness: 1, bumpMap: weaveT, bumpScale: .8 } : { color: c, roughness: 1 })), 0, .012, 0); m.castShadow = false; return { flat: 1 };
  },
  shelf(g, w, h, d, c, c2) {
    const m = solid(c, .55), r = rnd(11), n = Math.max(2, Math.round(h / .36)); for (const x of [-1, 1]) add(g, rb(.035, h, d, .012), m, x * (w / 2 - .017), h / 2, 0); add(g, rb(w - .04, h - .02, .015, .005), solid(shade(c, -.06)), 0, h / 2, -d / 2 + .01);
    const cols = ['#e4572e', '#f2b632', '#19a7a0', '#3d5bd9', '#f7ead7', '#ff8fa3', c2]; for (let i = 0; i <= n; i++) { const y = i === n ? h - .017 : .04 + i * (h - .06) / n; add(g, rb(w - .05, .03, d - .01, .01), m, 0, y, 0); if (i === n) break; let x = -w / 2 + .05; const sp = (h - .06) / n - .05, stop = w / 2 - .06 - r() * w * .4; while (x < stop) { const bw = .022 + r() * .03, bh = sp * (.6 + r() * .34); add(g, rb(bw, bh, d * .66, .005), solid(cols[r() * 7 | 0], .8), x + bw / 2, y + .015 + bh / 2, .01, 0, 0, r() > .88 ? -.14 : 0); x += bw + .003; } } return { look: 1, top: h };
  },
  dresser(g, w, h, d, c, c2) { const m = solid(c, .5); legs(g, w, d, .12, solid(WOOD), .024, .07); add(g, rb(w, h - .1, d, .025), m, 0, .1 + (h - .1) / 2, 0); const n = Math.max(2, Math.round(h / .27)); for (let i = 0; i < n; i++) { const dh = (h - .16) / n, y = .13 + dh * (i + .5); add(g, rb(w - .07, dh - .025, .025, .01), solid(shade(c, .05), .5), 0, y, d / 2); for (const x of [-.24, .24]) add(g, new THREE.SphereGeometry(.018, 12, 8), solid(c2, .3, { metalness: .4 }), x * w, y, d / 2 + .024); } return { top: h }; },
  tv(g, w, h, d, c) {
    const ph = Math.min(.45, h * .42), sh = h - ph; add(g, rb(w * 1.05, ph - .05, Math.max(d, .34), .025), solid(WOOD, .5), 0, ph / 2 + .02, 0); add(g, rb(w, sh, .05, .02), solid('#1b1a20', .3), 0, ph + sh / 2 + .02, 0);
    const cv = canvas(256, 144, () => { }), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const s = add(g, new THREE.PlaneGeometry(w - .05, sh - .05), new THREE.MeshBasicMaterial({ map: t }), 0, ph + sh / 2 + .02, .027); s.castShadow = false; return { look: 1, screen: { cv, t } };
  },
  art(g, w, h, d, c, c2, photo) {
    add(g, rb(w, h, .035, .01), solid(WOOD, .5), 0, h / 2, 0); const t = photo || tex(canvas(256, 320, (x, W, H) => { x.fillStyle = c; x.fillRect(0, 0, W, H); x.fillStyle = c2; x.beginPath(); x.arc(W * .62, H * .34, 58, 0, 7); x.fill(); x.fillStyle = shade(c, -.16); x.beginPath(); x.moveTo(0, H); x.lineTo(0, H * .66); x.quadraticCurveTo(W * .3, H * .42, W * .56, H * .7); x.quadraticCurveTo(W * .8, H * .54, W, H * .68); x.lineTo(W, H); x.fill(); x.fillStyle = shade(c, .16); x.beginPath(); x.moveTo(0, H); x.quadraticCurveTo(W * .5, H * .7, W, H * .9); x.lineTo(W, H); x.fill(); }));
    add(g, new THREE.PlaneGeometry(w - .06, h - .06), solid('#fff', .8, { map: t }), 0, h / 2, .0185); return { wall: 1, look: 1 };
  },
  speaker(g, w, h, d, c, c2) { add(g, rb(w, h, d, .035), solid(c, .5), 0, h / 2, 0); for (const [y, r] of [[.33, .34], [.74, .2]]) { const k = add(g, new THREE.TorusGeometry(w * r, .014, 10, 30), solid(c2, .3, { metalness: .5 }), 0, h * y, d / 2); const e = add(g, new THREE.SphereGeometry(w * r, 24, 12, 0, PI * 2, 0, PI / 2), solid('#26222b', .7), 0, h * y, d / 2 - .02, PI / 2); e.scale.y = .3; e.userData.beat = 1; } return { dance: 1 }; },
  player(g, w, h, d, c, c2) { // wind-up gramophone on a little cabinet
    const m = solid(c, .45), t = h * .47, brass = solid(c2, .3, { metalness: .55, side: 2 }); legs(g, w, d, .08, m, .022, .06); add(g, rb(w, t - .07, d, .02), m, 0, .07 + (t - .07) / 2, 0); for (const x of [-1, 1]) { add(g, rb(w * .43, t - .2, .02, .008), solid(shade(c, .05), .45), x * w * .225, t * .5, d / 2); add(g, new THREE.SphereGeometry(.013, 12, 8), brass, x * w * .05, t * .52, d / 2 + .018); } add(g, rb(w * 1.06, .03, d * 1.06, .012), solid(shade(c, -.05), .4), 0, t, 0); add(g, rb(w * .84, .07, d * .84, .015), solid(shade(c, .07), .4), 0, t + .045, 0);
    const y = t + .088, r = w * .37, rec = new THREE.Group(); rec.position.set(-.02, y, .02); g.add(rec); add(rec, cyl(r, r, .012, 44), solid('#17131a', .25)); for (const q of [.55, .72, .88]) { const k = add(rec, new THREE.TorusGeometry(r * q, .0012, 6, 44), solid('#3a333f', .3), 0, .0065, 0, PI / 2); k.castShadow = false; } const lb = add(rec, cyl(r * .36, r * .36, .014, 28), solid('#d8431c', .7)), dot = add(rec, rb(r * .3, .004, r * .12, .002), solid('#fff6e2', .8), r * .18, .008, 0); rec.userData.spin = 1; add(rec, cyl(.004, .004, .03, 8), brass, 0, .012, 0);
    const bx = w * .33, bz = -d * .3; add(g, cyl(.016, .02, .12, 14), brass, bx, y + .05, bz); const arm = new THREE.Group(); arm.position.set(bx, y + .1, bz); g.add(arm); const tp = V(-.02 + r * .55, 0, .02 + r * .3).sub(V(bx, 0, bz)), al = Math.hypot(tp.x, tp.z); arm.rotation.y = Math.atan2(tp.x, tp.z); add(arm, cyl(.007, .009, al, 10), brass, 0, -.012, al / 2, PI / 2 + .08); add(arm, cyl(.026, .026, .02, 18), brass, 0, -.035, al, .5);
    const horn = new THREE.Group(); horn.position.set(bx, y + .11, bz); horn.rotation.set(.52, -.36, 0); g.add(horn); const pts = []; for (let i = 0; i <= 18; i++) { const u = i / 18; pts.push(new THREE.Vector2(.014 + .03 * u + .2 * u ** 4.2, u * (h - y) * .86)); } const hg = new THREE.LatheGeometry(pts, 40), p = hg.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Z = p.getZ(i), rr = Math.hypot(X, Z), k = 1 + .09 * Math.cos(Math.atan2(X, Z) * 8) * Math.min(1, (rr / .22) ** 2); p.setX(i, X * k); p.setZ(i, Z * k); } hg.computeVertexNormals(); add(horn, hg, brass); horn.userData.pulse = 1;
    const cr = add(g, cyl(.006, .006, .09, 8), brass, w / 2 + .04, t - .1, 0, 0, 0, PI / 2); add(g, cyl(.006, .006, .07, 8), brass, w / 2 + .085, t - .13, 0); add(g, new THREE.SphereGeometry(.014, 12, 8), solid('#2b2430'), w / 2 + .085, t - .168, 0); return { dance: 1, player: 1, label: lb.material };
  },
  bin(g, w, h, d, c, c2) { const m = solid(c, .4, { metalness: .35 }); add(g, cyl(w * .48, w * .4, h * .86, 32), m, 0, h * .43, 0); for (const y of [.2, .5, .78]) add(g, new THREE.TorusGeometry(w * (.4 + .09 * y), .009, 8, 32), m, 0, h * y, 0, PI / 2); const l = new THREE.Group(); l.position.set(0, h * .87, 0); l.rotation.set(.1, 0, .16); g.add(l); add(l, cyl(w * .16, w * .52, .07, 32), m, 0, .03, 0); add(l, new THREE.TorusGeometry(.045, .012, 8, 18, PI), m, 0, .065, 0); add(g, new THREE.SphereGeometry(.05, 14, 10), solid(c2), w * .3, h * .9, w * .22); return { snack: 1, lid: l }; },
  toy(g, w, h, d, c, c2) { const r = w / 2, t = tex(canvas(256, 128, (x, W, H) => { for (let i = 0; i < 6; i++) { x.fillStyle = [c, '#fff6e6', c2][i % 3]; x.fillRect(i * W / 6, 0, W / 6 + 1, H); } })); const b = add(g, new THREE.SphereGeometry(r, 32, 22), solid('#fff', .35, { map: t }), 0, r, 0); return { play: 1, ball: b, r }; },
  decor(g, w, h, d, c, c2) { const pts = [[.0, 0], [.6, 0], [.98, .3], [.92, .55], [.42, .8], [.4, .92], [.56, 1], [.46, 1], [.3, .9]].map(p => new THREE.Vector2(p[0] * w / 2, p[1] * h)); add(g, new THREE.LatheGeometry(pts, 32), solid(c, .35, { side: 2 }), 0, 0, 0); add(g, new THREE.TorusGeometry(w * .475, .012, 8, 32), solid(c2, .4), 0, h * .42, 0, PI / 2); return { look: 1 }; },
};
export const SIZES = { sofa: [1.9, .84, .88], armchair: [.92, .86, .86], chair: [.46, .88, .48], stool: [.42, .42, .42], table: [1.0, .44, .6], desk: [1.2, .74, .6], bed: [1.5, .95, 1.95], lamp: [.42, 1.5, .42], plant: [.55, 1.05, .55], rug: [2.2, .02, 1.6], shelf: [.9, 1.5, .32], dresser: [1, .82, .45], tv: [1.15, 1.15, .34], art: [.6, .75, .04], speaker: [.36, .8, .34], player: [.52, 1.2, .46], bin: [.38, .56, .38], toy: [.3, .3, .3], decor: [.26, .36, .26] };
export const KIND_NAMES = { sofa: 'Sofa', armchair: 'Armchair', chair: 'Chair', stool: 'Stool', table: 'Table', desk: 'Desk', bed: 'Bed', lamp: 'Lamp', plant: 'Plant', rug: 'Rug', shelf: 'Shelf', dresser: 'Dresser', tv: 'TV', art: 'Wall art', speaker: 'Speaker', player: 'Record player', bin: 'Snack bin', toy: 'Toy', decor: 'Small thing' };

// Build an item from simple shapes that Claude described from a photo.
export function buildParts(g, parts) {
  const num = (v, d) => Number.isFinite(+v) ? +v : d;
  for (const p of parts.slice(0, 48)) {
    const s = [0, 1, 2].map(i => clamp(num(p.size?.[i], .1), .004, 4)), q = [0, 1, 2].map(i => clamp(num(p.pos?.[i], 0), -4, 4)), r = [0, 1, 2].map(i => num(p.rot?.[i], 0) * PI / 180), col = /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#bbaa99';
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: clamp(num(p.rough, .6), .05, 1), metalness: p.metal ? .7 : 0 }); if (mat.roughness > .85) { mat.bumpMap = weaveT; mat.bumpScale = .6; } if (p.glow) { mat.emissive = new THREE.Color(col); mat.emissiveIntensity = 0; }
    const geo = { box: () => rb(...s, Math.min(...s) * .18), soft: () => rb(...s, Math.min(...s) * .42), sphere: () => new THREE.SphereGeometry(.5, 28, 20).scale(...s), cylinder: () => cyl(.5, .5, 1).scale(...s), cone: () => cyl(num(p.top, .5) * .5, .5, 1).scale(...s), torus: () => new THREE.TorusGeometry(.5 - Math.min(.2, s[2] / s[0] / 2), Math.min(.2, s[2] / s[0] / 2), 12, 36).scale(s[0], s[1], s[0]), capsule: () => new THREE.CapsuleGeometry(.25, .5, 8, 20).scale(s[0] * 2, s[1], s[2] * 2) }[p.shape] || (() => rb(...s));
    const m = add(g, geo(), mat, ...q, ...r); if (p.glow) m.userData.glow = 1.4;
  }
  const b = new THREE.Box3().setFromObject(g); g.children.forEach(m => m.position.y -= b.min.y); return b;
}

/* ---------------- the room shell ---------------- */
export class Room {
  constructor(scene) {
    this.scene = scene; this.g = new THREE.Group(); scene.add(this.g); this.night = 0;
    this.hemi = new THREE.HemisphereLight('#fff2dc', '#c99a78', 1.25); scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight('#ffdca6', 5.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .022; sun.shadow.bias = -.0004; sun.shadow.radius = 4; scene.add(sun, sun.target);
    const key = this.key = new THREE.SpotLight('#fff0da', 34, 9, 1.18, 1, 1.7); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.normalBias = .025; key.shadow.bias = -.0005; key.shadow.radius = 7; key.shadow.camera.near = .3; scene.add(key, key.target);
    this.bulbs = [0, 1].map(() => { const l = new THREE.PointLight('#ffb765', 0, 5, 1.6); scene.add(l); return l; });
  }
  build(o = {}) {
    const R = this.o = { w: 5.2, d: 4.4, h: 2.6, wall: '#3f8f8a', floor: '#c98d55', floorType: 'wood', window: 'left', scan: null, ...o }; const { w, d, h } = R; this.g.clear(); this.walls = []; this.sky = null; this.door = null; this.doorMeshes = []; this.inner = []; this.town = R.town || null; this.key.visible = !R.town;
    const T = .12;
    if (R.town) this.g.add(R.town.g);
    else if (R.scan) { this.g.add(R.scan); R.scan.traverse(m => { if (m.isMesh) m.receiveShadow = m.castShadow = true; }); }
    else {
      const ft = tex(floorCanvas(R.floorType, R.floor), w / 2.4, d / 2.4), f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: ft, bumpMap: ft, bumpScale: .5, roughness: R.floorType === 'carpet' ? 1 : .42, envMapIntensity: .5 })); f.rotation.x = -PI / 2; f.receiveShadow = true; this.g.add(f); this.floorMesh = f;
      const slab = add(this.g, rb(w + T * 2, .22, d + T * 2, .06), solid(shade(R.wall, -.14), .8), 0, -.113, 0); slab.castShadow = false;
      // soft darkening where the floor meets the walls
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: tex(canvas(256, 256, (g, W) => { const e = (x0, y0, x1, y1) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, 'rgba(48,16,20,.42)'); q.addColorStop(1, 'rgba(48,16,20,0)'); g.fillStyle = q; g.fillRect(0, 0, W, W); }; e(0, 0, 34, 0); e(W, 0, W - 34, 0); e(0, 0, 0, 38); })) })); ao.rotation.x = -PI / 2; ao.position.y = .003; ao.renderOrder = -2; this.g.add(ao);
      const mk = (len, nx, nz, ry, win, door) => {
        let doorIn = 0; const g = new THREE.Group(); g.position.set(nx * w / 2, 0, nz * d / 2); g.rotation.y = ry; this.g.add(g); const s = new THREE.Shape(); s.moveTo(-len / 2 - T, 0); s.lineTo(len / 2 + T, 0); s.lineTo(len / 2 + T, h); s.lineTo(-len / 2 - T, h);
        const ww = Math.min(1.7, len * .42), wh = 1.35, wy = .85; if (win) { const p = new THREE.Path(); p.moveTo(-ww / 2, wy); p.lineTo(-ww / 2, wy + wh); p.lineTo(ww / 2, wy + wh); p.lineTo(ww / 2, wy); s.holes.push(p); }
        const mt = [solid(R.wall, 1, { map: washT }), solid('#fff6e8', .8)], wl = add(g, new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false }), mt, 0, 0, -T), white = solid('#fff6e8', .55), parts = [wl];
        const dado = add(g, rb(len, .82, .02, .004), solid(shade(R.wall, -.075), 1, { map: washT2 }), 0, .41, .01); parts.push(dado, add(g, rb(len, .11, .035, .01), white, 0, .055, .016), add(g, rb(len, .045, .035, .01), white, 0, .83, .014));
        for (let x = -len / 2 + .3; x < len / 2 - .1; x += .3) parts.push(add(g, rb(.012, .68, .012, .003), solid(shade(R.wall, -.11), .85), x, .46, .021));
        const ln = PEN.flat(PEN.LINE); for (const [a, b, x, y] of [[len, .014, 0, .115], [len, .012, 0, .855], [len, .02, 0, h - .012], [.018, h, -len / 2 + .004, h / 2], [.018, h, len / 2 - .004, h / 2]]) { const q = add(g, new THREE.BoxGeometry(a, b, .012), ln, x, y, .03); q.castShadow = false; parts.push(q); }
        if (door) { // little round-topped front door
          const dx = door, ar = (W, H) => { const q = new THREE.Shape(); q.moveTo(-W / 2, 0); q.lineTo(-W / 2, H - W / 2); q.absarc(0, H - W / 2, W / 2, PI, 0, true); q.lineTo(W / 2, 0); return q; }, ex = (q, D) => new THREE.ExtrudeGeometry(q, { depth: D, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 14 }); const dg = []; dg.push(add(g, ex(ar(.82, 1.32), .05), solid('#fff6e8', .6), dx, 0, .01), add(g, ex(ar(.66, 1.22), .05), solid('#d8431c', .6), dx, 0, .035), add(g, cyl(.1, .1, .03, 24), solid('#ffe9a8', .4), dx, .9, .1, PI / 2), add(g, new THREE.SphereGeometry(.03, 14, 10), solid('#e0ac4a', .3), dx + .22, .56, .12), add(g, rb(.7, .02, .42, .01), solid('#8c4a2f', 1), dx, .012, .34)); for (const m of dg) { m.userData.door = 1; parts.push(m); PEN.line(1); PEN.lined(m).children[0].userData.onWall = 1; } this.door = V(dx, 0, -d / 2 + .42); this.doorMeshes = dg; doorIn = 1;
        }
        if (nz === -1) for (const q of R.inner || []) { // doors to the other rooms of the house
          const dx = q.x, ar = (W, H) => { const s2 = new THREE.Shape(); s2.moveTo(-W / 2, 0); s2.lineTo(-W / 2, H); s2.lineTo(W / 2, H); s2.lineTo(W / 2, 0); return s2; }, ex = (s2, D) => new THREE.ExtrudeGeometry(s2, { depth: D, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2 }), dg = [add(g, ex(ar(.8, 1.36), .05), solid('#fff6e8', .6), dx, 0, .01), add(g, ex(ar(.64, 1.26), .05), solid(q.c || '#19a7a0', .6), dx, 0, .035), add(g, ex(ar(.42, .34), .02), solid(shade(q.c || '#19a7a0', -.08), .6), dx, .78, .08), add(g, ex(ar(.42, .46), .02), solid(shade(q.c || '#19a7a0', -.08), .6), dx, .16, .08), add(g, new THREE.SphereGeometry(.03, 14, 10), solid('#e0ac4a', .3), dx + .22, .64, .12)];
          const lab = new THREE.Mesh(new THREE.PlaneGeometry(.62, .17), new THREE.MeshBasicMaterial({ map: tex(canvas(248, 68, (c, W, H) => { c.fillStyle = '#fff6e8'; c.fillRect(0, 0, W, H); c.strokeStyle = '#2b2430'; c.lineWidth = 6; c.strokeRect(3, 3, W - 6, H - 6); c.fillStyle = '#2b2430'; c.font = '600 34px Figtree, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(q.label, W / 2, H / 2 + 2, W - 20); })), toneMapped: false })); lab.position.set(dx, 1.56, .03); g.add(lab); dg.push(lab);
          for (const m of dg) { m.userData.door = 1; m.userData.inner = q.to; parts.push(m); if (m !== lab) { PEN.line(1); PEN.lined(m).children[0].userData.onWall = 1; } } this.doorMeshes = [...this.doorMeshes, ...dg]; this.inner.push({ to: q.to, pos: V(dx, 0, -d / 2 + .45) }); doorIn = 1;
        }
        if (win) {
          for (const [a, b, x, y] of [[ww + .16, .08, 0, wy + wh + .02], [ww + .24, .07, 0, wy - .02], [.08, wh, -ww / 2 - .02, wy + wh / 2], [.08, wh, ww / 2 + .02, wy + wh / 2], [.035, wh, 0, wy + wh / 2], [ww, .035, 0, wy + wh * .55]]) parts.push(add(g, rb(a, b, y < wy ? .2 : .07, .012), white, x, y, y < wy ? .06 : .0));
          const sky = this.sky = new THREE.Mesh(new THREE.PlaneGeometry(ww * 1.5, wh * 1.3), new THREE.MeshBasicMaterial({ map: this.skyTex() })); sky.userData.sky = [ww / 2, wh / 2]; sky.position.set(0, wy + wh / 2, -T - .35); sky.scale.set(1.15, (h - wy - wh / 2 - .07) / (wh * .65), 1); g.add(sky); parts.push(sky); this.winPos = V(nx * w / 2, wy + wh / 2, nz * d / 2);
          const cm = cloth('#f2b84b'); cm.side = 2; for (const sd of [-1, 1]) { const cg = new THREE.PlaneGeometry(.4, wh + .5, 26, 8), p = cg.attributes.position; for (let i = 0; i < p.count; i++) { const v = .5 - p.getY(i) / (wh + .5); p.setZ(i, Math.sin(p.getX(i) * 62) * .028); p.setX(i, p.getX(i) * (.86 + .24 * v)); } cg.computeVertexNormals(); const cu = add(g, cg, cm, sd * (ww / 2 + .16), wy + wh / 2 - .06, .09); cu.userData.curtain = sd; parts.push(cu); }
          parts.push(add(g, cyl(.014, .014, ww + .95, 12), solid('#8a5a2c', .4), 0, wy + wh + .2, .09, 0, 0, PI / 2));
        }
        this.walls.push({ g, parts, doorIn, n: V(-nx, 0, -nz), c: V(nx * w / 2, 0, nz * d / 2) });
      };
      mk(w, 0, -1, 0, R.window === 'back', R.front === false ? 0 : -w / 2 + .5); mk(d, -1, 0, PI / 2, R.window !== 'back'); mk(d, 1, 0, -PI / 2, false); mk(w, 0, 1, PI, false);
      const lid = new THREE.Mesh(new THREE.PlaneGeometry(w + .6, d + .6), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: 2 })); lid.rotation.x = PI / 2; lid.position.y = h; lid.castShadow = true; this.g.add(lid);
      // light shaft
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial()); sh.visible = false;
    }
    const sd = R.window === 'back' ? V(-.35, 1, -1.35) : V(-1.5, 1, .28); this.sunDir = sd.normalize(); this.sun.position.copy(sd).multiplyScalar(9); const sc = this.sun.shadow.camera, e = Math.hypot(w, d) * .62; Object.assign(sc, { left: -e, right: e, top: e, bottom: -e, near: 2, far: 18 }); sc.updateProjectionMatrix();
    this.key.position.set(w * .06, h - .1, d * .16); this.key.target.position.set(0, 0, 0); this.key.angle = Math.min(1.35, Math.atan(Math.max(w, d) * .62 / h) + .12);
    if (R.town) { this.sunDir = V(-.55, 1, .72).normalize(); Object.assign(sc, { left: -11, right: 11, top: 11, bottom: -11, near: 2, far: 50 }); sc.updateProjectionMatrix(); } else { this.sun.target.position.set(0, 0, 0); this.sun.target.updateMatrixWorld(); }
    this.dust(); this.setNight(this.night);
  }
  skyTex() {
    const n = this.night; return tex(canvas(512, 384, (g, w, h) => {
      const q = g.createLinearGradient(0, 0, 0, h); (n > .5 ? ['#1a1748', '#43307a', '#a0568c'] : ['#59b8e8', '#a9def2', '#ffe9b8']).forEach((c, i) => q.addColorStop(i / 2, c)); g.fillStyle = q; g.fillRect(0, 0, w, h); const r = rnd(5);
      if (n > .5) { g.fillStyle = '#fff4d8'; for (let i = 0; i < 60; i++) g.fillRect(r() * w, r() * h * .6, 2.5, 2.5); g.beginPath(); g.arc(360, 90, 30, 0, 7); g.fill(); } else { g.fillStyle = 'rgba(255,255,255,.92)'; for (const [x, y, s] of [[120, 90, 1], [370, 140, .75]]) for (const [a, b, c] of [[0, 0, 34], [38, 8, 26], [-38, 10, 24], [14, -18, 26]]) { g.beginPath(); g.arc(x + a * s, y + b * s, c * s, 0, 7); g.fill(); } }
      for (const [c, y, s] of n > .5 ? [['#2c2560', 280, 40], ['#1d1945', 325, 30]] : [['#8fc48a', 280, 40], ['#4f9d62', 325, 30]]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * .018 + y) * s * .5 + Math.sin(x * .05) * 6); g.lineTo(w, h); g.fill(); }
    }));
  }
  dust() {
    this.motes?.removeFromParent(); const n = 70, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([(Math.random() - .5) * this.o.w * .9, Math.random() * this.o.h * .85, (Math.random() - .5) * this.o.d * .9], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.motes = new THREE.Points(g, new THREE.PointsMaterial({ map: blobT, color: '#fff0c8', size: .022, transparent: true, opacity: .55, depthWrite: false })); this.motes.raycast = () => { }; this.scene.add(this.motes);
  }
  setNight(n) {
    this.night = n; const L = (a, b) => a + (b - a) * n; this.hemi.intensity = L(this.o?.scan ? 2 : 1.55, .62); this.hemi.color.set('#fff2dc').lerp(new THREE.Color('#8f8cff'), n * .8); this.hemi.groundColor.set('#c99a78').lerp(new THREE.Color('#4b2f62'), n);
    this.sun.intensity = L(7, .9); this.sun.color.set('#ffdca6').lerp(new THREE.Color('#8fb0ff'), n); this.key.intensity = L(17, 9); this.key.color.set('#fff0da').lerp(new THREE.Color('#ffc58a'), n); this.scene.background = new THREE.Color('#f2b84b').lerp(new THREE.Color('#2c1f52'), n); this.scene.environmentIntensity = L(.42, .14); if (this.sky) this.sky.material.map = this.skyTex(); if (this.town) { this.hemi.intensity = L(2.0, .85); this.sun.intensity = L(3.1, .75); this.scene.background.set('#a6def0').lerp(new THREE.Color('#4a3580'), n); this.scene.environmentIntensity = L(.3, .1); this.town.night(n); }
  }
  follow(p) { if (!this.town) return; const q = V(Math.round(p.x), 0, Math.round(p.z)); this.sun.target.position.copy(q); this.sun.target.updateMatrixWorld(); this.sun.position.copy(this.sunDir).multiplyScalar(24).add(q); }
  // walls between the camera and the room step aside but still block sunlight
  cull(cam) { for (const w of this.walls) { const hide = V(cam.x, 0, cam.z).sub(w.c).dot(w.n) < .15; if (w.hide === hide) continue; w.hide = hide; for (const m of w.parts) for (const k of [].concat(m.material)) { k.colorWrite = !hide; k.depthWrite = !hide; } w.g.traverse(m => m.userData.onWall && (m.visible = !hide)); } }
  tick(t, items) {
    const p = this.motes.geometry.attributes.position; for (let i = 0; i < p.count; i++) { p.setY(i, (p.getY(i) + .0006 + Math.sin(t + i) * .0003 + this.o.h) % this.o.h); p.setX(i, p.getX(i) + Math.sin(t * .3 + i * 2) * .0005); } p.needsUpdate = true; this.motes.material.opacity = .55 * (1 - this.night * .7);
    let b = 0; if (this.town) for (const p of this.town.lamps.filter((_, i) => !this.town.lampOff.has(i)).sort((x, y) => x.distanceToSquared(this.focus) - y.distanceToSquared(this.focus)).slice(0, 2)) { this.bulbs[b].position.copy(p); this.bulbs[b++].intensity = this.night * 9; }
    for (const it of items) {
      if (it.a.light && b < 2 && !it.off) { const l = this.bulbs[b++]; l.position.copy(it.g.position); l.position.y += it.a.light * it.scale; l.intensity = .4 + this.night * 7; } it.g.traverse(m => { if (m.userData.glow) m.material.emissiveIntensity = it.off ? 0 : m.userData.glow * (.12 + this.night + (it.on2 ? .5 : 0)); if (m.userData.sway !== undefined) m.rotation.z = Math.sin(t * 1.1 + m.userData.sway) * (.035 + (it.shk || 0) * .22); }); if (it.shk) it.shk = it.shk < .02 ? 0 : it.shk * .94;
      if (it.a.screen && (it.n = (it.n || 0) + 1) % 6 === 0) this.tvFrame(it.a.screen, t, it.ch || 0);
    } for (; b < 2; b++) this.bulbs[b].intensity = 0;
  }
  tvFrame({ cv, t: T }, t, ch = 0) { const g = cv.getContext('2d');
    if (ch === 1) { g.fillStyle = '#2b7fa8'; g.fillRect(0, 0, 256, 144); for (let i = 0; i < 5; i++) { const x = (t * (18 + i * 7) + i * 70) % 320 - 30, y = 26 + i * 22 + Math.sin(t * 2 + i) * 6; g.fillStyle = ['#f2b632', '#ff8fa3', '#e4572e', '#8fe0c0', '#fff6e6'][i]; g.beginPath(); g.ellipse(x, y, 15, 9, 0, 0, 7); g.moveTo(x - 12, y); g.lineTo(x - 25, y - 9); g.lineTo(x - 25, y + 9); g.fill(); g.fillStyle = '#1c1316'; g.beginPath(); g.arc(x + 8, y - 2, 2.2, 0, 7); g.fill(); } g.fillStyle = '#e6cf96'; g.fillRect(0, 130, 256, 14); T.needsUpdate = true; return; }
    if (ch === 2) { g.fillStyle = '#33406b'; g.fillRect(0, 0, 256, 144); g.fillStyle = '#8f8894'; g.beginPath(); g.ellipse(128, 72, 50, 42, 0, 0, 7); g.fill(); for (const s of [-1, 1]) { g.beginPath(); g.arc(128 + s * 38, 34, 15, 0, 7); g.fill(); } g.fillStyle = '#2b2430'; g.beginPath(); g.ellipse(128, 66, 48, 16, 0, 0, 7); g.fill(); for (const s of [-1, 1]) { g.fillStyle = '#fffdf4'; g.beginPath(); g.ellipse(128 + s * 18, 64, 10, 13, 0, 0, 7); g.fill(); g.fillStyle = '#1c1316'; g.beginPath(); g.ellipse(128 + s * 18 + Math.sin(t) * 3, 65, 4, 7, 0, 0, 7); g.fill(); } g.fillStyle = '#5a1420'; g.beginPath(); g.ellipse(128, 94, 9, 2 + Math.abs(Math.sin(t * 9)) * 7, 0, 0, 7); g.fill(); g.fillStyle = '#d8431c'; g.fillRect(0, 118, 256, 26); g.fillStyle = '#fff6e2'; g.font = '700 16px sans-serif'; g.fillText('RACCOON NEWS: TRASH IS GOOD', 256 - (t * 50) % 560, 137); T.needsUpdate = true; return; }
    if (ch === 3) { const w = ['#f2f0e6', '#e8d24a', '#4ac0c8', '#5aa049', '#c04a9a', '#d8431c', '#33406b']; w.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 37, 0, 37, 144); }); g.fillStyle = '#1c1316'; g.beginPath(); g.arc(128, 72, 38, 0, 7); g.fill(); g.fillStyle = '#fff6e2'; g.font = '700 17px sans-serif'; g.textAlign = 'center'; g.fillText('BE RIGHT', 128, 70); g.fillText('BACK', 128, 90); g.textAlign = 'left'; T.needsUpdate = true; return; } g.fillStyle = '#ff8f6b'; g.fillRect(0, 0, 256, 144); g.fillStyle = '#ffd166'; g.beginPath(); g.arc(196, 44, 22, 0, 7); g.fill(); g.fillStyle = '#6a4c93'; for (let i = -1; i < 5; i++) { const x = i * 80 - (t * 26) % 80; g.beginPath(); g.moveTo(x, 104); g.lineTo(x + 40, 54); g.lineTo(x + 80, 104); g.fill(); } g.fillStyle = '#2a9d8f'; g.fillRect(0, 102, 256, 42); const y = 92 - Math.abs(Math.sin(t * 5)) * 24; g.fillStyle = '#fff6e6'; g.beginPath(); g.arc(88, y, 12, 0, 7); g.fill(); g.fillStyle = '#22202a'; g.fillRect(90, y - 5, 4, 5); T.needsUpdate = true; }
}

/* ---------------- walking map ---------------- */
export class Nav {
  constructor() { this.c = .13; }
  rebuild(room, items, r = .17) {
    this.c = room.town ? .22 : .13; const { w, d } = room.o, c = this.c, nx = this.nx = Math.max(4, Math.floor(w / c)), nz = this.nz = Math.max(4, Math.floor(d / c)); this.w = w; this.d = d; const f = this.f = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const [x, z] = this.at(i, j); if (Math.abs(x) > w / 2 - r - .04 || Math.abs(z) > d / 2 - r - .04) { f[i + j * nx] = 1; continue; } if (room.block?.(x, z)) { f[i + j * nx] = 1; continue; } for (const it of items) { if (it.a.flat || it.a.wall || it.a.play || it.on) continue; const s = Math.sin(-it.g.rotation.y), k = Math.cos(-it.g.rotation.y), dx = x - it.g.position.x, dz = z - it.g.position.z, lx = dx * k + dz * s, lz = -dx * s + dz * k; if (Math.abs(lx) < it.w / 2 + r && Math.abs(lz) < it.d / 2 + r) { f[i + j * nx] = 1; break; } } }
  }
  at(i, j) { return [(i + .5) * this.c - this.nx * this.c / 2, (j + .5) * this.c - this.nz * this.c / 2]; }
  cell(x, z) { return [clamp(Math.floor((x + this.nx * this.c / 2) / this.c), 0, this.nx - 1), clamp(Math.floor((z + this.nz * this.c / 2) / this.c), 0, this.nz - 1)]; }
  free(x, z) { const [i, j] = this.cell(x, z); return !this.f[i + j * this.nx]; }
  near(x, z) { const [i, j] = this.cell(x, z); if (!this.f[i + j * this.nx]) return [i, j]; for (let r = 1; r < 24; r++) { let b = null, bd = 1e9; for (let a = -r; a <= r; a++) for (let e = -r; e <= r; e++) { if (Math.max(Math.abs(a), Math.abs(e)) !== r) continue; const p = i + a, q = j + e; if (p < 0 || q < 0 || p >= this.nx || q >= this.nz || this.f[p + q * this.nx]) continue; const D = a * a + e * e; if (D < bd) { bd = D; b = [p, q]; } } if (b) return b; } return [i, j]; }
  clear(a, b) { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (this.c * .46)); for (let i = 1; i <= n; i++) if (!this.free(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false; return true; }
  path(a, b) {
    const [si, sj] = this.near(a.x, a.z), [ti, tj] = this.near(b.x, b.z), n = this.nx * this.nz, G = new Float32Array(n).fill(1e9), from = new Int32Array(n).fill(-1), open = [[0, si + sj * this.nx]], T = ti + tj * this.nx; G[open[0][1]] = 0;
    const push = e => { let i = open.push(e) - 1; while (i) { const p = i - 1 >> 1; if (open[p][0] <= e[0]) break; open[i] = open[p]; i = p; } open[i] = e; }, pop = () => { const r = open[0], e = open.pop(); if (open.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= open.length) break; if (k + 1 < open.length && open[k + 1][0] < open[k][0]) k++; if (open[k][0] >= e[0]) break; open[i] = open[k]; i = k; } open[i] = e; } return r; };
    while (open.length) { const [, u] = pop(); if (u === T) break; const i = u % this.nx, j = u / this.nx | 0; for (let a = -1; a < 2; a++) for (let e = -1; e < 2; e++) { if (!a && !e) continue; const p = i + a, q = j + e; if (p < 0 || q < 0 || p >= this.nx || q >= this.nz) continue; const v = p + q * this.nx; if (this.f[v] || (a && e && (this.f[p + j * this.nx] || this.f[i + q * this.nx]))) continue; const g = G[u] + Math.hypot(a, e); if (g < G[v] - 1e-4) { G[v] = g; from[v] = u; push([g + Math.hypot(p - ti, q - tj), v]); } } }
    let E = T; if (T !== si + sj * this.nx && from[T] < 0) { let bd = 1e9; for (let v = 0; v < n; v++) if (G[v] < 1e9) { const D = Math.hypot(v % this.nx - ti, (v / this.nx | 0) - tj); if (D < bd) { bd = D; E = v; } } } const pts = []; for (let v = E; v >= 0; v = from[v]) { const [x, z] = this.at(v % this.nx, v / this.nx | 0); pts.unshift({ x, z }); } if (E === T && this.free(b.x, b.z)) pts[pts.length - 1] = { x: b.x, z: b.z };
    const out = []; let i = 0, cur = { x: a.x, z: a.z }; while (i < pts.length) { let j = pts.length - 1; while (j > i && !this.clear(cur, pts[j])) j--; out.push(cur = pts[j]); i = j + 1; } return out;
  }
  random() { for (let i = 0; i < 60; i++) { const x = (Math.random() - .5) * this.w, z = (Math.random() - .5) * this.d; if (this.free(x, z)) return { x, z }; } return { x: 0, z: 0 }; }
}
