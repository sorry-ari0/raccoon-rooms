// Scans: cut an item out of its photo, read photos with Claude, and open 3D scan files.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SIZES } from './world.js';

const KINDS = Object.keys(SIZES);
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

export async function readImage(file) {
  const url = URL.createObjectURL(file), img = new Image(); img.src = url; try { await img.decode(); } catch { URL.revokeObjectURL(url); throw new Error('That photo could not be opened. Try a JPG or PNG.'); }
  const k = Math.min(1, 1100 / Math.max(img.naturalWidth, img.naturalHeight)), c = cv(img.naturalWidth * k, img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); return c;
}
export const toBlob = c => new Promise(r => { const k = Math.min(1, 900 / Math.max(c.width, c.height)), d = cv(c.width * k, c.height * k), g = d.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, d.width, d.height); g.drawImage(c, 0, 0, d.width, d.height); d.toBlob(r, 'image/jpeg', .86); });

/* Separate the thing from its background. Colour histograms for "thing" and
   "background" are learned from the photo, then refined a few times. */
export function cutout(src, box = [.08, .06, .92, .96], trim = 0) {
  const k = Math.min(1, 200 / Math.max(src.width, src.height)), w = Math.round(src.width * k), h = Math.round(src.height * k), s = cv(w, h), g = s.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, w, h); const px = g.getImageData(0, 0, w, h).data, n = w * h;
  let m = new Float32Array(n), clear = 0; for (let i = 0; i < n; i++) if (px[i * 4 + 3] < 40) clear++;
  if (clear > n * .04) for (let i = 0; i < n; i++) m[i] = px[i * 4 + 3] > 128 ? 1 : 0; // already cut out
  else {
    const B = 12, bin = new Uint16Array(n), [x0, y0, x1, y1] = [box[0] * w, box[1] * h, box[2] * w, box[3] * h], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, prior = new Float32Array(n);
    for (let j = 0, i = 0; j < h; j++) for (let q = 0; q < w; q++, i++) { bin[i] = Math.min(B - 1, px[i * 4] * B >> 8) * B * B + Math.min(B - 1, px[i * 4 + 1] * B >> 8) * B + Math.min(B - 1, px[i * 4 + 2] * B >> 8); const out = q < x0 || q > x1 || j < y0 || j > y1, e = Math.hypot((q - cx) / rx, (j - cy) / ry); prior[i] = out ? .02 : e < .5 ? .72 : e < .95 ? .55 : .36; m[i] = out ? 0 : e < .62 ? 1 : .5; }
    for (let it = 0; it < 6; it++) {
      const F = new Float32Array(B ** 3), K = new Float32Array(B ** 3); let sf = 0, sk = 0; for (let i = 0; i < n; i++) { const a = m[i]; F[bin[i]] += a; K[bin[i]] += 1 - a; sf += a; sk += 1 - a; } const sm = H => { const O = new Float32Array(H.length); for (let i = 0; i < H.length; i++) { const v = H[i]; if (!v) continue; O[i] += v; for (const d of [1, B, B * B]) { if (i + d < H.length) O[i + d] += v * .28; if (i >= d) O[i - d] += v * .28; } } return O; }; const f = sm(F), b = sm(K);
      for (let i = 0; i < n; i++) { const a = (f[bin[i]] / (sf + 1) + 1e-6) * prior[i], c = (b[bin[i]] / (sk + 1) + 1e-6) * (1 - prior[i]); m[i] = a / (a + c * (1 + trim)); } m = blur(m, w, h, 2); for (let i = 0; i < n; i++) m[i] = Math.min(1, Math.max(0, (m[i] - .5) * 2.4 + .5));
    }
  }
  const lab = new Int32Array(n), sizes = [0]; for (let i = 0; i < n; i++) { if (m[i] < .5 || lab[i]) continue; const st = [i], id = sizes.length; let c = 0; lab[i] = id; while (st.length) { const u = st.pop(), q = u % w; c++; for (const v of [q ? u - 1 : -1, q < w - 1 ? u + 1 : -1, u - w, u + w]) if (v >= 0 && v < n && !lab[v] && m[v] >= .5) { lab[v] = id; st.push(v); } } sizes.push(c); }
  const best = sizes.indexOf(Math.max(...sizes)), keep = new Uint8Array(n); if (sizes[best] < n * .008) return null; for (let i = 0; i < n; i++) keep[i] = lab[i] && sizes[lab[i]] > sizes[best] * .12 ? 1 : 0;
  const out = new Uint8Array(n), st = []; for (let q = 0; q < w; q++) st.push(q, n - 1 - q); for (let j = 0; j < h; j++) st.push(j * w, j * w + w - 1); while (st.length) { const u = st.pop(); if (u < 0 || u >= n || out[u] || keep[u]) continue; out[u] = 1; const q = u % w; if (q) st.push(u - 1); if (q < w - 1) st.push(u + 1); st.push(u - w, u + w); }
  let holes = 0; for (let i = 0; i < n; i++) if (!keep[i] && !out[i]) holes++; const fill = holes < n * .2; let a0 = w, a1 = 0, b0 = h, b1 = 0; const M = new Float32Array(n); for (let i = 0; i < n; i++) if (keep[i] || (fill && !out[i])) { M[i] = 1; const q = i % w, j = i / w | 0; a0 = Math.min(a0, q); a1 = Math.max(a1, q); b0 = Math.min(b0, j); b1 = Math.max(b1, j); }
  const soft = blur(M, w, h, 1), mc = cv(w, h), mg = mc.getContext('2d'), md = mg.createImageData(w, h); for (let i = 0; i < n; i++) md.data[i * 4 + 3] = Math.max(0, Math.min(255, (soft[i] - .42) * 480)); mg.putImageData(md, 0, 0);
  a0 = Math.max(0, a0 - 2); b0 = Math.max(0, b0 - 2); a1 = Math.min(w, a1 + 3); b1 = Math.min(h, b1 + 3); const W = (a1 - a0) / k, H = (b1 - b0) / k, z = Math.min(1, 560 / Math.max(W, H)), o = cv(W * z, H * z), og = o.getContext('2d'); og.imageSmoothingQuality = 'high'; og.drawImage(mc, a0, b0, a1 - a0, b1 - b0, 0, 0, o.width, o.height); og.globalCompositeOperation = 'source-in'; og.drawImage(src, a0 / k, b0 / k, W, H, 0, 0, o.width, o.height);
  const r = 76 / Math.max(o.width, o.height), mw = Math.max(8, Math.round(o.width * r)), mh = Math.max(8, Math.round(o.height * r)), gc = cv(mw, mh), gg = gc.getContext('2d', { willReadFrequently: true }); gg.drawImage(o, 0, 0, mw, mh); const gd = gg.getImageData(0, 0, mw, mh).data, mask = new Uint8Array(mw * mh); for (let i = 0; i < mask.length; i++) mask[i] = gd[i * 4 + 3] > 90 ? 1 : 0;
  return { url: o.toDataURL('image/webp', .88), mask, mw, mh, aspect: o.width / o.height, colors: palette(gd, true) };
}
function blur(a, w, h, r) { const t = new Float32Array(a.length), o = new Float32Array(a.length); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) if (i + k >= 0 && i + k < w) { s += a[j * w + i + k]; c++; } t[j * w + i] = s / c; } for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) if (j + k >= 0 && j + k < h) { s += t[(j + k) * w + i]; c++; } o[j * w + i] = s / c; } return o; }
function palette(d, alpha) { // two strongest distinct colours
  const H = {}; for (let i = 0; i < d.length; i += 4) { if (alpha && d[i + 3] < 128) continue; const k = (d[i] >> 5) * 64 + (d[i + 1] >> 5) * 8 + (d[i + 2] >> 5), e = H[k] ||= [0, 0, 0, 0]; e[0]++; e[1] += d[i]; e[2] += d[i + 1]; e[3] += d[i + 2]; }
  const L = Object.values(H).sort((a, b) => b[0] - a[0]).map(e => [e[1] / e[0], e[2] / e[0], e[3] / e[0]]), hex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''); if (!L.length) return ['#c98d55', '#fff0d8']; const b = L.find(c => Math.hypot(c[0] - L[0][0], c[1] - L[0][1], c[2] - L[0][2]) > 90) || L[1] || L[0]; return [hex(L[0]), hex(b)];
}
export function roomColors(c) { const s = cv(60, 60), g = s.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, 60, 60); return { wall: palette(g.getImageData(0, 4, 60, 22).data)[0], floor: palette(g.getImageData(0, 48, 60, 12).data)[0] }; }

/* ---------------- Claude reads the photo ---------------- */
let sampler; const getSampler = () => sampler ||= Promise.race([(async () => { const s = await window.claude?.use?.('sample'); if (!s) return null; try { return (await s.limits()).images ? s : null; } catch { return null; } })(), new Promise(r => setTimeout(r, 9000, null))]).then(s => { if (!s) sampler = null; return s; });
export const canRead = async () => !!(await getSampler());
const num = (v, a, b, d) => Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d, hex = (v, d) => /^#[0-9a-f]{6}$/i.test(v) ? v : d, str = (v, d) => typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : d;
export async function readItem(blobs, signal) {
  const s = await getSampler(); if (!s) return null;
  const r = await s.json(`These photos show one real object someone owns (first photo is the main one). Rebuild it as a small 3D model out of simple shapes, for a cute life-sim game where raccoons use it.
Reply with JSON only:
{"name": short name with its colour or style, "kind": one of ${KINDS.join('|')} (use "decor" for anything else), "w","h","d": real size in metres (width, height, depth), "seat": height in metres of the surface you sit or lie on, if any, "c","c2": main and second colour as #rrggbb, "price": fair secondhand price in whole US dollars, "box": [left, top, right, bottom] of the object in the first photo as fractions 0 to 1,
"parts": 10 to 36 shapes: {"shape": "box"|"soft"|"cylinder"|"cone"|"sphere"|"torus"|"capsule", "pos": [x,y,z] centre, "size": [x,y,z] full size, "rot": [x,y,z] degrees, "color": "#rrggbb", "rough": 0 to 1, "metal": true if metal, "glow": true if it is a light, "top": for cone, top radius divided by bottom radius}}
Space: metres, y is up, the floor is y=0, the object is centred on x=0 z=0, its front faces +z, its own right as seen from the front is +x. Cylinder, cone and capsule stand along y before rotation. Torus lies in the x-y plane. "soft" is a cushion-like rounded box. Match the real proportions and colours closely, include legs, cushions, handles, knobs and trim, and make parts touch or overlap so nothing floats.`, { images: blobs.slice(0, (await s.limits()).images.maxCount || 1), modelTier: 'complex', signal });
  if (!r || typeof r !== 'object') return null; const kind = KINDS.includes(r.kind) ? r.kind : 'decor', S = SIZES[kind];
  return { name: str(r.name, 'Mystery find'), kind, w: num(r.w, .05, 3.2, S[0]), h: num(r.h, .02, 2.4, S[1]), d: num(r.d, .02, 2.6, S[2]), seat: num(r.seat, .1, 1.1, null), c: hex(r.c, '#c98d55'), c2: hex(r.c2, '#fff0d8'), price: num(r.price, 0, 99999, null), box: Array.isArray(r.box) && r.box.length === 4 && r.box.every(v => +v >= 0 && +v <= 1) && r.box[2] - r.box[0] > .05 && r.box[3] - r.box[1] > .05 ? r.box.map(Number) : null, parts: Array.isArray(r.parts) ? r.parts.filter(p => p && Array.isArray(p.pos) && Array.isArray(p.size)) : [] };
}
export async function readRoom(blobs, signal) {
  const s = await getSampler(); if (!s) return null;
  const r = await s.json(`These photos show one real room. Rebuild it as a simple room for a cute life-sim game.
Reply with JSON only: {"w": room width in metres (left to right), "d": depth in metres (towards the far wall), "h": ceiling height, "wall": wall colour #rrggbb, "floor": floor colour #rrggbb, "floorType": "wood"|"carpet"|"tile", "window": "left"|"back" (which side the light comes from), "items": up to 16 of {"kind": one of ${KINDS.join('|')}, "name": short name, "w","h","d": metres, "c","c2": main and second colour #rrggbb, "x","z": centre of the item in metres, "y": height of the lower edge for wall art, "ry": degrees it is turned}}
Space: the room is centred on x=0 z=0. The far wall is z=-d/2, the left wall is x=-w/2. ry 0 faces the camera (+z), 90 faces right (+x), -90 faces left. Put furniture that stands against a wall right against it. Keep items inside the room and not overlapping, and leave open floor to walk on. Leave out people and personal details.`, { images: blobs.slice(0, (await s.limits()).images.maxCount || 1), modelTier: 'complex', signal });
  if (!r || typeof r !== 'object') return null; const w = num(r.w, 2.6, 8, 4.6), d = num(r.d, 2.6, 8, 4.2);
  return { room: { w, d, h: num(r.h, 2.2, 3.4, 2.6), wall: hex(r.wall, '#3f8f8a'), floor: hex(r.floor, '#c98d55'), floorType: ['wood', 'carpet', 'tile'].includes(r.floorType) ? r.floorType : 'wood', window: r.window === 'back' ? 'back' : 'left' }, items: (Array.isArray(r.items) ? r.items : []).slice(0, 16).filter(i => i && KINDS.includes(i.kind)).map(i => { const S = SIZES[i.kind], ry = num(i.ry, -360, 360, 0) * Math.PI / 180, iw = num(i.w, .1, w - .2, S[0]), id = num(i.d, .02, d - .2, S[2]), c = Math.abs(Math.cos(ry)), n = Math.abs(Math.sin(ry)), ex = (iw * c + id * n) / 2, ez = (iw * n + id * c) / 2; return { kind: i.kind, name: str(i.name, undefined), w: iw, h: num(i.h, .02, 2.3, S[1]), d: id, c: hex(i.c, '#c98d55'), c2: hex(i.c2, '#fff0d8'), ry, x: num(i.x, -w / 2 + ex, w / 2 - ex, 0), z: num(i.z, -d / 2 + ez, d / 2 - ez, 0), y: i.kind === 'art' ? num(i.y, .6, 1.7, 1.25) : 0 }; }) };
}

/* ---------------- real 3D scans (.glb) ---------------- */
export async function loadGLB(buf) {
  const keep = window.createImageBitmap; let p; window.createImageBitmap = undefined; // read textures as plain images
  try { p = new Promise((ok, no) => new GLTFLoader().parse(buf.slice(0), '', g => ok(g.scene), no)); } finally { window.createImageBitmap = keep; } return p;
}
export function fitItem(o) { const g = new THREE.Group(), b = new THREE.Box3().setFromObject(o), s = b.getSize(new THREE.Vector3()), m = Math.max(s.x, s.y, s.z), k = m > 300 ? .001 : m > 30 ? .01 : m < .03 ? .5 / m : 1, c = b.getCenter(new THREE.Vector3()); o.position.sub(new THREE.Vector3(c.x, b.min.y, c.z)); g.add(o); g.scale.setScalar(k); g.traverse(x => { if (x.isMesh) x.castShadow = x.receiveShadow = true; }); return { g, w: s.x * k, h: s.y * k, d: s.z * k }; }
export function fitRoom(o) {
  const { g, w, h, d } = fitItem(o), B = .13, nx = Math.ceil(w / B), nz = Math.ceil(d / B), F = new Uint8Array(nx * nz), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); g.updateMatrixWorld(true); const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), Math.min(2.25, h * .86));
  g.traverse(m => { if (!m.isMesh) return; for (const k of [].concat(m.material)) { k.side = THREE.FrontSide; if (h > 1.9) k.clippingPlanes = [clip]; } const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count; for (let i = 0; i < n; i += 3) { const v = q => ix ? ix.getX(q) : q; a.fromBufferAttribute(p, v(i)).applyMatrix4(m.matrixWorld); b.fromBufferAttribute(p, v(i + 1)).applyMatrix4(m.matrixWorld).sub(a); c.fromBufferAttribute(p, v(i + 2)).applyMatrix4(m.matrixWorld).sub(a); const s = Math.min(60, Math.ceil(Math.max(b.length(), c.length()) / .1)); for (let x = 0; x <= s; x++) for (let y = 0; y <= s - x; y++) { const u = x / s, t = y / s, Y = a.y + b.y * u + c.y * t; if (Y < .16 || Y > 1) continue; const X = Math.floor((a.x + b.x * u + c.x * t + w / 2) / B), Z = Math.floor((a.z + b.z * u + c.z * t + d / 2) / B); if (X >= 0 && Z >= 0 && X < nx && Z < nz) F[X + Z * nx] = 1; } } });
  return { scan: g, w, h: Math.min(h, 2.6), d, block: (x, z) => { for (const [i, j] of [[0, 0], [.13, 0], [-.13, 0], [0, .13], [0, -.13]]) { const X = Math.floor((x + i + w / 2) / B), Z = Math.floor((z + j + d / 2) / B); if (X < 0 || Z < 0 || X >= nx || Z >= nz || F[X + Z * nx]) return true; } return false; } };
}

/* A made-up photo, so the scanner can be tried without one. */
export function samplePhoto() {
  const c = cv(900, 760), g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 760); q.addColorStop(0, '#e9e2d6'); q.addColorStop(.68, '#dcd2c1'); q.addColorStop(.69, '#b99b78'); q.addColorStop(1, '#a98a66'); g.fillStyle = q; g.fillRect(0, 0, 900, 760); const rr = (x, y, w, h, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  g.fillStyle = 'rgba(60,35,20,.3)'; g.beginPath(); g.ellipse(450, 612, 300, 26, 0, 0, 7); g.fill(); g.strokeStyle = '#3a3037'; g.lineWidth = 20; g.beginPath(); g.roundRect(290, 130, 320, 150, 40); g.stroke(); let b = g.createLinearGradient(0, 220, 0, 610); b.addColorStop(0, '#ef5a49'); b.addColorStop(1, '#b8322c'); rr(160, 220, 580, 390, 38, b); rr(182, 242, 536, 346, 26, '#f3dfbf'); rr(200, 260, 500, 86, 14, '#3a3037'); g.fillStyle = '#f2b632'; g.font = '700 34px sans-serif'; g.fillText('88  92  96  100  104  108', 224, 316); g.fillStyle = '#ef5a49'; g.fillRect(478, 268, 6, 70);
  for (const x of [312, 588]) { for (const [r, f] of [[104, '#3a3037'], [90, '#8d8480'], [78, '#4b4148'], [34, '#c9beb0'], [18, '#6d6466']]) { g.fillStyle = f; g.beginPath(); g.arc(x, 466, r, 0, 7); g.fill(); } g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 3; for (let r = 42; r < 76; r += 9) { g.beginPath(); g.arc(x, 466, r, 0, 7); g.stroke(); } } rr(418, 390, 64, 150, 10, '#b8322c'); for (let i = 0; i < 4; i++) rr(428, 402 + i * 33, 44, 23, 6, ['#f2b632', '#fff6e6', '#19a7a0', '#fff6e6'][i]); return c;
}
