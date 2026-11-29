import type { Catalogue, Chanson } from '../game/types';
import brut from './songs.json';

export const CHANSONS: Chanson[] = brut as Chanson[];

/** Catalogue indexé par identifiant. Les chansons personnelles (fichiers importés) s'y ajoutent à l'exécution. */
export function construireCatalogue(perso: Chanson[] = []): Catalogue {
  const c: Catalogue = {};
  for (const s of CHANSONS) c[s.id] = s;
  for (const s of perso) c[s.id] = s;
  return c;
}

/** Une chanson est jouable si elle a un extrait en ligne ou un fichier importé. */
export function estJouable(s: Chanson, fichiersLocaux: Set<string>, enLigne: boolean): boolean {
  if (fichiersLocaux.has(s.id)) return true;
  return enLigne && (s.trackId !== null || Boolean(s.deezerId));
}
