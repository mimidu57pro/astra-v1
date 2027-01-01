// Lit et décode les images hors du fil principal : le défilement ne s'arrête jamais pour elles.
const blobs = new Map(), paquets = new Map();
const va = async (u, lis) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return lis(r); };
const octets = s => { const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };
const paquet = k => { let p = paquets.get(k); if (!p) { paquets.set(k, p = va(k + '.json', r => r.json()).then(t => { for (const n in t) if (typeof t[n] === 'string') blobs.set(k + '-' + n, new Blob([octets(t[n])], { type: 'image/webp' })); })); p.catch(() => paquets.delete(k)); } return p; };
export async function lire(u) { // u : adresse complète, sans extension
  if (!blobs.has(u)) { const m = /^(.*)-(\d\d)$/.exec(u); if (m) await paquet(m[1]); else blobs.set(u, await va(u + '.webp', r => r.blob())); }
  const b = blobs.get(u); if (!b) throw new Error(u); return b;
}
export const clips = async u => { const t = await va(u, r => r.json()); for (const a in t) t[a] = new Blob([octets(t[a])], { type: 'video/mp4' }); return t; };
export const video = async u => { const t = await va(u, r => r.json()); for (const a in t) { t[a].d = octets(t[a].d); t[a].cle = t[a].avcC; t[a].avcC = octets(t[a].avcC); } return t; };
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope && /images\.js/.test(self.location.pathname)) self.onmessage = async ({ data: [id, u, seul] }) => {
  try { if (seul === 'clip') return postMessage([id, await clips(u)]); const b = await lire(u); if (seul === 'blob') return postMessage([id, b]); if (seul) return postMessage([id, 1]); const t = performance.now(), i = await createImageBitmap(b); postMessage([id, i, /-\d\d$/.test(u) ? performance.now() - t : 0], [i]); } catch { postMessage([id, null]); }
};
