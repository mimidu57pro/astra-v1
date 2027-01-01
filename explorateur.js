// Astra V1 : les commandes de la console à manipuler. Le dessin se fait dans atelier.js, dans son propre fil, pour que le défilement n'attende jamais.
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)], clamp = (x, a, b) => Math.min(b, Math.max(a, x));
let canvas = $('#scene'); const stage = $('#manip'), panneau = $('#explorer .panneau'), pieces = $$('#pieces button'), texte = $('#piece-texte'), range = $('#demonter'), lame = $('#couper');
const E = { W: 1, H: 1, dpr: 1, zone: { x: 0, y: 0, w: 1, h: 1 }, yaw: 0, pitch: 0, boomTo: 0, cutTo: 0, pick: null, tient: false, visible: false, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches };
let pret = false, opacite = 0, envoie = null, infos = null;
function mesure() { // la console occupe la place laissée libre par le texte, quelle que soit la barre du navigateur
  const W = innerWidth, H = canvas.clientHeight || innerHeight, r = panneau.getBoundingClientRect(), haut = 76, zone = H > W ? { x: .03, y: haut / H, w: .94, h: Math.max(.16, (r.top - haut - 14) / H) } : { x: (r.right + 30) / W, y: .05, w: 1 - (r.right + 60) / W, h: .9 };
  const e = { W, H, dpr: devicePixelRatio || 1, zone }; if (['W', 'H', 'dpr', 'zone'].every(k => JSON.stringify(E[k]) === JSON.stringify(e[k]))) return; Object.assign(E, e); envoie?.({ etat: e });
}
const change = e => { Object.assign(E, e); envoie?.({ etat: e }); };
function choose(g) { const pick = E.pick === g ? null : g; change({ pick }); pieces.forEach(b => b.setAttribute('aria-pressed', b.dataset.p === pick)); const b = pieces.find(b => b.dataset.p === pick); texte.textContent = b ? b.dataset.t : texte.dataset.vide; }
const recoit = m => { if (m.pret) { pret = true; voir(); } else if (m.info) infos = m.info; else if ('touche' in m) { if (m.touche) choose(m.touche); else if (E.pick) choose(E.pick); } };
const dansLaPage = async () => { const { creer3D } = await import('./atelier.js?v=784ce67e'), a = await creer3D(canvas, { ...E }, m => m.mort ? perdu(m.mort) : recoit(m)); envoie = m => m.etat ? a.etat(m.etat) : m.touche ? a.touche(m.touche) : recoit({ info: a.info() }); envoie({ etat: { ...E } }); };
const perdu = e => { console.warn('3D', e); document.documentElement.classList.add('sans3d'); };
function voir() { canvas.style.opacity = pret ? opacite : 0; const v = pret && opacite > .01; if (v !== E.visible) { canvas.style.visibility = v ? 'visible' : 'hidden'; if (v) mesure(); change({ visible: v }); } }
export const montrer = o => { if (o === opacite) return; opacite = o; voir(); };

pieces.forEach(b => b.addEventListener('click', () => choose(b.dataset.p))); range.addEventListener('input', () => change({ boomTo: range.value / 100 })); lame.addEventListener('input', () => change({ cutTo: lame.value / 100 }));
let drag = null; stage.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, yaw: E.yaw, pitch: E.pitch, move: 0 }; stage.setPointerCapture(e.pointerId); stage.classList.add('tient'); change({ tient: true }); });
stage.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.move = Math.max(drag.move, Math.hypot(dx, dy)); change({ yaw: drag.yaw - dx * .0075, pitch: e.pointerType === 'mouse' ? clamp(drag.pitch + dy * .005, -.38, 1.05) : E.pitch }); });
const lache = e => { stage.classList.remove('tient'); if (!drag) return; const tape = drag.move < 5 && e.type === 'pointerup'; drag = null; change({ tient: false }); if (tape) envoie?.({ touche: [e.clientX / E.W, e.clientY / E.H] }); };
stage.addEventListener('pointerup', lache); stage.addEventListener('pointercancel', lache);
stage.addEventListener('keydown', e => { const k = { ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[e.key]; if (k) { e.preventDefault(); change({ yaw: E.yaw + k[0], pitch: clamp(E.pitch + k[1], -.38, 1.05) }); } });

mesure(); addEventListener('resize', mesure); new ResizeObserver(mesure).observe(panneau);
await new Promise((fini, rate) => {
  const page = () => dansLaPage().then(fini, rate); if (!canvas.transferControlToOffscreen || typeof Worker === 'undefined' || new URLSearchParams(location.search).get('q') === 'page') { page(); return; }
  let w, pris = false, passe = false; const secours = e => { if (passe) return; passe = true; console.warn('fil 3D', e); w?.terminate(); envoie = null; pret = false; if (pris) { const c = canvas.cloneNode(); canvas.replaceWith(c); canvas = c; } E.visible = false; page(); };
  try { w = new Worker(new URL('atelier.js?v=784ce67e', import.meta.url), { type: 'module' }); } catch (e) { secours(e); return; }
  w.onerror = e => secours(e.message); w.onmessage = ({ data: m }) => { if (m.mort) secours(m.mort); else if (m.ok) { const t = canvas.transferControlToOffscreen(); pris = true; w.postMessage({ toile: t, E: { ...E } }, [t]); envoie = m => w.postMessage(m); } else { recoit(m); if (m.pret) fini(); } };
});
export const essai = { E, change, get infos() { envoie?.({ info: 1 }); return infos; } };
