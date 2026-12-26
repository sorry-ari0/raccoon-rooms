/* Keeping people's progress: on the device at once, and in their Claude account where that is possible.
   Three layers, because phones close apps without warning:
   1. IndexedDB holds everything, written straight after each change.
   2. A small copy of the hard-won things (caps, fights, friendships) goes to localStorage in the same instant.
   3. If the page knows who you are, a copy goes to your own private space, so another device can pick it up. */
const NAME = 'raccoon-room', LITE = ['caps', 'got', 'seen', 'wins', 'love', 'bought', 'gifts'];
let conn = null; const open = () => conn ||= new Promise((ok, no) => { const r = indexedDB.open(NAME, 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => { r.result.onclose = r.result.onversionchange = () => { conn = null; }; ok(r.result); }; r.onerror = () => { conn = null; no(r.error); }; });
export class Keep {
  constructor(collect, tell) { this.collect = collect; this.tell = tell; this.t = 0; this.last = this.wrote = 0; this.on = false; this.dirty = false; this.cloud = null; for (const [e, on] of [['pagehide', window], ['freeze', document], ['visibilitychange', document]]) on.addEventListener(e, () => { if (e !== 'visibilitychange' || document.hidden) this.flush(true); }); }
  static async read() { // whichever copy is newer wins, field by field for the small one
    let full = null, lite = null; try { const d = await open(); full = await new Promise((ok, no) => { const r = d.transaction('s').objectStore('s').get('room'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); } catch { } try { lite = JSON.parse(localStorage.getItem(NAME)); } catch { }
    if (full && lite && lite.t > (full.t || 0)) for (const k of LITE) if (lite[k] !== undefined) full[k] = lite[k]; return full || (lite ? { v: 2, ...lite } : null);
  }
  save() { if (!this.on) return; this.dirty = true; this.lite(); clearTimeout(this.wait); this.wait = setTimeout(() => this.flush(), Date.now() - this.wrote > 250 ? 0 : 250); }
  lite() { try { const d = this.collect(true); d.t = Date.now(); localStorage.setItem(NAME, JSON.stringify(d)); } catch { } }
  async flush(now) {
    if (!this.dirty || !this.on) return; clearTimeout(this.wait); this.dirty = false; this.wrote = Date.now(); const v = this.collect(); v.t = this.last = Date.now(); if (now) this.lite();
    try { const d = await open(); await new Promise((ok, no) => { const x = d.transaction('s', 'readwrite'); x.objectStore('s').put(v, 'room'); x.oncomplete = ok; x.onerror = x.onabort = () => no(x.error); x.commit?.(); }); this.bad = 0; if (!this.asked) { this.asked = 1; navigator.storage?.persist?.().catch(() => { }); } }
    catch (e) { this.dirty = true; conn = null; console.warn('save', e); if (!this.bad++) this.tell(/quota/i.test(e?.name || '') ? 'This phone is out of space, so new things can’t be saved' : 'Saving isn’t working here. Leave private browsing to keep your progress'); }
    if (this.cloud) this.up(v);
  }
  /* ---- the account copy ---- */
  async link(db, id, ask) {
    this.doc = db.doc('data/users/' + id + '/progress'); let snap; try { snap = await this.doc.get(); } catch { return; } if (snap.metadata?.fromCache && !snap.exists) return; const c = snap.exists ? snap.data() : null, mine = this.last || this.t;
    const go = () => { this.cloud = 1; this.dirty = true; this.flush(); }; if (!c || !c.t || c.t <= mine + 2000 || c.by === device()) return go(); ask({ t: c.t, caps: c.caps || 0, wins: Object.keys(c.wins || {}).filter(k => !/_/.test(k)).length, fresh: !mine }, async yes => { if (!yes) return go(); const v = unpack(c); this.on = false; try { const d = await open(); await new Promise((ok, no) => { const x = d.transaction('s', 'readwrite'); x.objectStore('s').put(v, 'room'); x.oncomplete = ok; x.onerror = () => no(x.error); }); localStorage.removeItem(NAME); location.reload(); } catch { this.on = true; this.tell('That save could not be loaded'); } });
  }
  up(v) { clearTimeout(this.upT); this.upT = setTimeout(async () => { if (this.busy) return this.up(v); this.busy = true; try { await this.doc.set(pack(v)); this.fails = 0; } catch { if (++this.fails > 1 || !this.fails) this.cloud = null; this.fails ||= 1; } this.busy = false; }, 4000); }
}
const device = () => { try { let d = localStorage.getItem(NAME + '-id'); if (!d) localStorage.setItem(NAME + '-id', d = Math.random().toString(36).slice(2)); return d; } catch { return 'none'; } };
// Scans and photos are heavy: the newest that fit go along, the rest travel as simple shapes.
const b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, un = (s, T) => new T(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer);
export function pack(v, room = 600000) {
  const slim = s => { const o = { ...s }; delete o.glbBuf; if (o.mesh) { const m = o.mesh, size = (m.p.byteLength + m.c.byteLength + m.i.byteLength) * 1.37; if (size < room) { room -= size; o.mesh = { p: b64(m.p), c: b64(m.c), i: b64(m.i), w: m.i.BYTES_PER_ELEMENT }; } else delete o.mesh; } if (o.puff) { const size = (o.puff.url?.length || 0) + o.puff.mask.length * 2; if (size < room) { room -= size; o.puff = { ...o.puff, mask: [...o.puff.mask].join('') }; } else { o.w = o.w; delete o.puff; } } return JSON.parse(JSON.stringify(o)); };
  const r = { ...v.room }; delete r.glbBuf; return JSON.parse(JSON.stringify({ ...v, by: device(), room: r, items: v.items.map(slim), bag: v.bag.map(b => ({ ...b, spec: slim(b.spec) })), gifts: Object.fromEntries(Object.entries(v.gifts || {}).map(([k, l]) => [k, l.map(slim)])) }));
}
export function unpack(c) { const fat = s => { const o = { ...s }; if (o.mesh) o.mesh = { p: un(o.mesh.p, Uint16Array), c: un(o.mesh.c, Uint8Array), i: un(o.mesh.i, o.mesh.w === 2 ? Uint16Array : Uint32Array) }; if (o.puff) o.puff = { ...o.puff, mask: Uint8Array.from(o.puff.mask, Number) }; return o; }; return { ...c, items: (c.items || []).map(fat), bag: (c.bag || []).map(b => ({ ...b, spec: fat(b.spec) })), gifts: Object.fromEntries(Object.entries(c.gifts || {}).map(([k, l]) => [k, l.map(fat)])) }; }
