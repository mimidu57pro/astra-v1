// Astra V1 : le défilement est un film. Chaque image a été calculée à l'avance en lancer de rayons ;
// la page choisit la bonne, dessine les étiquettes et l'air par-dessus, et fait tourner le jeu sur la télé.
import { creerVideo } from './video.js?v=50ca1a38';
import { creerNatif } from './natif.js?v=50ca1a38';
import { creerJeu, ETAPES } from './jeu.js?v=50ca1a38';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, etroit = matchMedia('(max-aspect-ratio:1/1)');
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], racine = document.documentElement;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
const toile = $('#film'), g = toile.getContext('2d');
const COUL = ['#c23a1a', '#f0702a', '#f6b04a', '#f3e6cc'], NOIR = '#0b0706';
const D = await fetch('film.json?v=50ca1a38').then(r => r.json());   // chaînes d'images, caméras, points d'accroche

// ---------- Les images : lues et décodées à part (images.js). On garde prêtes celles qui entourent la lecture
let W = 1, H = 1, petit = false, F = 'd', dirty = 10, ici = 0, sens = 1, suite = [], rangDe = {}, tic = 0, enCours = 0, fond = 0;
const reserve = new Map(), eco = navigator.connection?.saveData;   // nom → { bmp, etat : 0 absente, 1 demandée, 2 prête, 9 introuvable }
// ---------- Qualité : trois niveaux, tous faits de vraies images. 0 haute, 1 moyenne, 2 légère
const N_ = navigator, coeurs = N_.hardwareConcurrency || 4, memoire = N_.deviceMemory || 8, reseau = N_.connection?.effectiveType || '4g', force = new URLSearchParams(location.search).get('q');
let niveau = force ? { haute: 0, moyenne: 1, legere: 2 }[force] ?? 0 : eco || /2g/.test(reseau) || coeurs <= 2 || memoire <= 2 ? 2 : reseau === '3g' || (memoire <= 4 && coeurs <= 4) ? 1 : 0, decodage = 0;
const FIN = [{ m: 3, d: 2 }, { m: 2.25, d: 1.5 }, { m: 1.6, d: 1 }], saut = n => niveau === 0 ? 1 : niveau === 1 ? (n >= 32 ? 2 : 1) : Math.max(1, Math.round(n / 16)); // une image sur combien
const image = u => { let q = reserve.get(u); if (!q) reserve.set(u, q = { bmp: null, etat: 0, vu: -999, rate: 0 }); return q; };
const attend = new Map(); let ouvrier = null, demandeN = 0, fil = Promise.resolve();
const base = new URL('.', import.meta.url).href;
try { ouvrier = new Worker(new URL('images.js?v=50ca1a38', import.meta.url), { type: 'module' }); } catch { }
const secours = () => { if (!ouvrier) return; ouvrier.terminate(); ouvrier = null; for (const f of attend.values()) f(undefined); attend.clear(); };
if (ouvrier) { ouvrier.onmessage = ({ data: [id, r, ms] }) => { if (ms > 0) decodage = decodage ? decodage * .9 + ms * .1 : ms; const f = attend.get(id); attend.delete(id); f?.(r); }; ouvrier.onerror = secours; }
const direct = async (u, seul) => { const { lire, clips } = await import('./images.js?v=50ca1a38'); if (seul === 'clip') return clips(u); const b = await lire(u); return seul === 'blob' ? b : seul ? 1 : (fil = fil.then(() => createImageBitmap(b), () => createImageBitmap(b))); };
async function demande(u, seul) { // sans ouvrier, une image à la fois sur le fil principal
  if (ouvrier) { const r = await new Promise(f => { attend.set(++demandeN, f); ouvrier.postMessage([demandeN, u, seul]); }); if (r !== undefined) return r; }
  return direct(u, seul).catch(() => null);
}
async function charge(u) {
  const q = image(u), f = F; if (q.etat) return; q.etat = 1; enCours++; const b = await demande(base + f + '/' + u); enCours--;
  if (f !== F || !b) { b?.close?.(); q.etat = f !== F ? 0 : ++q.rate > 2 ? 9 : 0; } else { q.bmp = b; q.etat = 2; q.vu = Math.max(q.vu, tic - 60); if (q.vu >= tic - 3) dirty = Math.max(dirty, 2); }
  pompe();
}
function decode(u) { const q = image(u); q.vu = tic; return q.bmp; }
function pompe() { // d'abord ce que l'écran réclame, puis ce qui vient dans le sens de la lecture ; le reste est seulement téléchargé
  const max = ouvrier ? 6 : 1; if (enCours >= max) return; let best = null, bd = 1e9; const loin = video ? 40 : 24;
  for (const u of suite) { const q = reserve.get(u.u); if (q?.etat || (u.k && u.k % saut(u.n))) continue; const e = (u.i - ici) * sens, d = q && q.vu >= tic - 1 ? Math.abs(e) * .01 : u.plus ? (Math.abs(e) < 5 ? Math.abs(e) : 1e9) : e >= 0 ? (e <= loin ? e : 1e9) : (-e <= loin / 2 ? -e * 2 : 1e9); if (d < bd) { bd = d; best = u.u; } }
  if (best) { charge(best); if (enCours < max) pompe(); return; }
  if (fond >= (ouvrier ? 4 : 1)) return; let loinD = 1e9, v = null; for (const u of suite) { if (u.lu || !u.tete) continue; const e = Math.abs(u.i - ici); if ((eco || niveau === 2) && e > 40) continue; if (e < loinD) { loinD = e; v = u; } }
  if (v) { const f = F; fond++; v.lu = 1; demande(base + F + '/' + v.u, 1).then(() => { if (f === F) fond--; pompe(); }); if (fond < 4) pompe(); }
}
function menage() { const n = video ? 44 : 26, pres = new Set(suite.filter(u => Math.abs(u.i - ici) <= (u.plus ? 5 : n)).map(u => u.u)); for (const [k, q] of reserve) if (q.bmp && tic - q.vu > 90 && !pres.has(k)) { q.bmp.close?.(); q.bmp = null; q.etat = 0; } }
const NB = a => D.pas?.[F]?.[a] ?? D.n[F], nom = (a, i) => i ? `${a}-${String(i).padStart(2, '0')}` : a;
// ---------- Passages en vidéo : la puce vidéo décode, la puce graphique garde. Sinon, les images une à une
let sale = true, fondPret = false, mesuresV = null; const arreteV = () => { if (!video) return; video = null; F = ''; mesure = ''; fondV.style.visibility = 'hidden'; sale = true; measure(); }, pretV = () => { fondPret = true; dirty = Math.max(dirty, 3); };
let fondV = $('#fond'); const filV = fondV => {
  const v = creerVideo(fondV, { pret: pretV, abandon: arreteV }); return v && { fil: 0, jeu: v.jeu, montre: v.montre, demande: () => { mesuresV = v.etat; } };
}, sansFil = () => { const c = fondV.cloneNode(); fondV.replaceWith(c); fondV = c; video = filV(c); if (!video) { video = {}; arreteV(); } else { F = ''; mesure = ''; measure(); } }; // sans fil à part, même affichage dans la page
const enNatif = etroit.matches && D.natif?.m && !['images', 'page'].includes(force); // sur téléphone, de vraies vidéos ; sur ordinateur, l'image suit la molette
let video = enNatif ? creerNatif($('#natif'), { lirePaquet: u => demande(u, 'clip'), lireImage: u => demande(u, 'blob'), reveille: () => { dirty = Math.max(dirty, 4); } }) : force === 'images' || (etroit.matches && !D.video?.m) ? null : (() => {
  if (fondV.transferControlToOffscreen && typeof Worker !== 'undefined') try { // l'affichage vit dans son propre fil
    if (force === 'page') throw 0; const w = new Worker(new URL('fond.js?v=50ca1a38', import.meta.url), { type: 'module' }), t = fondV.transferControlToOffscreen(); let fini = false; const stop = () => { if (!fini) { fini = true; w.terminate(); sansFil(); } }; w.onerror = stop; w.onmessage = ({ data: m }) => { if (m.pret) pretV(); else if (m.mort) stop(); else if (m.etat) mesuresV = m.etat; };
    w.postMessage({ toile: t }, [t]); return { fil: 1, jeu: j => w.postMessage({ jeu: j }), montre: e => w.postMessage({ montre: e }), demande: () => w.postMessage({ etat: 1 }) };
  } catch { }
  return filV(fondV);
})();
const REPERES = [-190, 190].flatMap(x => [-150, 150].flatMap(y => [0, 82].map(z => [x, y, z]))), tailleV = [1, 1]; let dernierV = '';
const segs = [], arretsN = []; { let p = 0; for (const c of D.chaines) c.forEach((a, j) => { arretsN.push({ id: a, pos: p }); if (j < c.length - 1) segs[p] = { a, b: c[j + 1], pos: p, i: p, n: D.natif?.m?.n[a] }; p++; }); } const posDe = Object.fromEntries(arretsN.map(q => [q.id, q.pos]));
function planN(a, b, u) { // téléphone : la vidéo avance d'elle-même, la page ne fait que poser les étiquettes dessus
  const n = a === b ? 0 : NB(a), x = u * n, M = D.cam.m, at = k => M[k <= 0 ? a : k >= n ? b : nom(a, k)], e = Math.floor(x), m0 = n ? at(e) : M[a], m1 = n ? at(e + 1) : m0; ici = rangDe[a] + x; if (m0 && m1) vue = m0.map((v, j) => lerp(v, m1[j], x - e));
  if (video.joue) return true; video.place(posDe[a] + (u >= 1 ? 1 : 0), [cadre.x, cadre.y, cadre.w, cadre.h]); return video.fixe(u >= 1 ? b : a);
}
function planV(a, b, u) { if (enNatif) return planN(a, b, u); // dit au fil d'affichage quel instant montrer ; il choisit l'image calculée la plus proche et la cale sur la caméra
  const n = a === b ? 0 : NB(a), x = u * n, r = rangDe[a], M = D.cam[F], at = k => M[k >= n ? b : nom(a, k)]; ici = r + x; const e = Math.max(0, Math.min(n - 1, Math.floor(x))), m0 = n ? at(e) : M[a], m1 = n ? at(e + 1) : m0; if (m0 && m1) vue = m0.map((v, j) => lerp(v, m1[j], x - e));
  const C = [cadre.x, cadre.y, cadre.w, cadre.h], cle = [r, x, sens, C, W, H, tailleV].join(); if (cle !== dernierV) { dernierV = cle; video.montre({ r, n, x, sens, vue, pts: chaineDe[a] === 1 ? D.tele : REPERES, C, W, H, w: tailleV[0], h: tailleV[1] }); } return fondPret;
}
function choisirJeu() { // ordinateur en paysage, mobile en portrait
  const f = etroit.matches ? 'm' : 'd'; petit = f === 'm'; if (f === F && suite.length) return; F = f; for (const q of reserve.values()) q.bmp?.close?.(); reserve.clear(); suite = []; fond = 0; rangDe = {}; const enV = video && (enNatif || D.video?.[f]); let i = 0; if (enNatif !== !!(f === 'm' && enNatif)) { location.reload(); return; }
  for (const ch of D.chaines) ch.forEach((a, j) => { const n = NB(a); if (!enV || !j || j === ch.length - 1 || LUM[a]) suite.push({ u: a, i, stop: 1, tete: 1 }); rangDe[a] = i++; if (j < ch.length - 1) for (let k = 1; k < n; k++) { const u = nom(a, k); if (!enV) suite.push({ u, i, k, n, tete: k === 1 }); rangDe[u] = i++; } });
  for (const u of D.plus) suite.push({ u, i: rangDe[D.pres[u]] + .5, plus: 1, tete: 1 });
  if (enNatif) { const par = {}; for (const q of segs) if (q) par[q.a] = q; video.jeu({ base, f, eco, groupes: D.natif.m.groupes, segs, par, arrets: arretsN }); return; }
  if (enV) { fondPret = false; dernierV = ''; const T = D.taille?.[f] ?? (f === 'm' ? [680, 1440] : [1280, 720]), cam = []; for (const u in D.cam[f]) if (u in rangDe) cam[rangDe[u]] = D.cam[f][u]; const lourd = T[0] * T[1] > 1.2e6; video.jeu({ base, f, eco, groupes: D.video[f], rang: rangDe, pas: Object.fromEntries(D.video[f].flat().map(a => [a, NB(a)])), arrets: D.chaines.flat().map(a => [rangDe[a], a]), cam, l: T[0], h: T[1], gop: D.gop ?? 8, net: lourd ? .08 : .2, nb: lourd ? 26 : 46, avant: lourd ? 9 : 18, apres: lourd ? 4 : 9 }); }
}
const chaineDe = Object.fromEntries(D.chaines.flatMap((c, i) => c.map(a => [a, i])));

// ---------- Cadrage : l'image couvre l'écran, l'objet garde sa place relative
const HAUT = { d: { hero: .075, heros: .06 }, m: { hero: .05, heros: .05, cotes: .07 } }; // ces plans remontent un peu pour laisser la place au texte
const cadre = { x: 0, y: 0, w: 1, h: 1 }; let vue = null, mx = 0, my = 0, px = 0, py = 0;
function cadrer(a, b, t, vie) {
  const r = F === 'd' ? 16 / 9 : 680 / 1440, z = 1 + .022 * vie, A = D.axe[F][a] ?? [.5, .5], B = D.axe[F][b] ?? [.5, .5], w = Math.max(W, H * r) * z, h = w / r;
  cadre.w = w; cadre.h = h; cadre.x = (W - w) * lerp(A[0], B[0], t) + px * vie; cadre.y = (H - h) * lerp(A[1], B[1], t) + py * vie - H * lerp(HAUT[F][a] ?? 0, HAUT[F][b] ?? 0, t);
}
function matrice(a, b, u) { const M = D.cam[F], n = NB(a), p = saut(n), i = Math.min(n, Math.round(u * n / p) * p); vue = i >= n ? M[b] : M[nom(a, i)]; } // le cadrage de l'image affichée, pas un cadrage intermédiaire
const ecr = (x, y, z) => { const m = vue, w = m[8] * x + m[9] * y + m[10] * z + m[11]; return [cadre.x + ((m[0] * x + m[1] * y + m[2] * z + m[3]) / w + 1) / 2 * cadre.w, cadre.y + (1 - (m[4] * x + m[5] * y + m[6] * z + m[7]) / w) / 2 * cadre.h]; };
const pose = (u, al = 1) => { const b = decode(u); if (!b) return false; g.globalAlpha = al; g.drawImage(b, cadre.x, cadre.y, cadre.w, cadre.h); const vide = H - cadre.y - cadre.h; if (vide > 0) g.drawImage(b, 0, b.height - 2, b.width, 1, cadre.x, cadre.y + cadre.h - 1, cadre.w, vide + 2); g.globalAlpha = 1; return true; };
function plan(a, b, u) { // montre la vraie image la plus proche de l'instant u du passage a → b : rien n'est fabriqué ni mélangé
  const n = NB(a), p = saut(n), i = a === b ? 0 : Math.min(n, Math.round(u * n / p) * p), at = k => k >= n ? b : nom(a, k); ici = rangDe[a] + (a === b ? 0 : i);
  if (a !== b) for (let k = 1; k <= 5; k++) { const j = i + k * p * sens; if (j >= 0 && j <= n) decode(at(j)); }
  if (pose(at(i))) return true; if (a === b) return false;
  for (let k = 1; k <= n; k++) for (const j of [i - k * sens, i + k * sens]) if (j >= 0 && j <= n && pose(at(j))) return true;
  return false;
}

// ---------- Changement d'acte : les bandes s'ouvrent en éventail depuis le coin
function eventail(p, avant, apres) {
  const cx = W * 1.04, cy = H * 1.12, l = Math.hypot(W, H) * .075, n = COUL.length, r = ease(p) * (Math.hypot(cx, cy) + l * n); avant(); const v = vue, c = { ...cadre };
  [...COUL].reverse().forEach((q, i) => { const k = r - l * i; if (k > 0) { g.fillStyle = q; g.beginPath(); g.arc(cx, cy, k, 0, 7); g.fill(); } });
  if (r > l * n) { g.save(); g.beginPath(); g.arc(cx, cy, r - l * n, 0, 7); g.clip(); apres(); g.restore(); if (p < .5) { vue = v; Object.assign(cadre, c); } }
}

// ---------- Défilement → suite d'arrêts
let keys = []; const films = $$('.film').map(el => ({ el, box: el.querySelector(':scope > div'), pas: [...el.querySelectorAll('.pas')], a: 0, b: 0, s: el.dataset.s.split(' '), pos: el.dataset.p?.split(' ').map(Number), seuils: el.dataset.t?.split(' ').map(Number) })), cur = { y: scrollY };
let mesure = '', finPage = 1, piedY = 1e9; const pied = $('footer'), jauge = $('#jauge'), bas = $('#bas');
function measure() { // la barre d'adresse du téléphone change la fenêtre sans cesse : on ne refait que ce qui a vraiment bougé
  const w = innerWidth, h = toile.clientHeight || innerHeight, long = racine.scrollHeight, cle = [w, h, long, devicePixelRatio, niveau].join(); if (cle === mesure) return; mesure = cle;
  W = w; H = h; choisirJeu(); const net3 = Math.min(devicePixelRatio || 1, FIN[niveau][F]), pr = video && petit ? Math.min(net3, Math.max(1.5, 1000 / W)) : net3, tw = Math.round(W * pr), th = Math.round(H * pr); tailleV[0] = Math.round(W * net3); tailleV[1] = Math.round(H * net3); sale = true; tele.cle = ''; if (toile.width !== tw || toile.height !== th) { toile.width = tw; toile.height = th; } g.setTransform(pr, 0, 0, pr, 0, 0); g.imageSmoothingQuality = petit ? 'medium' : 'high'; keys = []; finPage = Math.max(1, long - H); piedY = pied.getBoundingClientRect().top + scrollY;
  for (const f of films) { const r = f.el.getBoundingClientRect(); f.a = r.top + scrollY; f.b = f.a + Math.max(0, r.height - H); const n = f.s.length; if (n === 1) { keys.push([f.a, f.s[0]]); if (f.b > f.a) keys.push([f.b, f.s[0]]); } else f.s.forEach((s, i) => keys.push([lerp(f.a, f.b, f.pos?.[i] ?? i / (n - 1)), s])); }
  keys.sort((a, b) => a[0] - b[0]); if (enNatif && !lect) cur.y = pose1(measure.vu ? cur.y : scrollY); measure.vu = 1; dirty = 10;
}
const VOILE = { hero: 58, heros: 58, pile: 74, ferme: 66, refermee: 60, jeu: 60, cotes: 34 }, jeu = creerJeu(etroit.matches ? .6 : 1); let avantY = 0, anime = false, voileY = -1, prevT = 0, snap = false, allumeT = 0, noirci = false, focus = null; const fondu = {}; let expl = null, explP = null;
let cumulJeu = 0; const main = { g: 0, d: 0, s: 0 }, tele = { cle: '', zones: [] };

// ---------- Téléphone : le doigt choisit l'arrêt, le mouvement se joue d'un trait à 60 images/s
let lect = null, calme = 0, butAvant = 0; const noir = $('#noir'), SEUIL = .07, cadreEn = (a, b, t) => { const c = { ...cadre }; cadrer(a, b, t, 0); const r = [cadre.x, cadre.y, cadre.w, cadre.h]; Object.assign(cadre, c); return r; };
const pose1 = y => { for (let i = 0; i < keys.length - 1; i++) { const [A, B] = [keys[i], keys[i + 1]]; if (A[1] !== B[1] && y > A[0] && y < B[0]) return y - A[0] < (B[0] - A[0]) / 2 ? A[0] : B[0] + .01; } return y; }; // jamais entre deux arrêts
function avanceN(goal, dt, time) {
  if (snap || reduce) { if (!lect) cur.y = pose1(goal); return; }
  calme = goal === butAvant ? calme + dt : 0; butAvant = goal;
  if (lect) { const L = lect; if (L.saut) { L.t += dt; if (L.t > .2 && !L.fait) { L.fait = 1; cur.y = pose1(goal); } L.u = 0; if (L.fait) { L.A = L.B = [cur.y, keys.findLast(k => k[0] <= cur.y + .5)?.[1] ?? keys[0][1]]; if (L.t > .3) { noir.style.opacity = 0; lect = null; } } return; }
    const C = L.A[0] + SEUIL * (L.B[0] - L.A[0]), D_ = L.B[0] - SEUIL * (L.B[0] - L.A[0]);
    if (L.coupe) { if (L.s > 0 ? goal < C : goal > D_) L.s = -L.s, [L.y0, L.y1] = [cur.y, L.s > 0 ? L.B[0] : L.A[0]], L.u0 = L.u; L.u = clamp(L.u + L.s * dt / .8); const k = L.s > 0 ? (L.u - L.u0) / (1 - L.u0 || 1) : (L.u0 - L.u) / (L.u0 || 1); cur.y = lerp(L.y0, L.y1, clamp(k)); if (L.u === (L.s > 0 ? 1 : 0)) fini(L); return; }
    const p = video.avance(); L.u = L.s > 0 ? p : 1 - p; cur.y = lerp(L.y0, L.y1, clamp((p - L.p0) / (1 - L.p0 || 1))); if (p >= 1) { video.fin(); fini(L); return; }
    if (L.s > 0 ? goal < C : goal > D_) { const de = cadreEn(L.A[1], L.B[1], ease(L.u)), vers = cadreEn(L.A[1], L.B[1], L.s > 0 ? 0 : 1); if (video.retourne(de, vers)) { L.s = -L.s; L.y0 = cur.y; L.y1 = L.s > 0 ? L.B[0] : L.A[0]; L.p0 = L.s > 0 ? L.u : 1 - L.u; } } return; }
  const av = goal > cur.y, n = keys.length; let j = -1; if (av) { for (let i = 0; i < n - 1; i++) if (keys[i][0] >= cur.y - .6 && keys[i][1] !== keys[i + 1][1]) { j = i; break; } } else for (let i = n - 1; i > 0; i--) if (keys[i][0] <= cur.y + .6 && keys[i][1] !== keys[i - 1][1]) { j = i - 1; break; }
  const libre = y => { cur.y = Math.abs(y - cur.y) < .4 ? y : lerp(cur.y, y, 1 - Math.exp(-dt * 24)); if (cur.y !== y) dirty = 3; }; if (j < 0) { libre(goal); return; }
  const A = keys[j], B = keys[j + 1], h = B[0] - A[0]; if (av ? goal <= A[0] + SEUIL * h : goal >= B[0] - SEUIL * h) { libre(av ? Math.min(goal, A[0]) : Math.max(goal, B[0])); return; }
  let passages = 0; for (let i = 0; i < n - 1; i++) if (keys[i][1] !== keys[i + 1][1] && (av ? i >= j && goal > keys[i + 1][0] - h * .3 : i <= j && goal < keys[i][0] + h * .3)) passages++;
  dirty = 3; if (passages > 3) { if (calme > .07) { lect = { saut: 1, t: 0, A: [cur.y, keys[av ? j : j + 1][1]], u: 0 }; lect.B = lect.A; noir.style.opacity = 1; } return; } // un lien du menu : on y va directement
  const s = av ? 1 : -1, y1 = av ? B[0] : A[0], L = { A, B, s, u: av ? 0 : 1, u0: av ? 0 : 1, p0: 0, y0: cur.y, y1 };
  if (chaineDe[A[1]] !== chaineDe[B[1]]) { L.coupe = 1; lect = L; return; }
  const de = cadreEn(A[1], B[1], av ? 0 : 1), vers = cadreEn(A[1], B[1], av ? 1 : 0); if (video.lance(A[1], s, passages > 1 ? 1.5 : 1, de, vers)) lect = L; else if ((avanceN.attend = (avanceN.attend ?? 0) + dt) > 2.5) { avanceN.attend = 0; lect = { saut: 1, t: 0, A: [cur.y, av ? A[1] : B[1]], u: 0 }; lect.B = lect.A; noir.style.opacity = 1; } if (lect) avanceN.attend = 0;
}
const fini = L => { cur.y = L.y1; lect = null; if (L.s > 0) cur.y += .01; };

function frame(time) {
  const dt = Math.min(.05, Math.max(0, time - prevT)); prevT = time; tic++; const suit = (x, y, v = 9) => reduce || snap ? y : Math.abs(y - x) < .004 ? y : (dirty = Math.max(dirty, 2), lerp(x, y, 1 - Math.exp(-dt * v)));
  const goal = scrollY; if (enNatif) avanceN(goal, dt, time); else cur.y = reduce || snap ? goal : lerp(cur.y, goal, 1 - Math.exp(-dt * (petit ? 24 : 12))); if (goal !== avantY) sens = goal > avantY ? 1 : -1; avantY = goal; if (enNatif) { if (lect) dirty = 3; } else if (Math.abs(cur.y - goal) < .4) cur.y = goal; else dirty = 3; anime = false;
  let i = keys.findIndex(k => k[0] > cur.y); if (i < 0) i = keys.length; const A = lect ? lect.A : keys[Math.max(0, i - 1)], B = lect ? lect.B : keys[Math.min(keys.length - 1, i)], brut = lect ? lect.u : A === B ? 0 : clamp((cur.y - A[0]) / Math.max(1, B[0] - A[0])), a = A[1], b = B[1];
  const coupe = a !== b && chaineDe[a] !== chaineDe[b] && (!enNatif || !!lect?.coupe), pause = clamp((brut - .06) / .88), raw = coupe || enNatif ? (enNatif && !lect && A !== B && a !== b ? Math.round(brut) : brut) : lerp(pause, ease(pause), .6), /* la console se pose un instant à chaque arrêt, sur l'image la plus fine */ acte = s => s === 'hero' || s === 'heros' ? 1 : 0, vie = reduce || petit ? 0 : lerp(acte(a), acte(b), raw); px = suit(px, mx * -9, 4); py = suit(py, my * -6, 4);
  g.fillStyle = NOIR; let ok = true; const surV = video && !coupe; if (enNatif && toile.style.visibility !== (coupe || sale ? 'visible' : 'hidden')) toile.style.visibility = coupe || sale ? 'visible' : 'hidden'; const net = () => { if (surV) { if (sale) g.clearRect(0, 0, W, H); } else g.fillRect(0, 0, W, H); };
  const scene = (x, y, u) => { if (x === y) u = 0; cadrer(x, y, ease(u), vie); if (u === 0) y = x; if (enNatif && u === 1) { x = y; u = 0; } if (!surV && D.cam[F][x]) matrice(x, y, u);
    const fige = !coupe && y === 'jeu' && x === 'jeu' && !snap && [cadre.x, cadre.y, cadre.w, W, H, niveau].join(), partiel = fige && fige === tele.cle && image('jeu').bmp; if (partiel) { g.save(); g.beginPath(); const e = toile.width / W; for (const [x, y, w, h] of tele.zones) { const a = Math.floor(x * e), b = Math.floor(y * e); g.rect(a / e, b / e, (Math.ceil((x + w) * e) - a) / e, (Math.ceil((y + h) * e) - b) / e); } g.clip(); } // bords calés sur les pixels, sinon un filet apparaît // au salon, seuls la télé et les pouces changent
    net(); const vu = surV ? planV(x, y, u) : plan(x, y, u); ok = vu && ok; ok = lumieres(x, y, u, dt) && ok; ecran(x, y, u, time, dt); if (partiel) g.restore();
    if (fige && !partiel && image('jeu').bmp && vue && D.mains[F]) { const Q = D.tele.map(p => ecr(...p)), X = Q.map(q => q[0]), Y = Q.map(q => q[1]), m = 3; tele.zones = [[Math.min(...X) - m, Math.min(...Y) - m, Math.max(...X) - Math.min(...X) + 2 * m, Math.max(...Y) - Math.min(...Y) + 2 * m], ...Object.values(D.mains[F]).map(r => [cadre.x + r[0] * cadre.w - 1, cadre.y + r[1] * cadre.h - 1, r[2] * cadre.w + 2, r[3] * cadre.h + 2])]; }
    tele.cle = fige && image('jeu').bmp ? fige : ''; };
  if (coupe) { tele.cle = ''; decode(a); decode(b); eventail(raw, () => scene(a, a, 0), () => scene(b, b, 0)); ici = raw < .5 ? rangDe[a] : rangDe[b]; } else scene(a, b, raw);
  if (!coupe) for (const k in D.fiche) { const v = fondu[k] = suit(fondu[k] ?? 0, focus === k && (a === 'cotes' || b === 'cotes') && (a === b || raw > .85 || (a === 'cotes' && raw < .15)) ? 1 : 0, 11); if (v > .01) pose(D.fiche[k], v); }
  if (!coupe) air(((a === 'air' ? 1 - raw : 0) + (b === 'air' ? raw : 0)) || (a === 'air' && b === 'air' ? 1 : 0), time);
  sale = coupe || chaineDe[a] === 1 || Object.values(LUM).some(L => L.k > 0) || a === 'air' || b === 'air' || Object.values(fondu).some(v => v > .01);
  if (ok && !racine.classList.contains('pret')) racine.classList.add('pret'); if (tic % 60 === 0) menage(); pompe();
  const cotesK = coupe ? (a === 'cotes' ? clamp(1 - raw * 9) : 0) : (a === 'cotes' ? 1 - raw : 0) + (b === 'cotes' ? raw : 0) || (a === 'cotes' ? 1 : 0); if (petit) { const bord = s => VOILE[s] ?? (chaineDe[s] === 1 ? 62 : 40); const v = Math.round(lerp(bord(a), bord(b), raw) * H / 100); if (v !== voileY) bas.style.transform = `translate3d(0,${voileY = v}px,0)`; } etiquettes(a, b, a === b ? 0 : raw, coupe); cotes(cotesK * (1 - Math.max(0, ...Object.values(fondu)))); textes();
  // l'explorateur, seule partie en 3D directe
  const f = films.at(-1), pr = f.a - cur.y; if (pr < H * 7 && !explP && fondPret | !video) explP = import('./explorateur.js?v=50ca1a38').then(m => { expl = m; dirty = 10; }).catch(e => { console.error(e); racine.classList.add('sans3d'); });
  expl?.montrer(b === 'explorer' ? a === b ? 1 : clamp(raw * 4 - 3) : 0);
}

// ---------- La lumière : pièce et LED calculées à part. On rejoue l'allumage, LED par LED, en partant du bouton
const lueur = document.createElement('canvas'), gl = lueur.getContext('2d'), voyant = $('#voyant');
const LUM = { hero: { r: 0, l: 0, suite: t => [t > 2.7 ? 1 : 0, t > .55] }, facade: { r: 1, l: 1, suite: t => [t > .7 ? 0 : 1, true] }, bouton: { r: 1, l: 1, suite: t => [t > .15 ? .42 : 1, t > 1.1] }, allume: { r: 1, l: 1, suite: t => [1, t > .7] } };
for (const s in LUM) Object.assign(LUM[s], { t: 0, k: 0, piece: null, marche: null });
const PAS_L = 8; const proche = (s, a, b, u) => a === s && b === s ? 1 : a === s ? clamp(1 - u * PAS_L) : b === s ? clamp(1 - (1 - u) * PAS_L) : 0;
function lumieres(a, b, u, dt) {
  let ok = true, vu = null;
  for (const s in LUM) {
    const L = LUM[s], k = L.k = proche(s, a, b, u); if (!k) { if (L.t) Object.assign(L, { t: 0, r: 1, l: 1, piece: null, marche: null, fait: 1 }); continue; } vu = L;
    const pret = ['off', 'noir', 'nuit'].every(x => (s === 'allume' && x !== 'off') || decode(`${s}-${x}`)) && !!decode(s); if (!pret) { if (s === 'hero' && !L.fait && !['', '-off', '-noir', '-nuit'].some(x => image(s + x).etat === 9)) ok = false; continue; }
    L.t += dt; let [r, l] = reduce || (s === 'hero' && L.fait) ? [1, true] : L.suite(L.t); if (L.piece !== null) r = L.piece; if (L.marche !== null) l = L.marche;
    if (snap) { [L.r, L.l] = window.astra.fige ?? [r, +l]; L.monte = true; } else { L.r += clamp(r - L.r, -dt / .9, dt / 1.3); L.l += clamp(l - L.l, -dt / .22, dt / 1.05); L.monte = l; if (L.t < 4 || L.r !== r || L.l !== +l) dirty = Math.max(dirty, 3); }
    const R = ease(clamp(L.r)); if (R > .999 && L.l > .999) continue; const nuit = s !== 'allume', C = cadre;
    if (nuit && k > .999 && L.l > .999) { pose(s + '-nuit'); if (R > .001) pose(s, R); continue; } // LED toutes allumées : deux images suffisent
    if (nuit && R < .999) pose(s + '-noir', k); pose(s + '-off', (nuit ? R : 1) * k); if (L.l <= .001) continue;
    if (lueur.width !== Math.ceil(W) || lueur.height !== Math.ceil(H)) { lueur.width = Math.ceil(W); lueur.height = Math.ceil(H); }
    gl.globalCompositeOperation = 'source-over'; gl.globalAlpha = 1; gl.clearRect(0, 0, W, H); if (nuit) gl.drawImage(image(s + '-nuit').bmp, C.x, C.y, C.w, C.h); gl.globalAlpha = nuit ? R : 1; gl.drawImage(image(s).bmp, C.x, C.y, C.w, C.h); gl.globalAlpha = 1;
    if (L.monte !== false && L.l < 1) { const x = lerp(.95, -.35, L.l), G = gl.createLinearGradient(C.x + x * C.w, 0, C.x + (x + .3) * C.w, 0); for (let i = 0; i <= 6; i++) G.addColorStop(i / 6, `rgba(0,0,0,${ease(i / 6)})`); gl.globalCompositeOperation = 'destination-in'; gl.fillStyle = G; gl.fillRect(0, 0, W, H); }
    g.globalAlpha = k * (L.monte === false ? ease(L.l) : L.l > .3 && L.l < .345 ? .3 : 1); g.drawImage(lueur, 0, 0, W, H); g.globalAlpha = 1;
  }
  const on = vu ? vu.l > .35 : a !== 'soir'; if (voyant.on !== on) voyant.classList.toggle('on', voyant.on = on); pilotes(vu, a, b); return ok;
}
const pieces_ = $$('.piece'), interr = $('#interrupteur'); let ici_ = null;
const bascule = on => { for (const e of pieces_) if (e.on !== on) { e.on = on; e.setAttribute('aria-checked', on); e.lastElementChild.textContent = on ? 'Éteindre la pièce' : 'Allumer la pièce'; } };
function pilotes(L, a, b) { // le vrai bouton de la console répond, et la pièce s'éteint pour voir les LED
  const s = a === b || L?.k === 1 ? a : null, actif = L && (s === 'hero' || s === 'facade' || s === 'bouton') && L.k > .9 && vue; ici_ = actif ? L : null; interr.style.visibility = actif ? 'visible' : 'hidden'; if (!actif) { bascule(true); return; }
  const [x, y] = ecr(151, -166, 29), q = ecr(162, -166, 29), d = Math.max(44, Math.abs(q[0] - x) * 3); interr.style.width = interr.style.height = d + 'px'; interr.style.transform = `translate(${x - d / 2}px,${y - d / 2}px)`; interr.setAttribute('aria-pressed', L.l > .5);
  bascule(L.piece === null ? L.r > .5 : L.piece > .5);
}
interr.addEventListener('click', () => { if (ici_) { ici_.marche = !(ici_.l > .5); dirty = 30; } }); $$('.piece').forEach(e => e.addEventListener('click', () => { if (ici_) { ici_.piece = (ici_.piece ?? ici_.r) > .5 ? 0 : 1; if (ici_.marche === null) ici_.marche = true; dirty = 30; } }));

// ---------- L'air : 46 filets projetés avec la caméra de l'image
const TEINTES = Array.from({ length: 44 }, (_, i) => { const u = i / 43, m = (p, q, t) => p.map((v, j) => lerp(v, q[j], t)); return m(m([60, 150, 255], [215, 215, 220], clamp((u - .36) / .2)), [255, 92, 26], clamp((u - .56) / .2)).map(Math.round).join(); });
function air(k, time) {
  if (k < .02 || !vue) return; const tt = reduce ? 3 : time, n = 44, e = cadre.h / 900, pas = petit ? 7 : 1, seuil = petit ? .05 : -1; g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = petit ? 'butt' : 'round'; if (!reduce) { dirty = 2; anime = true; }
  D.air.forEach((P, q) => {
    const X = [], Y = [], v = .8 + (q * .71 % 1) * .5, ph = q * .377 % 1; for (let i = 0; i < n; i++) { const p = ecr(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); X.push(p[0]); Y.push(p[1]); }
    const trait = (i, z, l) => { const u = (i + z) / 2 / (n - 1), bord = clamp(u / .08) * clamp((1 - u) / .12); g.strokeStyle = `rgba(${TEINTES[Math.round(u * 43)]},${((.07 + .75 * l) * bord * k).toFixed(3)})`; g.lineWidth = (1.1 + 1.9 * l) * e; g.beginPath(); g.moveTo(X[i], Y[i]); for (let m = i + 1; m <= z; m++) g.lineTo(X[m], Y[m]); g.stroke(); };
    let debut = 0; for (let i = 0; i < n - 1; i++) { // le filet pâle se trace par tronçons, la goutte brillante point par point
      const u = i / (n - 1); if (u > k * 1.12) break; const f = ((u * 2.6 - tt * .42 * v + ph) % 1 + 1) % 1, l = f ** 4;
      if (petit && i - debut >= pas - 1 || i === n - 2) { if (petit) trait(debut, i + 1, 0); debut = i + 1; } if (l > seuil) trait(i, i + 1, l);
    }
  });
  g.restore();
}

// ---------- La télé du salon : le jeu est dessiné dans l'écran de l'image, puis les mains par-dessus
function ecran(a, b, u, time, dt) {
  if (!chaineDe[a] || D.chaines[chaineDe[a]][0] !== 'soir') return; const alT = a === 'jeu' || (a === 'allume' && b === 'jeu') || (LUM.allume.k > 0 && LUM.allume.l > .8); if (!alT) { jeu.tick(dt, false); return; }
  if (jeu.auto && a === 'jeu') { const f = films.find(f => f.el === zone), v = f.seuils.at(-1), i = Math.floor(clamp(((cur.y - f.a) / (f.b - f.a) - v) / (1 - v), 0, .9999) * ETAPES.length); if (i !== defile) jeu.choisir(defile = i); }
  manette(); cumulJeu += dt; if (petit && !snap && cumulJeu < .03) { dirty = 2; anime = jeu.auto; } else if (jeu.tick(snap ? Math.max(dt, .05) : Math.min(.1, cumulJeu), (cumulJeu = 0, true))) { dirty = 2; anime = jeu.auto; } if (!vue) return; const Q = D.tele.map(p => ecr(...p)); if (Q.some(p => !isFinite(p[0]))) return;
  const pente = Math.max(Math.abs(Q[1][1] - Q[0][1]), Math.abs(Q[2][1] - Q[3][1])), n = pente < 1.5 ? 1 : Math.round(clamp(pente / (petit ? 1.2 : 1), 6, petit ? 48 : 64)), // assez de bandes pour que la pente ne fasse pas d'escalier
    c = jeu.c, hg = Math.hypot(Q[0][0] - Q[3][0], Q[0][1] - Q[3][1]), hd = Math.hypot(Q[1][0] - Q[2][0], Q[1][1] - Q[2][1]); g.save(); g.beginPath(); [0, 1, 2, 3].forEach(k => g[k ? 'lineTo' : 'moveTo'](...Q[k])); g.clip(); g.imageSmoothingEnabled = jeu.hd;
  const pt = (s, t) => { const q = s * hg / (s * hg + (1 - s) * hd), x0 = lerp(Q[0][0], Q[1][0], q), y0 = lerp(Q[0][1], Q[1][1], q), x1 = lerp(Q[3][0], Q[2][0], q), y1 = lerp(Q[3][1], Q[2][1], q); return [lerp(x0, x1, t), lerp(y0, y1, t)]; }; // perspective : le bord le plus haut est le plus proche
  for (let i = 0; i < n; i++) { const p0 = pt(i / n, 0), p1 = pt((i + 1) / n, 0), p2 = pt(i / n, 1), sw = c.width / n; g.save(); g.transform((p1[0] - p0[0]) / sw, (p1[1] - p0[1]) / sw, (p2[0] - p0[0]) / c.height, (p2[1] - p0[1]) / c.height, p0[0], p0[1]); g.drawImage(c, i * sw, 0, sw, c.height, 0, 0, sw + (i < n - 1 ? 1.2 : 0), c.height); g.restore(); }
  g.restore(); g.save(); g.beginPath(); [0, 1, 2, 3].forEach(k => g[k ? 'lineTo' : 'moveTo'](...Q[k])); g.clip(); const [x0, y0] = Q[0], [x1, y1] = Q[2], G = g.createLinearGradient(x0, y0, x1, y1); G.addColorStop(0, '#fff1dc14'); G.addColorStop(.35, '#fff1dc05'); G.addColorStop(.36, '#0000'); g.fillStyle = G; g.fill(); if (!jeu.hd) { g.fillStyle = '#0000001c'; const pas = (y1 - y0) / jeu.c.height; if (pas > 2) for (let y = y0; y < y1; y += pas) g.fillRect(Math.min(x0, Q[3][0]) - 2, y + pas * .62, x1 - x0 + 4, pas * .38); } g.restore();
  if (D.mains[F] && a === 'jeu' && u === 0) { const v = 1 - Math.exp(-dt * 20), dir = jeu.dir ?? 0; main.g = lerp(main.g, dir < 0 ? 1 : 0, v); main.d = lerp(main.d, dir > 0 ? 1 : 0, v); main.s = lerp(main.s, jeu.saut ? 1 : 0, v * 1.3); mains(); }
}
function mains() { // les pouces : trois découpes de la même image, posées par-dessus
  for (const [u, al] of [['mains-g', main.g], ['mains-d', main.d], ['mains-s', main.s]]) { const r = D.mains[F]?.[u], bm = r && decode(u); if (!bm || al < .02) continue; g.globalAlpha = al; g.drawImage(bm, cadre.x + r[0] * cadre.w, cadre.y + r[1] * cadre.h, r[2] * cadre.w, r[3] * cadre.h); g.globalAlpha = 1; }
}

// ---------- Textes : fixes, ils apparaissent et s'effacent
function textes() {
  const y = cur.y;
  for (const f of films) {
    const k = clamp((y - (f.a - H * .30)) / (H * .22)) * clamp((f.b + H * .30 - y) / (H * .22)), o = f.el.id === 'haut' ? clamp((f.a + H * .34 - y) / (H * .24)) : f.el.id === 'explorer' ? clamp((y - (f.a - H * .3)) / (H * .22)) : k;
    if (f.o !== o) { f.o = o; f.box.style.opacity = o; f.box.style.visibility = o > .02 ? 'visible' : 'hidden'; f.box.classList.toggle('vif', o > .6); }
    if (f.pas.length && o > 0) { const u = clamp((y - f.a) / Math.max(1, f.b - f.a)) * (f.pas.length - 1), i = Math.round(u + (f.el.dataset.avance ? .3 : 0)), j = f.seuils ? f.seuils.filter(v => v <= (y - f.a) / Math.max(1, f.b - f.a)).length : Math.min(f.pas.length - 1, i); if (f.i !== j) { f.i = j; f.pas.forEach((e, q) => e.classList.toggle('on', q === j)); f.el.dispatchEvent(new CustomEvent('pas', { detail: j })); } }
  }
 jauge.style.transform = `translate3d(${((clamp(y / finPage) - 1) * 100).toFixed(2)}%,0,0)`;
}

// ---------- Étiquettes et cotes, dessinées par-dessus l'image
const NS = 'http://www.w3.org/2000/svg', layer = $('#tags'), svg = $('#traits');
const TAGS = { pile: D.pile, coupe1: [[[95, -30, 40], 'Ventilateur 80 mm'], [[-30, -30, 22], 'Carte mère'], [[-110, -30, 55], 'Capot à ailettes']], coupe2: [[[-131, 78, 34], 'Turbine d’origine'], [[-60, 74, 28], 'Caloducs en cuivre'], [[110, 74, 16], 'SSD']] };
const tags = Object.entries(TAGS).flatMap(([set, l]) => l.map(([p, txt, id]) => { const e = document.createElement(id ? 'a' : 'span'); if (id) e.href = '#c-' + id; e.textContent = txt; layer.append(e); const l = document.createElementNS(NS, 'path'), d = document.createElementNS(NS, 'circle'); d.setAttribute('r', 3.5); svg.append(l, d); return { set, p, e, l, d }; }));
function etiquettes(a, b, t, coupe) {
  for (const set in TAGS) {
    const k = coupe ? 0 : clamp((a === set ? 1 - t * 5 : 0) + (b === set && a !== b ? t * 5 - 4 : 0)), L = TAGS[set].tags ??= tags.filter(q => q.set === set), montre = !!(!(petit && set !== 'pile') && k > .02 && vue); if (!montre && L.cache) continue; L.cache = !montre;
    for (const q of L) { q.e.style.opacity = q.l.style.opacity = q.d.style.opacity = k; q.e.style.visibility = q.l.style.visibility = q.d.style.visibility = montre ? 'visible' : 'hidden'; } if (!montre) continue;
    const Q = L.map(q => { const w = ecr(...q.p); return { q, x: w[0], y: w[1] }; });
    const deux = set === 'pile'; Q.sort((m, n) => m.y - n.y); const col = deux ? [Q.filter((_, i) => i % 2 === 0), Q.filter((_, i) => i % 2)] : [[], Q], gx = petit ? 14 : Math.max(24, W / 2 - 560);
    if (deux) col.forEach((c, side) => { let y = 100; c.forEach(m => { m.ly = Math.max(y, m.y - 6); y = m.ly + (petit ? 40 : 54); const w = m.q.w ??= m.q.e.offsetWidth, x = side ? W - gx - w : gx, ex = side ? x - 6 : x + w + 6; m.q.e.style.transform = `translate(${x}px,${m.ly - 18}px)`; m.q.l.setAttribute('d', `M${ex} ${m.ly}H${lerp(ex, m.x, .4)}L${m.x} ${m.y}`); m.q.d.setAttribute('cx', m.x); m.q.d.setAttribute('cy', m.y); }); });
    else Q.sort((m, n) => m.x - n.x).forEach((m, i) => { const ly = H * .2 + (i % 2) * 48, w = m.q.w ??= m.q.e.offsetWidth, x = clamp(m.x - w / 2, 16, W - w - 16); m.q.e.style.transform = `translate(${x}px,${ly - 18}px)`; m.q.l.setAttribute('d', `M${clamp(m.x, x + 12, x + w - 12)} ${ly + 20}L${m.x} ${m.y}`); m.q.d.setAttribute('cx', m.x); m.q.d.setAttribute('cy', m.y); });
  }
}
const COTES = [['380 mm', [-190, -205, -6.7], [190, -205, -6.7], [0, -10, 0]], ['297 mm', [216, -162, -6.7], [216, 135, -6.7], [10, 0, 0]], ['82 mm', [200, 135, -6.7], [200, 135, 75.4], [10, 0, 0]]].map(([txt, p, q, n]) => { const e = document.createElement('span'); e.className = 'cote'; e.textContent = txt; layer.append(e); const l = document.createElementNS(NS, 'path'); l.setAttribute('class', 'cote'); svg.append(l); return { p, q, n, e, l }; });
function cotes(k) {
  k = ease(clamp(k * 1.4 - .4)); if (k < .02 && COTES.cache) return; COTES.cache = k < .02; for (const c of COTES) { c.e.style.opacity = clamp(k * 3 - 2); c.e.style.visibility = c.l.style.visibility = k > .02 && vue ? 'visible' : 'hidden'; if (k < .02 || !vue) continue; const m = c.p.map((v, j) => (v + c.q[j]) / 2), at = (s, o = 0) => ecr(...c.p.map((v, j) => lerp(m[j], s ? c.q[j] : v, k) + c.n[j] * o)), A = at(0), B = at(1), f = p => p.map(v => v.toFixed(1)).join(' ');
    c.l.setAttribute('d', `M${f(A)}L${f(B)}M${f(at(0, -.7))}L${f(at(0, .7))}M${f(at(1, -.7))}L${f(at(1, .7))}`); const w = c.w ??= c.e.offsetWidth; c.e.style.transform = `translate(${clamp((A[0] + B[0]) / 2 - w / 2, 8, W - w - 8)}px,${(A[1] + B[1]) / 2 - 15}px)`; }
}

// ---------- Fiche : chaque ligne éclaire sa pièce
let epingle = null; $$('#fiche [data-f]').forEach(b => { const f = b.dataset.f, set = v => { focus = v; if (v) { decode(D.fiche[v]); pompe(); } $$('#fiche [data-f]').forEach(q => q.setAttribute('aria-pressed', q.dataset.f === v)); dirty = 40; }; b.addEventListener('pointerenter', e => e.pointerType === 'mouse' && set(f)); b.addEventListener('pointerleave', e => e.pointerType === 'mouse' && set(epingle)); b.addEventListener('click', () => { epingle = epingle === f ? null : f; set(epingle); }); });

// ---------- Jouer
const zone = $('#jouer'), T = { ArrowLeft: 'gauche', ArrowRight: 'droite', ArrowUp: 'saut', ' ': 'saut', Enter: 'saut', a: 'gauche', q: 'gauche', d: 'droite', z: 'saut', w: 'saut', b: 'retour', Backspace: 'retour' }; let defile = -1;
const versEcran = (i, doux) => { const f = films.find(f => f.el === zone), v = f.seuils.at(-1); defile = i; scrollTo({ top: lerp(f.a, f.b, v + (1 - v) * (i + .5) / ETAPES.length), behavior: doux && !reduce ? 'smooth' : 'auto' }); };
const joue = v => { jeu.auto = !v; zone.classList.toggle('joue', v); $('#jouer-btn').textContent = v ? 'Poser la manette' : 'Prendre la manette'; if (v) { const f = films.find(f => f.el === zone), u = (scrollY - f.a) / (f.b - f.a); if (u < f.seuils.at(-1) || u > 1.01) versEcran(jeu.sel, true); } else versEcran(jeu.sel); for (const k in jeu.keys) jeu.keys[k] = 0; };
const fiche = i => { $('#ecran-titre').textContent = ETAPES[i].titre; $('#ecran-texte').textContent = ETAPES[i].texte; $('#ecran-n').textContent = `${i + 1} / ${ETAPES.length}`; }; fiche(0); jeu.change = fiche;
$$('[data-ecran]').forEach(b => b.addEventListener('click', () => { const i = clamp(jeu.sel + (b.dataset.ecran === '+' ? 1 : -1), 0, ETAPES.length - 1); jeu.choisir(i); versEcran(i); }));
let mAvant = {}; function manette() { let p = null; try { p = [...navigator.getGamepads()].find(q => q?.connected); } catch { } if (!p) return; const b = i => p.buttons[i]?.pressed, k = { gauche: b(14) || p.axes[0] < -.45, droite: b(15) || p.axes[0] > .45, saut: b(0), retour: b(1) }; for (const q in k) { if (k[q] !== !!mAvant[q]) { if (k[q] && jeu.auto) joue(true); jeu.keys[q] = +k[q]; } } mAvant = k; dirty = 2; }
let ac = null, muet = true; jeu.son = f => { if (muet || jeu.auto) return; ac ??= new AudioContext(); const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime; o.type = 'square'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.35, t + .08); v.gain.setValueAtTime(.035, t); v.gain.exponentialRampToValueAtTime(.0004, t + .13); o.connect(v).connect(ac.destination); o.start(t); o.stop(t + .14); };
$('#jouer-btn').addEventListener('click', () => joue(jeu.auto)); $('#son').addEventListener('click', e => { muet = !muet; e.currentTarget.setAttribute('aria-pressed', !muet); e.currentTarget.textContent = muet ? 'Son coupé' : 'Son activé'; });
addEventListener('keydown', e => { if (jeu.auto) return; if (e.key === 'Escape' && !jeu.enJeu()) return joue(false); if (e.key === 'Escape') { jeu.lancer(false); return; } const k = T[e.key] ?? T[e.key.toLowerCase()]; if (k && !((e.key === ' ' || e.key === 'Enter') && e.target.matches('button') && e.target.id !== 'jouer-btn')) { jeu.keys[k] = 1; e.preventDefault(); } }); addEventListener('keyup', e => { const k = T[e.key] ?? T[e.key.toLowerCase()]; if (k) { jeu.keys[k] = 0; if (!jeu.auto) e.preventDefault(); } });
$$('#pad button').forEach(b => { const k = b.dataset.k, on = v => e => { e.preventDefault(); jeu.keys[k] = v; b.classList.toggle('bas', !!v); }; b.addEventListener('pointerdown', on(1)); for (const q of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(q, on(0)); b.addEventListener('contextmenu', e => e.preventDefault()); });

// ---------- Aller à une couche ou à une étape
const versPas = (f, i) => scrollTo({ top: lerp(f.a, f.b, f.pos?.[i] ?? i / (f.s.length - 1)), behavior: reduce ? 'auto' : 'smooth' });
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#c-"]'); if (a) { e.preventDefault(); versPas(films.find(f => f.el.id === 'couches'), D.pile.findIndex(c => c[2] === a.hash.slice(3)) + 2); } const m = e.target.closest('[data-etape]'); if (m) { const f = films.find(f => f.el.id === 'fabriquer'); versPas(f, clamp((f.i ?? 0) + (m.dataset.etape === '+' ? 1 : -1), 0, f.s.length - 1)); } });
addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || reduce) return; mx = e.clientX / W * 2 - 1; my = e.clientY / H * 2 - 1; if (cur.y < H * 2) dirty = Math.max(dirty, 3); }, { passive: true });

// ---------- Arrêts : la page se pose d'elle-même là où l'image est la plus fine, dans le sens du geste
for (const f of films) { const n = f.s.length, v = f.seuils?.at(-1), L = f.el === zone ? [0, .11, 290 / 1400, ...ETAPES.map((_, i) => v + (1 - v) * (i + .5) / ETAPES.length)] : n === 1 ? [.5] : f.s.map((_, i) => i / (n - 1)); // la moitié d'une rubrique à une seule image, sinon chaque image
  L.forEach((u, i) => { const c = document.createElement('i'); c.className = f.el === zone && i > 3 ? 'cran libre' : 'cran'; c.style.top = `calc((100% - 100lvh) * ${u.toFixed(4)})`; f.el.append(c); }); f.crans = L; }
const arrets = () => [...films.flatMap(f => f.crans.map(u => lerp(f.a, f.b, u))), piedY].sort((a, b) => a - b);
let geste = false, doigts = 0, repos = 0, yAvant = scrollY, vers = 1; const touche = e => { doigts = e.touches.length; geste = true; if (!doigts) attendre(); };
function attendre() { clearTimeout(repos); repos = setTimeout(poser, 130); }
function poser() { if (reduce || !geste || doigts || !jeu.auto) return; geste = false; const y = scrollY, L = arrets(), j = L.findIndex(v => v > y + 3); if (j < 1 || y - L[j - 1] <= 3) return;
  const bas = L[j - 1], haut = L[j], part = (vers > 0 ? y - bas : haut - y) / (haut - bas); scrollTo({ top: Math.round((vers > 0) === (part > .06) ? haut : bas), behavior: 'smooth' }); }
for (const t of ['touchstart', 'touchend', 'touchcancel']) addEventListener(t, touche, { passive: true }); for (const t of ['wheel', 'keydown']) addEventListener(t, () => { geste = true; }, { passive: true });
addEventListener('scroll', () => { const y = scrollY; if (y !== yAvant) vers = y > yAvant ? 1 : -1; yAvant = y; attendre(); }, { passive: true });

// ---------- Boucle : on ne dessine que si quelque chose bouge
measure(); addEventListener('resize', measure); new ResizeObserver(measure).observe(document.body); addEventListener('scroll', () => { dirty = 4; }, { passive: true });
let juge = !!force || enNatif, fixe = false, dernier = 0, lentes = 0, vues = 0, total = 0, avantMoy = 0, bonnes = 0;
const boucle = ms => {
  requestAnimationFrame(boucle); if (fixe) return; const y = scrollY; if (dirty <= 0 || y >= piedY) { prevT = ms / 1000; dernier = 0; return; }
  if (petit && anime && y === cur.y && ms - dernier < 30) return; // à l'arrêt, la télé et l'air se contentent de 30 images par seconde
  const d = ms - dernier; if (!juge && dernier && y !== cur.y && d < 250) { total += d; if (d > 24) lentes++; if (++vues >= 40) { const moy = total / vues; // la fluidité mesurée a le dernier mot
    if (avantMoy && moy > avantMoy * .92) { niveau--; juge = true; measure(); } // baisser n'a rien changé : on rend la qualité
    else if (niveau < 2 && (lentes > 16 || decodage > 34)) { avantMoy = moy; bonnes = 0; niveau++; measure(); }
    else if (lentes < 3 && ++bonnes >= 3) { if (!avantMoy && niveau && !eco && reseau === '4g' && decodage < 14) { niveau--; bonnes = 0; measure(); } else juge = true; } total = lentes = vues = 0; } }
  dernier = ms; dirty--; frame(ms / 1000);
};
requestAnimationFrame(boucle);
const pretes = async t => { fixe = snap = true; cur.y = scrollY; for (let i = 0; i < 400; i++) { frame(t); await new Promise(r => setTimeout(r, 25)); if (enCours === 0) break; } frame(t); frame(t + .05); };
window.astra = { arretsY: () => arrets(), get lect() { return lect; }, get video() { return video && { etat: enNatif ? video.etat : mesuresV, demande: video.demande }; }, get niveau() { return niveau; }, get decodage() { return decodage; }, LUM, films, jeu, joue, cur, pretes, reserve, get explP() { return explP; }, get expl() { return expl; }, libre() { fixe = snap = false; dirty = 10; } };

// ---------- ?mesure dans l'adresse : la fluidité réelle de chaque rubrique, pour régler le site sur un vrai téléphone
if (new URLSearchParams(location.search).has('mesure')) { const o = document.body.appendChild(document.createElement('pre')); o.style.cssText = 'position:fixed;left:8px;right:8px;top:64px;z-index:99;margin:0;padding:8px 10px;background:#000c;color:#ffd9a0;font:11.5px/1.4 ui-monospace,monospace;border-radius:8px;pointer-events:none;white-space:pre-wrap'; const R = new Map(); let p = 0, y0 = scrollY;
  const f = t => { const y = scrollY, d = t - p; if (p && y !== y0 && d < 1500) { const q = films.findLast(f => f.a - H * .5 <= y)?.el.id ?? 'haut', k = y >= piedY ? 'pied' : q, r = R.get(k) ?? { n: 0, t: 0, tard: 0, pire: 0 }; r.n++; r.t += d; if (d > 25) r.tard++; r.pire = Math.max(r.pire, d); R.set(k, r); } y0 = y; p = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
  setInterval(() => { const e = mesuresV, i3 = expl?.essai.infos; video?.demande(); const L = [...R].map(([k, r]) => `${k.padEnd(10)}${String(Math.round(1000 * r.n / r.t)).padStart(4)}/s  ${String(r.tard).padStart(3)} sur ${String(r.n).padEnd(4)} pire ${Math.round(r.pire)}`); o.textContent = [`rubrique  images  en retard    ms`, ...L, enNatif ? (q => `vidéo : ${q.perdues} images perdues sur ${q.vues}, ${q.sauts} sauts`)(video.etat) : video && e ? `vidéo ${e.prets}${video.fil ? ' à part' : ' page'}, retards ${e.tard}, pire ${e.trou}` : 'images séparées', `niveau ${niveau}, ${tailleV[0]} px, 3D ${i3 ? i3.px + ' px ' + i3.ratio.toFixed(2) : 'non'}`].join('\n'); }, 500); }
