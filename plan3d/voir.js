// Astra V1, plan 3D : la page ne fait que suivre les gestes. Le dessin se fait dans atelier.js, dans son propre fil.
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], clamp = (x, a, b) => Math.min(b, Math.max(a, x)), RAD = Math.PI / 180, BAS = -1.2, HAUT = 1.12;
let canvas = $('#scene'); const stage = $('#manip'), panneau = $('.panneau'), pieces = $$('#pieces button'), texte = $('#piece-texte'), range = $('#demonter'), lame = $('#couper');
const E = { W: 1, H: 1, dpr: 1, zone: { x: 0, y: 0, w: 1, h: 1 }, zoom: 1, yaw: 0, pitch: 0, boomTo: 0, cutTo: 0, pick: null, tient: false, visible: true, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches };
let envoie = null, infos = null, attente = null, prevu = false;
// les gestes arrivent plus souvent que l'écran ne s'affiche : un seul envoi par image
const part = () => { prevu = false; if (attente) { const e = attente; attente = null; envoie?.({ etat: e }); } };
const change = e => { Object.assign(E, e); attente = { ...attente, ...e }; if (!prevu) { prevu = true; requestAnimationFrame(part); } };
function mesure() {
  const W = innerWidth, H = canvas.clientHeight || innerHeight, haut = 112, bas = panneau.getBoundingClientRect().top, zone = matchMedia('(max-aspect-ratio:1/1)').matches ? { x: .02, y: haut / H, w: .96, h: Math.max(.2, (bas - haut - 12) / H) } : { x: .32, y: .05, w: .68, h: .9 };
  const e = { W, H, dpr: devicePixelRatio || 1, zone }; if (['W', 'H', 'dpr', 'zone'].some(k => JSON.stringify(E[k]) !== JSON.stringify(e[k]))) change(e);
}
function choose(g) { const pick = E.pick === g ? null : g; change({ pick }); pieces.forEach(b => b.setAttribute('aria-pressed', b.dataset.p === pick)); const b = pieces.find(b => b.dataset.p === pick); texte.textContent = b ? b.dataset.t : texte.dataset.vide; }
const recoit = m => { if (m.pret) document.documentElement.classList.add('pret'); else if (m.info) infos = m.info; else if ('touche' in m) { if (m.touche) choose(m.touche); else if (E.pick) choose(E.pick); } };
pieces.forEach(b => b.addEventListener('click', () => choose(b.dataset.p))); range.addEventListener('input', () => change({ boomTo: range.value / 100 })); lame.addEventListener('input', () => change({ cutTo: lame.value / 100 }));

// ---------- Les vues : la console tourne jusqu'à la position choisie ; un doigt posé l'arrête où elle est
const VUES = { coin: [0, 0], avant: [-30, -12], arriere: [150, 0], dessus: [-30, 64], dessous: [-30, -68] }; let vol = 0;
const zoome = z => change({ zoom: clamp(z, .7, 5) });
$$('[data-vue]').forEach(b => b.addEventListener('click', () => {
  const [y, p] = VUES[b.dataset.vue], a = Math.atan2(Math.sin(E.yaw), Math.cos(E.yaw)), p0 = E.pitch; let t = y * RAD; if (t - a > Math.PI) t -= 2 * Math.PI; if (t - a < -Math.PI) t += 2 * Math.PI; zoome(1);
  const n = ++vol, t0 = performance.now(), D = E.reduce ? 1 : 700, pas = ms => { if (n !== vol) return; const k = clamp((ms - t0) / D, 0, 1), s = 1 - (1 - k) ** 3; change({ yaw: a + (t - a) * s, pitch: p0 + (p * RAD - p0) * s }); if (k < 1) requestAnimationFrame(pas); }; requestAnimationFrame(pas);
}));

// ---------- Les gestes
let drag = null, pince = 0; const doigts = new Map(), ecart = () => { const [a, b] = [...doigts.values()]; return Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])); };
stage.addEventListener('wheel', e => { e.preventDefault(); zoome(E.zoom * Math.exp(-e.deltaY * .0014)); }, { passive: false });
stage.addEventListener('pointerdown', e => { vol++; doigts.set(e.pointerId, [e.clientX, e.clientY]); if (doigts.size === 2) pince = E.zoom / ecart(); drag = { x: e.clientX, y: e.clientY, yaw: E.yaw, pitch: E.pitch, move: doigts.size > 1 ? 99 : 0 }; stage.setPointerCapture(e.pointerId); stage.classList.add('tient'); change({ tient: true }); });
stage.addEventListener('pointermove', e => { if (doigts.has(e.pointerId)) doigts.set(e.pointerId, [e.clientX, e.clientY]); if (doigts.size > 1) { zoome(pince * ecart()); return; } if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.move = Math.max(drag.move, Math.hypot(dx, dy)); change({ yaw: drag.yaw - dx * .0075, pitch: clamp(drag.pitch + dy * .005, BAS, HAUT) }); });
const lache = e => { doigts.delete(e.pointerId); if (doigts.size) { const [x, y] = [...doigts.values()][0]; drag = { x, y, yaw: E.yaw, pitch: E.pitch, move: 99 }; return; } stage.classList.remove('tient'); if (!drag) return; const tape = drag.move < 5 && e.type === 'pointerup'; drag = null; change({ tient: false }); if (tape) envoie?.({ touche: [e.clientX / E.W, e.clientY / E.H] }); };
stage.addEventListener('pointerup', lache); stage.addEventListener('pointercancel', lache);
stage.addEventListener('keydown', e => { const k = { ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[e.key]; if (k) { e.preventDefault(); vol++; change({ yaw: E.yaw + k[0], pitch: clamp(E.pitch + k[1], BAS, HAUT) }); } });
mesure(); addEventListener('resize', mesure); document.fonts?.ready.then(mesure); document.addEventListener('visibilitychange', () => change({ visible: !document.hidden }));

// ---------- Mise en route : dans un fil à part, sinon dans la page
await new Promise((fini, rate) => {
  const page = async () => { try { const { creer3D } = await import('./atelier.js?v=faee2781'), a = await creer3D(canvas, { ...E }, m => m.mort ? document.documentElement.classList.add('rate') : recoit(m)); envoie = m => m.etat ? a.etat(m.etat) : m.touche ? a.touche(m.touche) : recoit({ info: a.info() }); envoie({ etat: { ...E } }); fini(); } catch (e) { rate(e); } };
  if (!canvas.transferControlToOffscreen || typeof Worker === 'undefined' || new URLSearchParams(location.search).get('q') === 'page') { page(); return; }
  let w, pris = false, passe = false; const secours = e => { if (passe) return; passe = true; console.warn('fil 3D', e); w?.terminate(); envoie = null; if (pris) { const c = canvas.cloneNode(); canvas.replaceWith(c); canvas = c; } page(); };
  try { w = new Worker(new URL('atelier.js?v=faee2781', import.meta.url), { type: 'module' }); } catch (e) { secours(e); return; }
  w.onerror = e => secours(e.message); w.onmessage = ({ data: m }) => { if (m.mort) secours(m.mort); else if (m.ok) { const t = canvas.transferControlToOffscreen(); pris = true; w.postMessage({ toile: t, E: { ...E } }, [t]); envoie = m => w.postMessage(m); } else { recoit(m); if (m.pret) fini(); } };
});
export const essai = { E, get infos() { envoie?.({ info: 1 }); return infos; } };
