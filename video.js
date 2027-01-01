// Les images de passage, lues par la puce vidéo et gardées sur la puce graphique. Tourne dans son propre fil (fond.js) quand l'appareil le permet.
import { lire, video as lirePaquet } from './images.js?v=50ca1a38';
const FIXE = [1, 0, 0, 0, 1, 0], lerp = (a, b, t) => a + (b - a) * t;
function calage(P, Q, pts) { // toute l'image glisse d'un bloc avec la caméra, entre deux images calculées : aucune pièce n'est déformée
  let xx = 0, xy = 0, yy = 0, x1 = 0, y1 = 0, n = 0; const S = [[0, 0, 0], [0, 0, 0]], v = (m, [x, y, z]) => { const w = m[8] * x + m[9] * y + m[10] * z + m[11]; return [((m[0] * x + m[1] * y + m[2] * z + m[3]) / w + 1) / 2, (1 - (m[4] * x + m[5] * y + m[6] * z + m[7]) / w) / 2]; };
  for (const p of pts) { const [x, y] = v(P, p), q = v(Q, p); xx += x * x; xy += x * y; yy += y * y; x1 += x; y1 += y; n++; for (const j of [0, 1]) { S[j][0] += q[j] * x; S[j][1] += q[j] * y; S[j][2] += q[j]; } }
  const a = yy * n - y1 * y1, b = x1 * y1 - xy * n, c = xy * y1 - yy * x1, d = xx * n - x1 * x1, e = xy * x1 - xx * y1, f = xx * yy - xy * xy, t = xx * a + xy * b + x1 * c; if (!(Math.abs(t) > 1e-9)) return FIXE;
  const R = S.flatMap(([p, q, r]) => [(a * p + b * q + c * r) / t, (b * p + d * q + e * r) / t, (c * p + e * q + f * r) / t]); return R.every(isFinite) ? R : FIXE;
}
export function creerVideo(c, { pret, abandon }) {
  if (typeof VideoDecoder === 'undefined' || typeof EncodedVideoChunk === 'undefined') return null;
  let gl, p, U, J = null, E = null, mort = false, perdu = false, verif = 2, dec = null, conf = '', rates = 0, attente = [], G = [], ici = 0, sens = 1, dernier = '', vu = false, prevu = false, copies = 0, tCopies = 0, pire = 0, tAvant = 0, tard = 0, trou = 0;
  const T = new Map(), S = new Map(), B = new Map(), enVol = new Set(), raf = self.requestAnimationFrame?.bind(self) ?? (f => setTimeout(() => f(performance.now()), 8)), reveille = () => { if (!prevu && !mort) { prevu = true; raf(tic); } };
  function graphique() {
    gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, desynchronized: false, powerPreference: 'high-performance' }); if (!gl) return false;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }; p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 p;uniform vec4 r;uniform vec3 m,n;varying highp vec2 v;void main(){vec3 q=vec3((vec2(p.x,1.-p.y)-r.xy)/r.zw,1.);v=vec2(dot(m,q),dot(n,q));gl_Position=vec4(p*2.-1.,0.,1.);}'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, 'precision highp float;varying highp vec2 v;uniform sampler2D a;uniform vec2 e;uniform float k,b;void main(){vec3 c=texture2D(a,v).rgb;if(k>0.){vec2 x=vec2(e.x,0.),y=vec2(0.,e.y);vec3 n=texture2D(a,v+x).rgb+texture2D(a,v-x).rgb+texture2D(a,v+y).rgb+texture2D(a,v-y).rgb-4.*c;c-=clamp(n*k,-.09,.09);}c=mix(c,vec3(.043,.027,.024),b*smoothstep(.86,.995,v.y));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.011;gl_FragColor=vec4(c,1.);}'));
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false; gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    U = {}; for (const n of ['r', 'a', 'e', 'k', 'b', 'm', 'n']) U[n] = gl.getUniformLocation(p, n); gl.uniform1i(U.a, 0); return true;
  }
  try { if (!graphique()) return null; } catch { return null; }
  const fini = () => { if (mort) return; mort = true; vide(); try { dec?.close(); } catch { } dec = null; abandon(); };
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); perdu = true; T.clear(); S.clear(); }); c.addEventListener('webglcontextrestored', () => { dernier = ''; perdu = false; verif = 2; if (!graphique()) fini(); reveille(); });
  const envoie = (o, src) => { const t0 = performance.now(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.t); if (!o.w) for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); o.w = src.displayWidth ?? src.width; o.h = src.displayHeight ?? src.height; const d = performance.now() - t0; copies++; tCopies += d; pire = Math.max(pire, d); };
  const plusLoin = M => { let v = null, d = -1; for (const k of M.keys()) { const e = Math.abs(k - ici); if (e > d) { d = e; v = k; } } return [v, d]; };
  function vide() { for (const f of attente) f.close(); attente = []; enVol.clear(); for (const b of B.values()) b.bmp?.close(); B.clear(); if (!perdu) for (const M of [T, S]) for (const o of M.values()) gl.deleteTexture(o.t); T.clear(); S.clear(); dernier = ''; }
  function decodeur(g) {
    if (dec?.state === 'closed') dec = null;
    if (!dec) { conf = ''; dec = new VideoDecoder({ output: f => { rates = 0; if (mort || !enVol.size) { f.close(); return; } attente.push(f); reveille(); }, error: () => { dec = null; enVol.clear(); if (++rates > 6) fini(); else reveille(); } }); }
    if (conf !== g.cle) { conf = g.cle; dec.configure({ codec: g.codec, description: g.avcC, optimizeForLatency: true }); }
  }
  const num = f => Math.round(f.timestamp / 1000), dans = (g, f) => num(f) >= g.i && num(f) < g.i + g.n, libere = g => { if (g.fait && !attente.some(f => dans(g, f))) { g.fait = 0; enVol.delete(g); } };
  function sert() { // le groupe d'images le plus urgent d'abord : celui qu'on regarde, puis la suite dans le sens du geste, puis l'arrière
    while (!mort && enVol.size < 2) {
      let best = null, bd = 1e9;
      for (const g of G) { if (enVol.has(g)) continue; const e0 = (g.i - ici) * sens, e1 = (g.i + g.n - 1 - ici) * sens, a = Math.min(e0, e1), b = Math.max(e0, e1), d = a <= 0 && b >= 0 ? 0 : a > 0 ? (a <= J.avant ? a : 1e9) : (-b <= J.apres ? -b * 2.5 : 1e9); if (d >= bd) continue; let manque = false; for (let k = 0; k < g.n && !manque; k++) manque = !T.has(g.i + k); if (manque) { bd = d; best = g; } }
      if (!best) return;
      try { decodeur(best); const g = best, D = dec; enVol.add(g); g.fait = 0; let o = g.o; for (let k = 0; k < g.n; k++) { D.decode(new EncodedVideoChunk({ type: k ? 'delta' : 'key', timestamp: (g.i + k) * 1000, data: g.d.subarray(o, o + g.t[k]) })); o += g.t[k]; }
        D.flush().then(() => { g.fait = 1; libere(g); reveille(); }, () => { enVol.delete(g); reveille(); }); } catch { enVol.clear(); dec = null; if (++rates > 6) fini(); return; }
    }
  }
  function arrets() { // les images fixes, en pleine définition : l'arrêt le plus proche, le suivant, le précédent
    const L = J.arrets.map(a => [(a[0] - ici) * sens, a]).filter(([d]) => d >= -40 && d <= 70).sort((a, b) => (a[0] < 0 ? -a[0] * 1.6 : a[0]) - (b[0] < 0 ? -b[0] * 1.6 : b[0])).slice(0, 3); let fait = false;
    for (const [, [i, u]] of L) { if (S.has(i)) continue; const q = B.get(i); if (!q) { if ([...B.values()].some(q => !q.bmp && !q.ko)) continue; const o = {}, j = J; B.set(i, o); lire(j.base + j.f + '/' + u).then(b => createImageBitmap(b)).then(b => { if (J !== j || B.get(i) !== o) b.close(); else { o.bmp = b; reveille(); } }, () => { o.ko = 1; setTimeout(() => { B.delete(i); reveille(); }, 1500); }); }
      else if (q.bmp && !fait) { fait = true; let o; if (S.size >= 4) { const [v] = plusLoin(S); o = S.get(v); S.delete(v); } o ??= { t: gl.createTexture() }; envoie(o, q.bmp); S.set(i, o); q.bmp.close(); B.delete(i); } }
  }
  function copie() { // quelques copies vers la puce graphique, la plus proche de l'écran d'abord
    attente.sort((a, b) => Math.abs(num(a) - ici) - Math.abs(num(b) - ici));
    for (let n = 0; n < 2 && attente.length; n++) { const f = attente.shift(), k = num(f); let o = T.get(k);
      if (!o) { if (T.size >= J.nb) { const [v, d] = plusLoin(T); if (d > Math.abs(k - ici)) { o = T.get(v); T.delete(v); } } else o = { t: gl.createTexture() }; if (o) { try { envoie(o, f); T.set(k, o); } catch { gl.deleteTexture(o.t); if (++rates > 6) { f.close(); fini(); return; } } } }
      f.close(); if (verif > 0 && verif-- && gl.getError()) { fini(); return; } }
    for (const g of enVol) libere(g);
  }
  function dessine() { // l'image calculée la plus proche déjà sur la puce, calée au pixel sur la caméra de l'instant
    const { r, n, x, vue, pts, C, W, H, w, h } = E, i = Math.round(x); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; dernier = ''; }
    for (let k = 0; k <= Math.max(n, 1); k++) for (const j of k ? [i - k * sens, i + k * sens] : [i]) { const id = r + j, o = j >= 0 && j <= n && (S.get(id) ?? T.get(id)); if (!o) continue;
      const A = Math.abs(j - x) < 1e-6 || Math.abs(j - x) > 1.5 || !vue || !J.cam[id] ? FIXE : calage(vue, J.cam[id], pts), cle = [id, S.has(id), A, C, W, H, w, h].join(); if (cle === dernier) return true; dernier = cle;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.t); gl.viewport(0, 0, w, h); gl.uniform4f(U.r, C[0] / W, C[1] / H, C[2] / W, C[3] / H); gl.uniform3f(U.m, A[0], A[1], A[2]); gl.uniform3f(U.n, A[3], A[4], A[5]); gl.uniform2f(U.e, 1 / o.w, 1 / o.h); gl.uniform1f(U.k, S.has(id) ? 0 : J.net); gl.uniform1f(U.b, Math.min(1, Math.max(0, (1 - (C[1] + C[3]) / H) / .03))); gl.drawArrays(gl.TRIANGLES, 0, 3); return true; }
    return false;
  }
  function tic(t) { prevu = false; const d = t - tAvant; tAvant = t; if (d > 25 && d < 120) { tard++; trou = Math.max(trou, Math.round(d)); } if (mort || perdu || !J) return; if (E) { const ok = dessine(); if (ok && !vu) { vu = true; pret(); } } copie(); if (mort) return; arrets(); sert(); if (attente.length || [...B.values()].some(q => q.bmp)) reveille(); }
  return {
    get mort() { return mort; }, get etat() { const e = { textures: T.size, arrets: S.size, prets: J ? `${G.length}/${J.groupes.flat().reduce((s, a) => s + Math.ceil((J.pas[a] - 1) / J.gop), 0)}` : '', copie: copies ? +(tCopies / copies).toFixed(1) : 0, pire: Math.round(pire), tard, trou }; copies = tCopies = pire = 0; return e; },
    async jeu(j) { // nouveau format d'écran : tout est téléchargé d'avance, en commençant par ce qui est à l'écran
      vide(); G = []; J = j; vu = false; E = null; const L = j.groupes.map((as, i) => ({ as, i })), loin = q => Math.min(...q.as.map(a => Math.abs(j.rang[a] - ici)));
      const suite = async () => { while (L.length && J === j && !mort) { L.sort((a, b) => loin(a) - loin(b)); if (j.eco && loin(L[0]) > 200) { await new Promise(r => setTimeout(r, 1500)); continue; } const q = L.shift(); let t; try { t = await lirePaquet(`${j.base}v/${j.f}${q.i}.json?v=50ca1a38`); } catch { if ((q.rate = (q.rate ?? 0) + 1) < 5) { L.push(q); await new Promise(r => setTimeout(r, 800 * q.rate)); } continue; } if (J !== j) return;
        for (const a of q.as) { const v = t[a]; let o = 0; for (let k = 0; k < v.t.length; k += j.gop) { const s = v.t.slice(k, k + j.gop); G.push({ i: j.rang[a] + 1 + k, n: s.length, o, t: s, d: v.d, codec: v.codec, avcC: v.avcC, cle: v.cle }); o += s.reduce((a, b) => a + b, 0); } } reveille(); } };
      suite(); suite();
    },
    montre(e) { E = e; ici = e.r + e.x; sens = e.sens; reveille(); }
  };
}
