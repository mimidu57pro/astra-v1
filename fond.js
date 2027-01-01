// Le fil d'affichage : décodage, copie et dessin se font ici, le défilement de la page n'attend jamais
import { creerVideo } from './video.js?v=504ef6cd';
let v = null;
self.onmessage = ({ data: m }) => {
  if (m.toile) { v = creerVideo(m.toile, { pret: () => postMessage({ pret: 1 }), abandon: () => postMessage({ mort: 1 }), sansTele: () => postMessage({ sansTele: 1 }) }); postMessage(v ? { ok: 1 } : { mort: 1 }); }
  else if (m.jeu) v?.jeu(m.jeu); else if (m.montre) v?.montre(m.montre); else if (m.tele) v ? v.tele(m.tele) : m.tele.close(); else if (m.etat) postMessage({ etat: v?.etat });
};
