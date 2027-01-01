// Les images de passage, lues par la puce vidéo et gardées sur la puce graphique. Tourne dans son propre fil (fond.js) quand l'appareil le permet.
import { lire, video as lirePaquet } from './images.js?v=504ef6cd';
// Tout ce qui prend du temps (déballer un paquet, lire une grande image) se fait chez un assistant : ce fil ne fait qu'afficher
let aide = null, nAide = 0; const attendA = new Map(), seul_ = () => { if (!aide) return; aide.terminate(); aide = null; for (const f of attendA.values()) f(undefined); attendA.clear(); };
if (typeof Worker !== 'undefined') try { aide = new Worker(new URL('images.js?v=504ef6cd', import.meta.url), { type: 'module' }); aide.onmessage = ({ data: [id, r] }) => { const f = attendA.get(id); attendA.delete(id); f?.(r); }; aide.onerror = seul_; } catch { aide = null; }
const demande = async (u, quoi, sinon) => { if (aide) { const r = await new Promise(f => { attendA.set(++nAide, f); aide.postMessage([nAide, u, quoi]); }); if (r === null) throw new Error(u); if (r !== undefined) return r; } return sinon(); };
const paquetDe = u => demande(u, 'paquet', () => lirePaquet(u)), fixeDe = async u => createImageBitmap(await lire(u));
const FIXE = [1, 0, 0, 0, 1, 0], lerp = (a, b, t) => a + (b - a) * t;
function calage(P, Q, pts) { // toute l'image glisse d'un bloc avec la caméra, entre deux images calculées : aucune pièce n'est déformée
  let xx = 0, xy = 0, yy = 0, x1 = 0, y1 = 0, n = 0; const S = [[0, 0, 0], [0, 0, 0]], v = (m, [x, y, z]) => { const w = m[8] * x + m[9] * y + m[10] * z + m[11]; return [((m[0] * x + m[1] * y + m[2] * z + m[3]) / w + 1) / 2, (1 - (m[4] * x + m[5] * y + m[6] * z + m[7]) / w) / 2]; };
  for (const p of pts) { const [x, y] = v(P, p), q = v(Q, p); xx += x * x; xy += x * y; yy += y * y; x1 += x; y1 += y; n++; for (const j of [0, 1]) { S[j][0] += q[j] * x; S[j][1] += q[j] * y; S[j][2] += q[j]; } }
  const a = yy * n - y1 * y1, b = x1 * y1 - xy * n, c = xy * y1 - yy * x1, d = xx * n - x1 * x1, e = xy * x1 - xx * y1, f = xx * yy - xy * xy, t = xx * a + xy * b + x1 * c; if (!(Math.abs(t) > 1e-9)) return FIXE;
  const R = S.flatMap(([p, q, r]) => [(a * p + b * q + c * r) / t, (b * p + d * q + e * r) / t, (c * p + e * q + f * r) / t]); return R.every(isFinite) ? R : FIXE;
}
function suivi(P, Q, pts) { // image plus lointaine : elle suit la caméra en place et en taille, sans jamais pencher
  let x1 = 0, y1 = 0, x2 = 0, y2 = 0, h = 0, d = 0; const v = (m, [x, y, z]) => { const w = m[8] * x + m[9] * y + m[10] * z + m[11]; return [((m[0] * x + m[1] * y + m[2] * z + m[3]) / w + 1) / 2, (1 - (m[4] * x + m[5] * y + m[6] * z + m[7]) / w) / 2]; }, A = pts.map(p => v(P, p)), B = pts.map(p => v(Q, p)), n = pts.length;
  for (let i = 0; i < n; i++) { x1 += A[i][0] / n; y1 += A[i][1] / n; x2 += B[i][0] / n; y2 += B[i][1] / n; } const r = .47; for (let i = 0; i < n; i++) { d += Math.hypot((A[i][0] - x1) * r, A[i][1] - y1); h += Math.hypot((B[i][0] - x2) * r, B[i][1] - y2); }
  const k = Math.min(1.6, Math.max(.6, h / d)); return isFinite(k + x1 + x2 + y1 + y2) ? [k, 0, x2 - k * x1, 0, k, y2 - k * y1] : FIXE;
}
export function creerVideo(c, { pret, abandon, sansTele }) {
  if (typeof VideoDecoder === 'undefined' || typeof EncodedVideoChunk === 'undefined') return null;
  let venteux = false, bouge = 0, gl, p, U, J = null, E = null, mort = false, perdu = false, verif = 2, dec = null, conf = '', rates = 0, attente = [], G = new Map(), allure = 0, iciA = 0, ici = 0, sens = 1, dernier = '', vu = false, prevu = false, copies = 0, tCopies = 0, pire = 0, tAvant = 0, tard = 0, trou = 0;
  let pT = null, UT = null, teleB = null, teleT = null, teleN = 0, teleKo = false; const pouces = new Map(); // l'écran de la télé et les pouces
  const ecarts = [], T = new Map(), S = new Map(), B = new Map(), enVol = new Set(), raf = self.requestAnimationFrame?.bind(self) ?? (f => setTimeout(() => f(performance.now()), 8)), reveille = () => { if (!prevu && !mort) { prevu = true; raf(tic); } };
  let pa = null, UA = null, vaA = null, iA = null, nA = 0, quad = null;
  function graphique() {
    gl = c.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, desynchronized: false, powerPreference: 'high-performance' }); if (!gl) return false;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }; p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, 'attribute vec2 p;uniform vec4 r;uniform vec3 m,n;varying highp vec2 v;void main(){vec3 q=vec3((vec2(p.x,1.-p.y)-r.xy)/r.zw,1.);v=vec2(dot(m,q),dot(n,q));gl_Position=vec4(p*2.-1.,0.,1.);}'));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, 'precision highp float;varying highp vec2 v;uniform sampler2D a;uniform vec2 e;uniform float k,b,h;void main(){vec3 c=texture2D(a,v).rgb;if(k>0.){vec2 x=vec2(e.x,0.),y=vec2(0.,e.y);vec3 n=texture2D(a,v+x).rgb+texture2D(a,v-x).rgb+texture2D(a,v+y).rgb+texture2D(a,v-y).rgb-4.*c;c-=clamp(n*k,-.09,.09);}if(h>0.&&v.y<.09){vec3 o=vec3(1.);for(int i=0;i<8;i++)o=min(o,texture2D(a,vec2(clamp(v.x+(float(i)-3.5)*.11,.02,.98),.004)).rgb);c=mix(o,c,smoothstep(0.,.09,v.y));}c=mix(c,vec3(.043,.027,.024),b*smoothstep(.86,.995,v.y));c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.011;gl_FragColor=vec4(c,1.);}'));
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false; gl.useProgram(p);
    nA = 0; pT = teleT = null; pouces.clear(); gl.bindBuffer(gl.ARRAY_BUFFER, quad = gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2, 0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    U = {}; for (const n of ['r', 'a', 'e', 'k', 'b', 'm', 'n']) U[n] = gl.getUniformLocation(p, n); gl.uniform1i(U.a, 0); return true;
  }
  try { if (!graphique()) return null; } catch { return null; }
  // ---------- L'air : 46 filets lumineux, projetés et dessinés par la puce graphique
  function preparerAir() {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }; pa = gl.createProgram();
    gl.attachShader(pa, sh(gl.VERTEX_SHADER, 'attribute vec3 a0,a1,a2;attribute vec4 a3;uniform vec4 l0,l1,l2,r;uniform vec2 s;uniform float t,z;varying vec4 q;varying vec2 b;vec2 ecr(vec3 p){vec4 h=vec4(p,1.);float w=dot(l2,h);return vec2(r.x+(dot(l0,h)/w+1.)*.5*r.z,r.y+(1.-dot(l1,h)/w)*.5*r.w);}void main(){vec2 p=ecr(a0),d=normalize(ecr(a2)-ecr(a1)+vec2(1e-4,0.));float f=fract(a3.x*2.6-t*.42*a3.y+a3.z),l=f*f*f*f,w=(1.1+1.9*l)*z*.5,o=w+.8;p+=vec2(-d.y,d.x)*a3.w*o;q=vec4(a3.xyz,a3.w*o);b=vec2(w,0.);gl_Position=vec4(p.x/s.x*2.-1.,1.-p.y/s.y*2.,0.,1.);}'));
    gl.attachShader(pa, sh(gl.FRAGMENT_SHADER, 'precision highp float;varying vec4 q;varying vec2 b;uniform float t,k;void main(){float u=q.x;if(u>k*1.12)discard;float f=fract(u*2.6-t*.42*q.y+q.z),l=f*f*f*f,e=clamp(u/.08,0.,1.)*clamp((1.-u)/.12,0.,1.);vec3 c=mix(mix(vec3(.235,.588,1.),vec3(.843,.843,.863),clamp((u-.36)/.2,0.,1.)),vec3(1.,.361,.102),clamp((u-.56)/.2,0.,1.));float a=(.07+.75*l)*e*k*clamp(b.x+.5-abs(q.w),0.,1.);gl_FragColor=vec4(c*a,1.);}'));
    for (const i of [0, 1, 2, 3]) gl.bindAttribLocation(pa, i, 'a' + i); gl.linkProgram(pa); if (!gl.getProgramParameter(pa, gl.LINK_STATUS)) { pa = null; nA = -1; return; } UA = {}; for (const n of ['l0', 'l1', 'l2', 'r', 's', 't', 'z', 'k']) UA[n] = gl.getUniformLocation(pa, n);
    const V = [], I = [], m = 44; J.air.forEach((P, q) => { const at = i => P.slice(i * 3, i * 3 + 3), d = V.length / 13; for (let i = 0; i < m; i++) { for (const c of [-1, 1]) V.push(...at(i), ...at(Math.max(0, i - 1)), ...at(Math.min(m - 1, i + 1)), i / (m - 1), .8 + (q * .71 % 1) * .5, q * .377 % 1, c); if (i) { const k = d + i * 2; I.push(k - 2, k - 1, k, k, k - 1, k + 1); } } });
    vaA = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vaA); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW); iA = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, iA); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW); nA = I.length;
  }
  function air() {
    if (!nA) preparerAir(); if (nA < 1) return; const { vue: m, C, W, H } = E, k = Math.abs(E.air); gl.useProgram(pa); gl.bindBuffer(gl.ARRAY_BUFFER, vaA); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, iA); [3, 3, 3, 4].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 52, i * 12); });
    gl.uniform4f(UA.l0, m[0], m[1], m[2], m[3]); gl.uniform4f(UA.l1, m[4], m[5], m[6], m[7]); gl.uniform4f(UA.l2, m[8], m[9], m[10], m[11]); gl.uniform4f(UA.r, C[0], C[1], C[2], C[3]); gl.uniform2f(UA.s, W, H); gl.uniform1f(UA.t, E.air < 0 ? 3 : performance.now() / 1000 % 1000); gl.uniform1f(UA.z, C[3] / 900); gl.uniform1f(UA.k, k);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawElements(gl.TRIANGLES, nA, gl.UNSIGNED_SHORT, 0); gl.disable(gl.BLEND);
    for (const i of [1, 2, 3]) gl.disableVertexAttribArray(i); gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }
  // ---------- La télé du salon : l'image du jeu posée dans l'écran avec la perspective de la caméra, puis les pouces. Même calque que le décor : rien ne glisse l'un sur l'autre
  function preparerTele() {
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }; if (!gl.getExtension('OES_standard_derivatives')) return false; pT = gl.createProgram();
    gl.attachShader(pT, sh(gl.VERTEX_SHADER, 'attribute vec2 p;uniform vec3 x,y,z;uniform vec2 d;varying highp vec2 v;void main(){v=p*(1.+2.*d)-d;vec3 q=vec3(v,1.);gl_Position=vec4(dot(x,q),dot(y,q),0.,dot(z,q));}'));
    gl.attachShader(pT, sh(gl.FRAGMENT_SHADER, '#extension GL_OES_standard_derivatives:enable\nprecision highp float;varying highp vec2 v;uniform sampler2D a;uniform vec4 f;uniform float k,g;void main(){vec2 X=dFdx(v),Y=dFdy(v),b=clamp(min(v,1.-v)/vec2(length(vec2(X.x,Y.x)),length(vec2(X.y,Y.y)))+.5,0.,1.);float o=k*b.x*b.y,t=dot(gl_FragCoord.xy-f.xy,f.zw);vec3 c=texture2D(a,v).rgb;c=mix(c,vec3(1.,.945,.863),g*mix(.0784,.0196,clamp(t/.35,0.,1.))*clamp((.36-t)*100.,0.,1.));gl_FragColor=vec4(c*o,o);}'));
    gl.bindAttribLocation(pT, 0, 'p'); gl.linkProgram(pT); if (!gl.getProgramParameter(pT, gl.LINK_STATUS)) { pT = null; return false; } UT = {}; for (const n of ['x', 'y', 'z', 'd', 'f', 'k', 'g', 'a']) UT[n] = gl.getUniformLocation(pT, n); gl.useProgram(pT); gl.uniform1i(UT.a, 0); gl.useProgram(p); return true;
  }
  const sansT = () => { teleKo = true; teleB?.close?.(); teleB = null; gl.useProgram(p); dernier = ''; sansTele?.(); };
  function recoitTele() { // l'image la plus récente du jeu passe sur la puce graphique
    if (!teleB || teleKo) return; const b = teleB; teleB = null; if (!pT && !preparerTele()) { b.close?.(); sansT(); return; }
    try { envoie(teleT ??= { t: gl.createTexture() }, b); teleN++; if (teleN < 3 && gl.getError()) sansT(); } catch { sansT(); } b.close?.();
  }
  function tele() {
    const { vue: m, C, W, H, w, h, tele: Q, mains } = E, X = r => [0, 1, 2].map(j => (2 * C[0] / W - 1 + C[2] / W) * r[2][j] + C[2] / W * r[0][j]), Y = r => [0, 1, 2].map(j => (1 - 2 * C[1] / H - C[3] / H) * r[2][j] + C[3] / H * r[1][j]);
    const pose = (o, x, y, z, k, g, f) => { const t = Math.hypot(x[0], y[0]) / 2 * w / Math.max(1e-3, z[2]); gl.bindTexture(gl.TEXTURE_2D, o.t); gl.uniform3f(UT.x, ...x); gl.uniform3f(UT.y, ...y); gl.uniform3f(UT.z, ...z); const d = Math.min(.1, 4 / Math.max(40, t)); gl.uniform2f(UT.d, d, d); gl.uniform1f(UT.k, k); gl.uniform1f(UT.g, g); gl.uniform4f(UT.f, ...f); gl.drawArrays(gl.TRIANGLE_STRIP, 3, 4); };
    gl.useProgram(pT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const [A, B, , D] = Q, r = [0, 1, 2].map(i => { const l = m.slice(i * 4, i * 4 + 4), v = (a, b) => l[0] * (a[0] - b[0]) + l[1] * (a[1] - b[1]) + l[2] * (a[2] - b[2]); return [v(B, A), v(D, A), l[0] * A[0] + l[1] * A[1] + l[2] * A[2] + l[3]]; }), x = X(r), y = Y(r), z = r[2];
    const s = (u, v) => { const k = z[0] * u + z[1] * v + z[2]; return [((x[0] * u + x[1] * v + x[2]) / k + 1) / 2 * w, ((y[0] * u + y[1] * v + y[2]) / k + 1) / 2 * h]; }, a = s(0, 0), b = s(1, 1), dx = b[0] - a[0], dy = b[1] - a[1], n = dx * dx + dy * dy;
    if (teleT?.w) pose(teleT, x, y, z, 1, 1, [a[0], a[1], dx / n, dy / n]);
    for (const [u, k, r] of mains ?? []) { const o = pouces.get(u); if (!o) { const j = J, q = {}; pouces.set(u, q); fixeDe(j.base + j.f + '/' + u).then(b => { if (J === j && pouces.get(u) === q && !mort && !perdu) { q.t = gl.createTexture(); gl.useProgram(p); envoie(q, b); dernier = ''; reveille(); } b.close(); }, () => setTimeout(() => pouces.get(u) === q && pouces.delete(u), 1500)); } // les pouces : trois découpes de la même image
      else if (o.w && k > .02) pose(o, [2 * r[2] * C[2] / W, 0, 2 * (C[0] + r[0] * C[2]) / W - 1], [0, -2 * r[3] * C[3] / H, 1 - 2 * (C[1] + r[1] * C[3]) / H], [0, 0, 1], k, 0, [0, 0, 0, 0]); }
    gl.disable(gl.BLEND); gl.useProgram(p);
  }
  const fini = () => { if (mort) return; mort = true; vide(); try { dec?.close(); } catch { } dec = null; abandon(); };
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); perdu = true; T.clear(); S.clear(); }); c.addEventListener('webglcontextrestored', () => { dernier = ''; perdu = false; verif = 2; if (!graphique()) fini(); reveille(); });
  const envoie = (o, src) => { const t0 = performance.now(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.t); if (!o.w) for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); o.w = src.displayWidth ?? src.width; o.h = src.displayHeight ?? src.height; const d = performance.now() - t0; copies++; tCopies += d; pire = Math.max(pire, d); };
  const plusLoin = M => { let v = null, d = -1; for (const k of M.keys()) { const e = Math.abs(k - ici); if (e > d) { d = e; v = k; } } return [v, d]; };
  function vide() { for (const f of attente) f.close(); attente = []; enVol.clear(); for (const b of B.values()) b.bmp?.close(); B.clear(); if (!perdu) for (const M of [T, S]) for (const o of M.values()) gl.deleteTexture(o.t); T.clear(); S.clear(); if (!perdu) for (const o of pouces.values()) if (o.t) gl.deleteTexture(o.t); pouces.clear(); dernier = ''; }
  function decodeur(g) {
    if (dec?.state === 'closed') dec = null;
    if (!dec) { conf = ''; dec = new VideoDecoder({ output: f => { rates = 0; if (mort || !enVol.size) { f.close(); return; } const k = num(f), l = [...enVol].find(l => k >= l.i && k < l.i + l.n); if (!l) { f.close(); return; } f.leger = l.leger; attente.push(f); if (++l.recu >= l.n) enVol.delete(l); reveille(); }, error: () => { dec = null; enVol.clear(); if (++rates > 6) fini(); else reveille(); } }); }
    if (conf !== g.cle) { conf = g.cle; dec.configure({ codec: g.codec, description: g.avcC, optimizeForLatency: true }); }
  }
  const num = f => Math.round(f.timestamp / 1000), la = (k, s) => { const o = T.get(k); return !!o && (!o.leger || !s.plein); };
  function sert() { // le groupe d'images le plus urgent d'abord : celui qu'on regarde, puis la suite dans le sens du geste, puis l'arrière. En vitesse, seulement les images clés
    const t = performance.now(), vite = allure > 2.2, av = vite ? J.avant * 3 : J.avant; for (const l of enVol) if (t - l.t0 > 160 && !l.pousse) { l.pousse = 1; dec?.flush().then(() => { enVol.delete(l); reveille(); }, () => { enVol.delete(l); reveille(); }); }
    while (!mort && enVol.size < 3) {
      let best = null, bd = 1e9;
      for (const s of G.values()) { if ([...enVol].some(l => l.s === s)) continue; const e0 = (s.i - ici) * sens, e1 = (s.i + s.n - 1 - ici) * sens, a = Math.min(e0, e1), b = Math.max(e0, e1), d = a <= 0 && b >= 0 ? 0 : a > 0 ? (a <= av ? a : 1e9) : (!vite && -b <= J.apres ? -b * 2.5 : 1e9); if (d >= bd) continue; let manque = false; if (vite) manque = !T.has(s.i); else for (let k = 0; k < s.n && !manque; k++) manque = !la(s.i + k, s); if (manque) { bd = d; best = s; } }
      if (!best) return;
      try { const g = best.plein ?? best.leger, n = vite ? 1 : best.n; decodeur(g); const l = { s: best, i: best.i, n, recu: 0, leger: !best.plein, t0: t }; enVol.add(l); let o = g.o; for (let k = 0; k < n; k++) { dec.decode(new EncodedVideoChunk({ type: k ? 'delta' : 'key', timestamp: (best.i + k) * 1000, data: g.d.subarray(o, o + g.t[k]) })); o += g.t[k]; } setTimeout(reveille, 170); } catch { enVol.clear(); dec = null; if (++rates > 6) fini(); return; }
    }
  }
  function arrets() { // les images fixes, en pleine définition : l'arrêt le plus proche, le suivant, le précédent
    const L = J.arrets.map(a => [(a[0] - ici) * sens, a]).filter(([d]) => d >= -40 && d <= 70).sort((a, b) => (a[0] < 0 ? -a[0] * 1.6 : a[0]) - (b[0] < 0 ? -b[0] * 1.6 : b[0])).slice(0, 3); let fait = false;
    for (const [, [i, u]] of L) { if (S.has(i)) continue; const q = B.get(i); if (!q) { if ([...B.values()].some(q => !q.bmp && !q.ko)) continue; const o = {}, j = J; B.set(i, o); fixeDe(j.base + j.f + '/' + u).then(b => { if (J !== j || B.get(i) !== o) b.close(); else { o.bmp = b; reveille(); } }, () => { o.ko = 1; setTimeout(() => { B.delete(i); reveille(); }, 1500); }); }
      else if (q.bmp && !fait && performance.now() - bouge > 90) { fait = true; let o; if (S.size >= 4) { const [v] = plusLoin(S); o = S.get(v); S.delete(v); } o ??= { t: gl.createTexture() }; envoie(o, q.bmp); S.set(i, o); q.bmp.close(); B.delete(i); } } // cette copie est lourde : jamais pendant un mouvement
  }
  function copie() { // quelques copies vers la puce graphique, la plus proche de l'écran d'abord
    const but = ici + allure * sens, loinDe = f => Math.abs(num(f) - but); // celle dont on aura besoin à la prochaine image affichée
    if (allure > 1.2) attente = attente.filter(f => { const ok = (num(f) - ici) * sens > -1.5; if (!ok) f.close(); return ok; }); attente.sort((a, b) => loinDe(a) - loinDe(b));
    for (let n = 0, t0 = performance.now(); attente.length && n < 5 && (!n || performance.now() - t0 < 4); n++) { const f = attente.shift(), k = num(f); let o = T.get(k); if (o && !o.leger) { f.close(); n--; continue; } // déjà là, en pleine qualité
      if (!o) { if (T.size >= J.nb) { const [v, d] = plusLoin(T); if (d > Math.abs(k - ici)) { o = T.get(v); T.delete(v); } } else o = { t: gl.createTexture() }; if (o) { try { envoie(o, f); o.leger = f.leger; T.set(k, o); } catch { gl.deleteTexture(o.t); if (++rates > 6) { f.close(); fini(); return; } } } }
      f.close(); if (verif > 0 && verif-- && gl.getError()) { fini(); return; } }
  }
  function dessine() { // l'image calculée la plus proche déjà sur la puce, calée au pixel sur la caméra de l'instant
    const { r, n, x, vue, pts, C, W, H, w, h } = E, i = Math.round(x); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; dernier = ''; }
    gl.uniform1f(U.h ??= gl.getUniformLocation(p, 'h'), C[1] > .5 && W > H ? 1 : 0); const [d0, d1] = J.chaines.find(c => r + i >= c[0] && r + i <= c[1]) ?? [r, r + n];
    for (let k = 0; k <= 64; k++) for (const j of k ? [i - k * sens, i + k * sens] : [i]) { const id = r + j, o = id >= d0 && id <= d1 && (S.get(id) ?? T.get(id)); if (!o) continue; // d'abord celle qu'on vient de passer : l'image n'avance jamais pour reculer ensuite
      ecarts.push(Math.abs(j - x)); const A = Math.abs(j - x) < 1e-6 || Math.abs(j - x) > 24 || !vue || !J.cam[id] ? FIXE : (Math.abs(j - x) > 1.5 ? suivi : calage)(vue, J.cam[id], pts), cle = [id, S.has(id), o.leger, A, C, W, H, w, h, E.tele ? [teleN, E.mains] : 0].join(); const vent = vue && Math.abs(E.air) > .02; if (cle === dernier && !vent && !venteux) return true; dernier = cle; venteux = vent;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.t); gl.viewport(0, 0, w, h); gl.uniform4f(U.r, C[0] / W, C[1] / H, C[2] / W, C[3] / H); gl.uniform3f(U.m, A[0], A[1], A[2]); gl.uniform3f(U.n, A[3], A[4], A[5]); gl.uniform2f(U.e, 1 / o.w, 1 / o.h); gl.uniform1f(U.k, S.has(id) ? 0 : J.net); gl.uniform1f(U.b, Math.min(1, Math.max(0, (1 - (C[1] + C[3]) / H) / .03))); gl.drawArrays(gl.TRIANGLES, 0, 3); if (E.tele && vue && pT) tele(); if (vent) air(); return true; }
    ecarts.push(99); return false;
  }
  function tic(t) { prevu = false; if (vu && !nA && !perdu && J?.air && allure < .05) preparerAir(), gl.useProgram(p), gl.bindBuffer(gl.ARRAY_BUFFER, quad);  const d = t - tAvant; tAvant = t; if (d > 25 && d < 120) { tard++; trou = Math.max(trou, Math.round(d)); } if (mort || perdu || !J) return; allure = allure * .7 + Math.min(40, Math.abs(ici - iciA)) * .3; iciA = ici; recoitTele(); if (E) { const ok = dessine(); if (ok && !vu) { vu = true; pret(); } } copie(); if (mort) return; arrets(); sert(); if (attente.length || allure > .05 || E?.air > .02 || [...B.values()].some(q => q.bmp)) reveille(); }
  return {
    get mort() { return mort; }, get etat() { ecarts.sort((a, b) => a - b); const e = { ecart: ecarts.length ? [.5, .9, 1].map(q => +ecarts[Math.round((ecarts.length - 1) * q)].toFixed(1)).join(' ') : '', textures: T.size, arrets: S.size, prets: J ? `${[...G.values()].filter(s => s.plein).length}/${J.groupes.flat().reduce((s, a) => s + Math.ceil((J.pas[a] - 1) / J.gop), 0)}` : '', copie: copies ? +(tCopies / copies).toFixed(1) : 0, pire: Math.round(pire), tard, trou }; copies = tCopies = pire = tard = trou = 0; ecarts.length = 0; return e; },
    async jeu(j) { // nouveau format d'écran : tout est téléchargé d'avance, en commençant par ce qui est à l'écran
      vide(); G = new Map(); J = j; vu = false; E = null; const L = [...j.groupes.map((as, i) => ({ as, u: `${j.f}${i}` })), ...j.legers.map((as, i) => ({ as, u: `l${j.f}${i}`, leger: 1 }))], loin = q => Math.min(...q.as.map(a => Math.abs(j.rang[a] - ici))); let un = true;
      const suite = async () => { while (L.length && J === j && !mort) { const rang = q => loin(q) + (q.leger ? 0 : un ? -1e6 : 1e4); L.sort((a, b) => rang(a) - rang(b)); un = false; if (j.eco && loin(L[0]) > 200) { await new Promise(r => setTimeout(r, 1500)); continue; } const q = L.shift(); let t; try { t = await paquetDe(`${j.base}v/${q.u}.json`); } catch { if ((q.rate = (q.rate ?? 0) + 1) < 5) { L.push(q); await new Promise(r => setTimeout(r, 800 * q.rate)); } continue; } if (J !== j) return;
        for (const a of q.as) { const v = t[a]; let o = 0; for (let k = 0; k < v.t.length; k += j.gop) { const s = v.t.slice(k, k + j.gop), i = j.rang[a] + 1 + k, g = { o, t: s, d: v.d, codec: v.codec, avcC: v.avcC, cle: v.cle }; let e = G.get(i); if (!e) G.set(i, e = { i, n: s.length }); e[q.leger ? 'leger' : 'plein'] = g; o += s.reduce((a, b) => a + b, 0); } } reveille(); } };
      suite(); suite();
    },
    tele(b) { if (b === teleB) return; if (teleKo || mort) return b.close?.(); teleB?.close?.(); teleB = b; reveille(); },
    montre(e) { E = e; if (!prevu && performance.now() - tAvant > 60) { iciA = e.r + e.x; allure = 0; } if (ici !== e.r + e.x) bouge = performance.now(); ici = e.r + e.x; sens = e.sens; reveille(); }
  };
}
