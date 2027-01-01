// Téléphone : chaque mouvement est une vraie vidéo à 60 images/s, lue directement par l'appareil. Le doigt la lance, elle s'arrête sur l'image fixe la plus fine.
// Quatre lecteurs se relaient : le mouvement suivant et le précédent sont toujours prêts, à l'aller comme au retour.
const attends = t => new Promise(f => setTimeout(f, t));
export function creerNatif(boite, { lirePaquet, lireImage, reveille }) {
  let J = null, C = [0, 0, 1, 1], ici = 0, L = null, rate = 1, pan = null, perdues = 0, vues = 0, sauts = 0;
  const clips = new Map(), fixes = new Map(), lecteurs = Array.from({ length: 4 }, () => { const v = document.createElement('video'); Object.assign(v, { muted: true, playsInline: true, preload: 'auto', disableRemotePlayback: true, controls: false, tabIndex: -1 }); v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); boite.append(v); return { v, k: '', pret: false }; });
  const bas = boite.appendChild(document.createElement('i')), seg = i => J.segs[i], dur = s => s.n / 60;
  // ---------- Téléchargement : ce qu'on va voir d'abord
  async function telecharge() {
    const j = J, reste = j.groupes.map((g, i) => ({ g, i, r: g[0].endsWith('r') })), loin = q => Math.min(...q.g.map(k => { const s = j.par[k.slice(0, -1)]; return s ? Math.abs(s.pos - ici) * (s.pos >= ici ? 1 : 1.5) : 1e6; })) + (q.r ? 1.5 : 0), utile = q => !(q.r || j.eco) || loin(q) <= 5; // le retour ne se télécharge qu'autour de la lecture
    const un = async () => { while (J === j && reste.length) { const p = reste.filter(utile).sort((a, b) => loin(a) - loin(b))[0]; if (!p) { await attends(600); continue; } reste.splice(reste.indexOf(p), 1);
      try { const t = await lirePaquet(`${j.base}v/n${j.f}${p.i}.json?v=50ca1a38`); if (J !== j) return; if (!t) throw 0; for (const k in t) clips.set(k, URL.createObjectURL(t[k])); prepare(); reveille(); } catch { await attends(900); reste.push(p); } } };
    un(); un();
  }
  // ---------- Images fixes : l'arrêt présent et ses voisins
  function fixe(id) { let q = fixes.get(id); if (q || !J) return q; const e = new Image(); q = { e, pret: false }; fixes.set(id, q); e.className = 'fixe'; e.alt = ''; lireImage(`${J.base}${J.f}/${id}`).then(b => { if (!b) throw 0; q.url = e.src = URL.createObjectURL(b); return e.decode(); }).then(() => { q.pret = true; boite.append(e); reveille(); }, () => { if (fixes.get(id) === q) fixes.delete(id); }); return q; }
  function menage() { const pres = new Set(J.arrets.filter(a => Math.abs(a.pos - ici) <= 2.1).map(a => a.id)); for (const [id, q] of fixes) if (!pres.has(id) && !q.vu) { q.e.remove(); q.url && URL.revokeObjectURL(q.url); fixes.delete(id); } for (const a of J.arrets) if (Math.abs(a.pos - ici) <= 1.1) fixe(a.id); }
  const montreFixe = id => { let la = false; for (const [k, q] of fixes) { const v = k === id && q.pret; if (v) la = true; if (q.vu !== v) { q.vu = v; q.e.classList.toggle('vu', v); } } return la; };
  // ---------- Lecteurs
  const voulus = () => { const a = seg(Math.ceil(ici - .01)), b = seg(Math.ceil(ici - .01) - 1), c = seg(Math.ceil(ici - .01) + 1), d = seg(Math.ceil(ici - .01) - 2), T = L ? [L.k, L.s.a + (L.k.endsWith('a') ? 'r' : 'a')] : []; for (const k of L ? L.k.endsWith('a') ? [seg(L.s.i + 1)?.a + 'a', seg(L.s.i - 1)?.a + 'r'] : [seg(L.s.i - 1)?.a + 'r', seg(L.s.i + 1)?.a + 'a'] : [a && a.a + 'a', b && b.a + 'r', c && c.a + 'a', d && d.a + 'r']) if (k && !T.includes(k)) T.push(k); return T.filter(k => clips.has(k)).slice(0, 4); };
  function prepare() { if (!J) return; const V = voulus(); for (const k of V) { if (lecteurs.some(l => l.k === k)) continue; const l = lecteurs.find(l => !V.includes(l.k) && !(L && L.l === l)); if (l) charge(l, k); } }
  function charge(l, k) { // le lecteur décode déjà la première image : le départ est immédiat
    compte(l); l.k = k; l.pret = false; l.v.style.zIndex = 0; l.v.classList.remove('vu'); l.v.src = clips.get(k); l.v.load(); const c = l.cle = {}; const pret = () => { if (l.cle === c && !l.pret) { l.pret = true; reveille(); } };
    l.v.addEventListener('loadeddata', pret, { once: true }); l.v.addEventListener('loadedmetadata', () => { if (l.cle === c && !(L && L.l === l)) { const p = l.v.play(); p?.then(() => { if (l.cle === c && !(L && L.l === l)) { l.v.pause(); l.v.currentTime = 0; } pret(); }, () => { l.v.currentTime = .001; }); } }, { once: true });
  }
  const compte = l => { const q = l.v.getVideoPlaybackQuality?.(); if (q && l.joue) { perdues += Math.max(0, q.droppedVideoFrames - l.joue[0]); vues += Math.max(0, q.totalVideoFrames - l.joue[1]); } l.joue = null; }, note = l => { const q = l.v.getVideoPlaybackQuality?.(); l.joue = q ? [q.droppedVideoFrames, q.totalVideoFrames] : null; };
  function demarre(l, t, apres) { // montre la vidéo dès que sa première image est à l'écran
    const moi = L; l.v.playbackRate = rate; const vu = () => { if (L !== moi || moi.l !== l || moi.parti) return; moi.parti = performance.now(); for (const o of lecteurs) { o.v.classList.toggle('vu', o === l); if (o !== l && !o.v.paused) o.v.pause(); } montreFixe(''); apres?.(); };
    const go = () => { if (L !== moi || moi.l !== l) return; note(l); const p = l.v.play(); if (l.v.requestVideoFrameCallback) l.v.requestVideoFrameCallback(vu); else l.v.addEventListener('timeupdate', vu, { once: true }); p?.catch(e => { if (L === moi && e.name !== 'AbortError') moi.rate = true; }); };
    if (Math.abs(l.v.currentTime - t) > .02) { l.v.addEventListener('seeked', go, { once: true }); l.v.currentTime = t; } else go();
  }
  function glisse(de, a, ms) { pan?.cancel(); pan = null; if (Math.abs(de[0] - a[0]) + Math.abs(de[1] - a[1]) < .5) { pose(a); return; } pose(a); pan = boite.animate([{ transform: `translate3d(${de[0]}px,${de[1]}px,0)` }, { transform: `translate3d(${a[0]}px,${a[1]}px,0)` }], { duration: ms, easing: 'cubic-bezier(.42,0,.58,1)' }); pan.onfinish = () => { pan = null; }; }
  const pose = c => { const t = `translate3d(${c[0]}px,${c[1]}px,0)`; if (boite.style.transform !== t) boite.style.transform = t; };
  // mode économie d'énergie : l'iPhone ne lance une vidéo que si un premier toucher l'a autorisée
  const ouvre = () => { for (const l of lecteurs) if (l.k && !l.ouvert && !(L && L.l === l)) { l.ouvert = true; l.v.play()?.then(() => { if (!(L && L.l === l)) { l.v.pause(); l.v.currentTime = 0; } }, () => { l.ouvert = false; }); } };
  addEventListener('touchend', ouvre, { passive: true }); addEventListener('click', ouvre, { passive: true });
  return {
    natif: true, fil: 0, get joue() { return !!L; }, get etat() { let p = perdues, n = vues; for (const l of lecteurs) { const q = l.v.getVideoPlaybackQuality?.(); if (q && l.joue) { p += Math.max(0, q.droppedVideoFrames - l.joue[0]); n += Math.max(0, q.totalVideoFrames - l.joue[1]); } } return { perdues: p, vues: n, sauts, clips: clips.size }; },
    jeu(j) { J = j; for (const u of clips.values()) URL.revokeObjectURL(u); clips.clear(); for (const q of fixes.values()) q.e.remove(); fixes.clear(); L = null; telecharge(); },
    place(pos, cad) { if (ici !== pos) { ici = pos; menage(); prepare(); } else if (!fixes.size) menage(); if (cad && cad[2] !== C[2]) { C = cad; boite.style.width = cad[2] + 'px'; boite.style.height = cad[3] + 'px'; } if (cad && !pan) pose(cad); },
    fixe(id) { const q = fixe(id); if (q?.pret) { if (!q.vu) montreFixe(id); return true; } return !!boite.querySelector('.vu'); }, // en attendant, la dernière image de la vidéo reste
    // lance le mouvement a dans un sens ; rend faux si sa vidéo n'est pas encore là
    lance(a, sens, vite, de, vers) { const s = J.par[a], k = a + (sens > 0 ? 'a' : 'r'), l = lecteurs.find(l => l.k === k) ?? (clips.has(k) ? (() => { const l = lecteurs.find(l => !(L && L.l === l)); charge(l, k); return l; })() : null); if (!l) return false; rate = vite; L = { s, k, l, t0: performance.now(), sens }; demarre(l, 0, () => glisse(de, vers, dur(s) * 1000 / rate)); setTimeout(prepare, 220); return true; },
    retourne(de, vers) { if (!L) return; const k = L.s.a + (L.k.endsWith('a') ? 'r' : 'a'), l = lecteurs.find(l => l.k === k); if (!l || !L.parti) return false; const t = Math.max(0, dur(L.s) - L.l.v.currentTime), A = L; compte(A.l); A.l.v.pause(); L = { s: A.s, k, l, t0: performance.now(), sens: -A.sens, debut: t }; demarre(l, t, () => glisse(de, vers, (dur(A.s) - t) * 1000 / rate)); return true; },
    avance() { if (!L) return 1; const d = dur(L.s), t = L.l.v.currentTime, age = performance.now() - (L.parti || L.t0); if (L.rate || (!L.parti && age > 900) || (L.parti && age > d * 1000 / rate + 1200)) { sauts++; return 1; } return L.parti ? Math.min(1, t / d) : (L.debut ?? 0) / d; },
    fin() { if (L) { const l = L.l; if (!l.v.paused && l.v.currentTime >= dur(L.s)) l.v.pause(); compte(l); L = null; } },
    demande() { }, montre() { }
  };
}
