// Turning a description of a thing into a thing in the room.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { PEN } from './raccoon.js';
import { KIT, SIZES, KIND_NAMES, buildParts, blob } from './world.js';

let nextId = 1;
export function makeItem(spec) {
  const kind = KIT[spec.kind] ? spec.kind : 'decor', S = SIZES[kind];
  const it = { name: KIND_NAMES[kind], c: '#e4572e', c2: '#fff0d8', price: null, tag: false, x: 0, z: 0, y: 0, ry: 0, ...spec, kind, id: nextId++, scale: 1 };
  it.w = +spec.w || S[0]; it.h = +spec.h || S[1]; it.d = +spec.d || S[2]; it.g = new THREE.Group(); it.body = new THREE.Group(); it.g.add(it.body); it.g.userData.item = it; it.users = {};
  if (it.puff) { // a photo puffed up into a soft 3D shape
    it.body.add(puffMesh(it)); const ref = KIT[kind](new THREE.Group(), it.w, it.h, it.d, it.c, it.c2); it.a = { look: 1 };
    if (ref.wall) it.a.wall = 1; if (ref.flat) it.a.flat = 1; if (ref.dance) it.a.dance = 1; if (ref.snack) it.a.snack = 1;
    if (it.a.flat) { it.body.rotation.x = -Math.PI / 2; it.body.position.set(0, .012, it.h / 2); [it.fw, it.fd] = [it.w, it.h]; }
  } else if (it.parts?.length && !['tv', 'toy', 'art', 'rug'].includes(kind)) {
    const b = buildParts(it.body, it.parts), sz = b.getSize(new THREE.Vector3()); it.w = sz.x; it.h = sz.y; it.d = sz.z; it.body.children.forEach(m => { m.position.x -= (b.min.x + b.max.x) / 2; m.position.z -= (b.min.z + b.max.z) / 2; });
    const ref = KIT[kind](new THREE.Group(), it.w, it.h, it.d, it.c, it.c2), sh = +it.seat || (kind === 'bed' ? .42 : it.h * .5); it.a = { ...ref, lid: null, ball: null, screen: null, player: null };
    if (it.a.seats) it.a.seats = ref.seats.map(s => [s[0], sh, s[2]]); if (it.a.bed) it.a.bed = [ref.bed[0], sh, ref.bed[2], ref.bed[3]]; if (it.a.top) it.a.top = it.h;
  } else if (it.mesh) {
    it.body.add(scanMesh(it.mesh, it.w, it.h, it.d)); it.a = { ...KIT[kind](new THREE.Group(), it.w, it.h, it.d, it.c, it.c2), lid: null, ball: null, screen: null }; if (it.a.top) it.a.top = it.h;
  } else if (it.glb) {
    it.body.add(it.glb); it.a = { ...KIT[kind](new THREE.Group(), it.w, it.h, it.d, it.c, it.c2), lid: null, ball: null, screen: null }; if (it.a.top) it.a.top = it.h;
  } else it.a = KIT[kind](it.body, it.w, it.h, it.d, it.c, it.c2, it.photoTex);
  inkItem(it); if (it.fw) { it.w = it.fw; it.d = it.fd; }
  if (!it.a.wall && !it.a.flat) it.g.add(it.blob = blob(it.w * 1.35 + .1, it.d * 1.35 + .1, .5));
  it.g.traverse(m => { if (m.isMesh && !m.userData.blob) m.userData.item = it; }); place(it, it.x, it.z, it.ry, it.y); return it;
}
// One ink shell around everything that stands still, one each for what moves.
function inkItem(it) {
  if (it.puff || it.glb || it.mesh) return; const line = PEN.line(1), L = [], body = it.body; body.updateMatrixWorld(true); const inv = body.matrixWorld.clone().invert(), moves = m => { for (let o = m; o && o !== body; o = o.parent) if (o === it.a.lid || o === it.a.ball || o.userData.spin || o.userData.pulse || o.userData.beat) return true; return false; }, todo = [];
  body.traverse(m => { if (!m.isMesh || m.userData.sway !== undefined || m.geometry.type === 'PlaneGeometry' || m.geometry.type === 'ShapeGeometry') return; todo.push(m); });
  for (const m of todo) { if (moves(m)) { PEN.lined(m); continue; } const b = m.geometry.userData.box; let g = b ? new RoundedBoxGeometry(b[0], b[1], b[2], 1, b[3] * .8) : m.geometry; g = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); g.applyMatrix4(inv.clone().multiply(m.matrixWorld)); L.push(g); }
  if (!L.length) return; const g = mergeVertices(mergeGeometries(L), .0008); g.computeVertexNormals(); const o = new THREE.Mesh(g, line); o.raycast = () => { }; body.add(o);
}
export function place(it, x, z, ry = it.g.rotation.y, y = it.y) { it.x = x; it.z = z; it.ry = ry; it.y = y; it.g.position.set(x, it.a.wall ? (y || 1.25) : y, z); it.g.rotation.y = ry; }
export const toWorld = (it, x, y, z) => new THREE.Vector3(x, y, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), it.g.rotation.y).add(it.g.position);

// Inflate a cut-out photo: height comes from the distance to the outline.
// a model carved out of camera frames: positions are 0..1 of its box, colors per corner
export function scanMesh(m, w, h, d) { const g = new THREE.BufferGeometry(), n = m.p.length / 3, p = new Float32Array(n * 3), c = new Float32Array(n * 3), k = new THREE.Color(); for (let i = 0; i < n; i++) { p[i * 3] = (m.p[i * 3] / 65535 - .5) * w; p[i * 3 + 1] = m.p[i * 3 + 1] / 65535 * h; p[i * 3 + 2] = (m.p[i * 3 + 2] / 65535 - .5) * d; k.setRGB(m.c[i * 3] / 255, m.c[i * 3 + 1] / 255, m.c[i * 3 + 2] / 255, THREE.SRGBColorSpace); c.set([k.r, k.g, k.b], i * 3); } g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(m.i), 1)); g.computeVertexNormals(); PEN.line(1.1); const o = PEN.lined(new THREE.Mesh(g, PEN.paint('#fff', { vc: 1 }))); o.castShadow = o.receiveShadow = true; return o; }
export function puffMesh(it) {
  const { mask, mw, mh, url } = it.puff, W = it.w, H = it.h, T = Math.min(it.d, Math.min(W, H) * .9) / 2, n = mw * mh, D = new Float32Array(n).fill(1e3), id = (i, j) => i + j * mw;
  const inside = (i, j) => i >= 0 && j >= 0 && i < mw && j < mh && mask[id(i, j)];
  for (let p = 0; p < 2; p++) { // two-pass distance transform
    const js = p ? [...Array(mh).keys()].reverse() : [...Array(mh).keys()], is = p ? [...Array(mw).keys()].reverse() : [...Array(mw).keys()], s = p ? 1 : -1;
    for (const j of js) for (const i of is) { if (!mask[id(i, j)]) { D[id(i, j)] = 0; continue; } const g = (a, b) => inside(a, b) ? D[id(a, b)] : 0; D[id(i, j)] = Math.min(D[id(i, j)], g(i + s, j) + 1, g(i, j + s) + 1, g(i + s, j + s) + 1.41, g(i - s, j + s) + 1.41); }
  }
  let mx = 1; for (const v of D) if (v < 900) mx = Math.max(mx, v); const R = Math.min(mx, Math.min(mw, mh) * .3); let Z = new Float32Array(n); for (let k = 0; k < n; k++) { const u = Math.min(1, D[k] / R); Z[k] = D[k] ? Math.sqrt(1 - (1 - u) ** 2) : 0; }
  for (let s = 0; s < 3; s++) { const Q = Z.slice(); for (let j = 1; j < mh - 1; j++) for (let i = 1; i < mw - 1; i++) if (mask[id(i, j)]) Z[id(i, j)] = (Q[id(i, j)] * 2 + Q[id(i + 1, j)] + Q[id(i - 1, j)] + Q[id(i, j + 1)] + Q[id(i, j - 1)]) / 6; }
  const pos = [], uv = [], idx = [], at = s => (i, j) => { const k = Math.min(n - 1, id(Math.min(mw - 1, i), Math.min(mh - 1, j))); return [(i / (mw - 1) - .5) * W, (1 - j / (mh - 1)) * H, s * (Z[k] * T + .002)]; };
  for (const s of [1, -1]) { const f = at(s), map = {}; const v = (i, j) => map[id(i, j)] ??= (pos.push(...f(i, j)), uv.push(i / (mw - 1), 1 - j / (mh - 1)), pos.length / 3 - 1); for (let j = 0; j < mh - 1; j++) for (let i = 0; i < mw - 1; i++) { if (!(inside(i, j) || inside(i + 1, j) || inside(i, j + 1) || inside(i + 1, j + 1))) continue; const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1); s > 0 ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const t = new THREE.TextureLoader().load(url); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, alphaTest: .5, roughness: .75 })); m.castShadow = m.receiveShadow = true;
  if (it.kind === 'art') m.position.z = T * .2; return m;
}
