/** Assemblage du lecteur pour le navigateur. */
import { Bibliotheque } from './bibliotheque';
import { ServiceDeezer } from './deezer';
import { ServiceExtraits } from './itunes';
import { Lecteur } from './lecteur';

export const bibliotheque = new Bibliotheque();
export const extraits = new ServiceExtraits();
export const deezer = new ServiceDeezer();

/** Les extraits iTunes sont servis en « audio/x-m4p » : on les réétiquette pour Safari (Deezer : MP3, inchangé). */
async function prechargerAudio(url: string): Promise<Blob> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 15000);
  try {
    const rep = await fetch(url, { signal: ctrl.signal });
    if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
    const type = rep.headers.get('content-type') ?? '';
    return new Blob([await rep.arrayBuffer()], { type: /mpeg|mp3/.test(type) ? 'audio/mpeg' : 'audio/mp4' });
  } finally {
    clearTimeout(t);
  }
}

export const lecteur = new Lecteur({
  creerAudio: () => {
    const a = new Audio();
    a.setAttribute('playsinline', '');
    return a;
  },
  extraits,
  deezer,
  fichierPour: (id) => bibliotheque.pourChanson(id),
  creerUrlObjet: (b) => URL.createObjectURL(b),
  revoquerUrlObjet: (u) => URL.revokeObjectURL(u),
  precharger: prechargerAudio,
  enLigne: () => navigator.onLine,
});

/** Abonnement à l'état de la connexion (indicateur « hors ligne »). */
export function surConnexion(f: (enLigne: boolean) => void): () => void {
  const maj = () => f(navigator.onLine);
  window.addEventListener('online', maj);
  window.addEventListener('offline', maj);
  maj();
  return () => {
    window.removeEventListener('online', maj);
    window.removeEventListener('offline', maj);
  };
}
