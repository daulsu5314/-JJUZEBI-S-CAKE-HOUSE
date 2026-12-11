// 브라우저 저장소: 작업 복구(localStorage), 통계·칭호(localStorage), 케이크 도감(IndexedDB, 실패 시 localStorage)
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } }
};
export const session = {
  save(data) { LS.set('jjz_session', data); },
  load() { return LS.get('jjz_session', null); },
  clear() { LS.del('jjz_session'); }
};
export const stats = {
  get() { return LS.get('jjz_stats', { made: 0, berry: 0, orderS: false, choco: false, party: false, titles: [] }); },
  set(s) { LS.set('jjz_stats', s); }
};
export const prefs = {
  get() { return LS.get('jjz_prefs', { theme: 'sky', frame: 'sky', nickname: '' }); },
  set(p) { LS.set('jjz_prefs', { ...prefs.get(), ...p }); }
};

let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res) => {
    try {
      const r = indexedDB.open('jjz_cakehouse', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('cakes', { keyPath: 'id' });
      r.onsuccess = () => res(r.result); r.onerror = () => res(null);
    } catch (e) { res(null); }
  });
  return dbp;
}
function tx(store, mode, fn) {
  return db().then(d => new Promise((res) => {
    if (!d) return res(undefined);
    try { const t = d.transaction(store, mode); const s = t.objectStore(store); const r = fn(s); t.oncomplete = () => res(r && r.result); t.onerror = () => res(undefined); } catch (e) { res(undefined); }
  }));
}
export const gallery = {
  async all() {
    const d = await db();
    if (!d) return LS.get('jjz_gallery', []);
    const list = (await tx('cakes', 'readonly', s => s.getAll())) || [];
    return list.sort((a, b) => b.time - a.time);
  },
  async put(c) {
    const d = await db();
    if (!d) { const l = LS.get('jjz_gallery', []).filter(x => x.id !== c.id); l.unshift(c); while (l.length && !LS.set('jjz_gallery', l)) l.pop(); return; }
    await tx('cakes', 'readwrite', s => s.put(c));
  },
  async del(id) {
    const d = await db();
    if (!d) { LS.set('jjz_gallery', LS.get('jjz_gallery', []).filter(x => x.id !== id)); return; }
    await tx('cakes', 'readwrite', s => s.delete(id));
  }
};
