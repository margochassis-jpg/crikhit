import type { Catalogue, Chanson, Reglages } from './types';

/** Catalogue de test : une chanson par année (identifiant = « s<année> »), plus des doublons. */
export function catalogueTest(): Catalogue {
  const c: Catalogue = {};
  const add = (id: string, annee: number, tags: string[] = []) => {
    const s: Chanson = { id, titre: `Titre ${id}`, artiste: `Artiste ${id}`, annee, trackId: 1, tags };
    c[id] = s;
  };
  for (let a = 1950; a <= 2025; a++) add(`s${a}`, a, a % 3 === 0 ? ['fr'] : ['int']);
  add('s1980b', 1980);
  add('noel1', 1965, ['noel']);
  return c;
}

export function reglagesTest(r: Partial<Reglages> = {}): Reglages {
  return {
    mode: 'competitif',
    jetonsActives: true,
    cartesPourGagner: 10,
    scoreMaximal: false,
    filtres: { decennies: [], francophoneUniquement: false, noel: true },
    ...r,
  };
}
