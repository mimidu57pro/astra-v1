// Lit et décode les images hors du fil principal : le défilement ne s'arrête jamais pour elles.
const blobs = new Map(), paquets = new Map(), gestes = new Map();
const va = async (u, lis) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return lis(r); };
const octets = s => { const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };
const paquet = k => { let p = paquets.get(k); if (!p) { paquets.set(k, p = va(k + '.json', r => r.json()).then(t => { for (const n in t) if (n !== 'f' && n !== 'q') blobs.set(k + '-' + n, new Blob([octets(t[n])], { type: 'image/webp' })); t.f?.forEach((v, i) => gestes.set(k + '*' + i, [...v, t.q])); })); p.catch(() => paquets.delete(k)); } return p; };
export async function lire(u) { // u : adresse complète, sans extension
  if (!blobs.has(u)) { const m = /^(.*)-(\d\d)$/.exec(u); if (m) await paquet(m[1]); else blobs.set(u, await va(u + '.webp', r => r.blob())); }
  const b = blobs.get(u); if (!b) throw new Error(u); return b;
}
export async function geste(u) { // le trajet de chaque point entre deux images : décompressé, puis remis en place
  if (!gestes.has(u)) await paquet(u.slice(0, u.lastIndexOf('*'))); const [sx, sy, z, [w, h]] = gestes.get(u), c = new Uint8Array(await new Response(new Blob([octets(z)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), d = new Uint8Array(w * h * 4);
  for (let k = 0, p = 0; k < 4; k++) for (let y = 0; y < h; y++) { let g = 0; for (let x = 0; x < w; x++, p++) { g = g + c[p] & 255; const q = (y * w + x) * 4 + k; d[q] = g + (y ? d[q - w * 4] : 0); } }
  for (let i = 0; i < d.length; i++) d[i] += 128; return { d, t: [w, h], s: [sx, sy] };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = async ({ data: [id, u, seul] }) => {
  try { if (u.includes('*')) { const o = await geste(u); return postMessage([id, o], [o.d.buffer]); } const b = await lire(u); if (seul) return postMessage([id, 1]); const i = await createImageBitmap(b); postMessage([id, i], [i]); } catch { postMessage([id, null]); }
};
