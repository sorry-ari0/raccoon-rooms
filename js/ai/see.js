// Finds the main thing in a photo, on this device. A small network (U²-Net-p) run with TensorFlow.js.
const TF = './vendor/tf.min.js', bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const N = 256; let ready = null; export const speed = { ms: 0 };
export function load() { return ready ||= boot().catch(e => { console.warn('scan ai off', e); return null; }); }
async function boot() {
  if (window.__see) return async c => { const t = performance.now(), d = await window.__see(c); speed.ms = performance.now() - t; return d; }; // tests bring their own
  const [net] = await Promise.all([import('./net.js'), window.tf ? 0 : new Promise((ok, no) => { const s = document.createElement('script'); s.src = TF; s.onload = ok; s.onerror = () => no(new Error('could not load')); document.head.append(s); })]);
  const tf = window.tf; tf.env().set('WEBGL_DELETE_TEXTURE_THRESHOLD', 48e6); await tf.ready(); const W = new Int16Array(bytes(net.WEIGHTS).buffer), Q = new Float32Array(bytes(net.SCALE).buffer), last = []; let q = 0;
  const ops = net.OPS.map((o, i) => { for (const k of [].concat(o[1])) last[k] = i; if (o[0] !== 'c') return o; const [, a, sh, dil, pad, off] = o, n = sh[3], size = sh[0] * sh[1] * sh[2] * n, v = new Float32Array(size), sc = Q.subarray(q, q + n), b = Q.slice(q + n, q + 2 * n); q += 2 * n; for (let k = 0; k < size; k++) v[k] = W[off + k] * sc[k % n]; return ['c', a, tf.tensor4d(v, sh), tf.tensor1d(b), dil, pad]; });
  const run = src => tf.tidy(() => {
    let x = tf.image.resizeBilinear(tf.browser.fromPixels(src).toFloat(), [N, N], false, true); x = x.div(255).sub([.485, .456, .406]).div([.229, .224, .225]).expandDims(0); const T = [x];
    ops.forEach((o, i) => { const [k, a] = o, A = Array.isArray(a) ? a.map(j => T[j]) : T[a]; T.push(k === 'c' ? tf.conv2d(A, o[2], 1, o[5] ? 'same' : 'valid', 'NHWC', o[4]).add(o[3]) : k === 'r' ? tf.relu(A) : k === 'p' ? tf.maxPool(A, 2, 2, 'same') : k === 'u' ? tf.image.resizeBilinear(A, o[2].map(v => v * N / 320), false, true) : k === 'k' ? tf.concat(A, 3) : k === 'a' ? tf.addN(A) : tf.sigmoid(A)); for (const j of [].concat(a)) if (last[j] === i) { T[j].dispose(); T[j] = null; } });
    return T[T.length - 1].squeeze();
  });
  const see = async c => { const t = performance.now(), y = run(c), d = await y.data(); y.dispose(); speed.ms = performance.now() - t; return d; };
  { const c = document.createElement('canvas'); c.width = c.height = 32; c.getContext('2d').fillRect(8, 8, 9, 9); await see(c); } return see;
}
/* A clean outline: { M, w, h, box, sure, cut } or null when nothing stands out.
   `cut` says the thing runs out of the picture, `sure` how clear-cut the outline is. */
export async function outline(src, max = 288) {
  const see = await load(); if (!see) return null; const d = await see(src), k = max / Math.max(src.width, src.height), w = Math.round(src.width * k), h = Math.round(src.height * k), n = w * h, P = new Float32Array(n); let hi = 0; for (const v of d) if (v > hi) hi = v; if (hi < .5) return null;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = Math.min(N - 1.001, Math.max(0, (i + .5) / w * N - .5)), y = Math.min(N - 1.001, Math.max(0, (j + .5) / h * N - .5)), a = x | 0, b = y | 0, u = x - a, v = y - b, q = a + b * N; P[i + j * w] = (d[q] * (1 - u) + d[q + 1] * u) * (1 - v) + (d[q + N] * (1 - u) + d[q + N + 1] * u) * v; }
  return shape(P, w, h);
}
export function shape(P, w, h) {
  const n = w * h, lab = new Int32Array(n), S = [null]; // the piece that is big and near the middle is the thing
  for (let s = 0; s < n; s++) { if (P[s] < .5 || lab[s]) continue; const id = S.length, st = [s], o = { c: 0, v: 0, m: 0 }; lab[s] = id; while (st.length) { const u = st.pop(), x = u % w, y = u / w | 0; o.c++; o.v += P[u]; o.m += Math.max(.05, 1 - Math.hypot((x / w - .5) * 2, (y / h - .5) * 2)); for (const v of [x ? u - 1 : -1, x < w - 1 ? u + 1 : -1, u - w, u + w]) if (v >= 0 && v < n && !lab[v] && P[v] >= .5) { lab[v] = id; st.push(v); } } S.push(o); }
  let b = 0; for (let i = 1; i < S.length; i++) if (!b || S[i].m > S[b].m) b = i; if (!b || S[b].c < n * .008) return null; const M = new Float32Array(n), box = [w, h, 0, 0]; let soft = 0, edge = 0; for (let i = 0; i < n; i++) { if (P[i] > .15 && P[i] < .85) soft++; if (lab[i] !== b) continue; M[i] = 1; const x = i % w, y = i / w | 0; if (x < 2 || y < 2 || x > w - 3 || y > h - 3) edge++; box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
  return { M, P, w, h, box, cut: edge > (w + h) * .03, sure: Math.max(0, 1 - soft / S[b].c), area: S[b].c / n };
}

/* All the photos together know more than one. What is background in some photos is background in the rest,
   even where it touches the thing; and the thing's own colours turn up in the middle every time. */
export function together(shots, rounds = 2) {
  const L = shots.filter(s => s.m), B = 14; if (L.length < 4) return shots; for (const s of L) { const { w, h } = s.m, t = document.createElement('canvas'); t.width = w; t.height = h; const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(s.c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, b = s.bin = new Uint16Array(w * h); for (let i = 0; i < b.length; i++) b[i] = (d[i * 4] * B >> 8) * B * B + (d[i * 4 + 1] * B >> 8) * B + (d[i * 4 + 2] * B >> 8); s.p0 = s.m.P; }
  const soft = H => { const o = new Float32Array(H.length); for (let i = 0; i < H.length; i++) if (H[i]) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const x = (i / B / B | 0) + a, y = (i / B | 0) % B + b, z = i % B + c; if (x >= 0 && y >= 0 && z >= 0 && x < B && y < B && z < B) o[x * B * B + y * B + z] += H[i] * (a || b || c ? .12 : 1); } return o; };
  for (let r = 0; r < rounds; r++) {
    let F = new Float32Array(B ** 3), K = new Float32Array(B ** 3), sf = 0, sk = 0; for (const s of L) { const { M, w, h } = s.m, one = 1 / M.length; for (let i = 0; i < M.length; i++) { const x = (i % w / w - .5) * 2, y = ((i / w | 0) / h - .5) * 2, e = Math.exp(-(x * x * 5 + y * y * 3)); if (M[i]) { F[s.bin[i]] += e * one; sf += e * one; } else { K[s.bin[i]] += one; sk += one; } } } F = soft(F); K = soft(K); const R = new Float32Array(B ** 3); for (let i = 0; i < R.length; i++) R[i] = Math.max(-4.5, Math.min(4.5, Math.log((F[i] / sf + 2e-5) / (K[i] / sk + 2e-5))));
    for (const s of L) { const { w, h } = s.m, P = new Float32Array(w * h), q = s.p0; for (let i = 0; i < P.length; i++) { const p = Math.min(.92, Math.max(.06, q[i])); P[i] = Math.log(p / (1 - p)) + R[s.bin[i]] * .85; } const Q = new Float32Array(P.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let a = 0, n = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const k = i || j ? 1 : 3; a += P[X + Y * w] * k; n += k; } Q[x + y * w] = 1 / (1 + Math.exp(-a / n)); } const m = shape(Q, w, h), a = s.m0 ||= s.m; s.m = m && m.area < a.area * 1.7 && m.area > a.area * .4 && !(m.cut && !a.cut) ? m : a; }
  } return shots;
}
