import type { Catalogue } from './types';

/** Années d'une frise (déjà triée). */
export function anneesDe(frise: string[], catalogue: Catalogue): number[] {
  return frise.map((id) => {
    const c = catalogue[id];
    if (!c) throw new Error(`Chanson inconnue : ${id}`);
    return c.annee;
  });
}

/**
 * Un placement à l'index `position` (insertion avant l'élément `position`)
 * est correct si l'année est comprise entre la voisine de gauche et celle de droite.
 * Deux chansons de la même année : n'importe quel ordre est correct.
 */
export function placementCorrect(annees: number[], position: number, annee: number): boolean {
  if (!Number.isInteger(position) || position < 0 || position > annees.length) return false;
  const gauche = position > 0 ? annees[position - 1] : -Infinity;
  const droite = position < annees.length ? annees[position] : Infinity;
  return gauche <= annee && annee <= droite;
}

/** Tous les emplacements corrects pour une année. */
export function positionsCorrectes(annees: number[], annee: number): number[] {
  const res: number[] = [];
  for (let p = 0; p <= annees.length; p++) if (placementCorrect(annees, p, annee)) res.push(p);
  return res;
}

/** Insère à une position donnée (supposée correcte). */
export function insererA(frise: string[], position: number, id: string): string[] {
  return [...frise.slice(0, position), id, ...frise.slice(position)];
}

/** Insère automatiquement au bon endroit (après les chansons de la même année). */
export function insererTrie(frise: string[], id: string, catalogue: Catalogue): string[] {
  const annee = catalogue[id].annee;
  const annees = anneesDe(frise, catalogue);
  let p = annees.length;
  while (p > 0 && annees[p - 1] > annee) p--;
  return insererA(frise, p, id);
}
