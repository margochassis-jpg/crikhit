import type { Catalogue, Chanson, Filtres } from './types';

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
export function creerAleatoire(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function melanger<T>(liste: T[], alea: () => number): T[] {
  const res = [...liste];
  for (let i = res.length - 1; i > 0; i--) {
    const j = Math.floor(alea() * (i + 1));
    [res[i], res[j]] = [res[j], res[i]];
  }
  return res;
}

export function estFrancophone(c: Chanson): boolean {
  return c.tags.includes('fr') || c.tags.includes('be');
}

/** Décennie d'une année ; tout ce qui précède 1950 est regroupé avec les années 1940 (« Avant 50 »). */
export function decennie(annee: number): number {
  return Math.max(1940, Math.floor(annee / 10) * 10);
}

/** Chansons éligibles selon les filtres de la partie. */
export function filtrerCatalogue(
  catalogue: Catalogue,
  filtres: Filtres,
  disponible: (c: Chanson) => boolean = () => true,
): string[] {
  return Object.values(catalogue)
    .filter((c) => filtres.noel || !c.tags.includes('noel'))
    .filter((c) => !filtres.francophoneUniquement || estFrancophone(c))
    .filter((c) => !filtres.style || c.tags.includes(filtres.style))
    .filter((c) => filtres.decennies.length === 0 || filtres.decennies.includes(decennie(c.annee)))
    .filter(disponible)
    .map((c) => c.id);
}

/**
 * Construit la pioche : d'abord les chansons jamais jouées lors des parties
 * précédentes (mélangées), puis les autres (mélangées). Ainsi on évite les
 * redites tant que le catalogue n'est pas épuisé.
 */
export function construirePioche(eligibles: string[], dejaJouees: string[], alea: () => number): string[] {
  const vues = new Set(dejaJouees);
  const neuves = eligibles.filter((id) => !vues.has(id));
  const anciennes = eligibles.filter((id) => vues.has(id));
  return [...melanger(neuves, alea), ...melanger(anciennes, alea)];
}

/** Tire la prochaine chanson de la pioche (jamais une chanson déjà sortie). */
export function tirer(pioche: string[], utilisees: string[]): { id: string | null; pioche: string[] } {
  const sorties = new Set(utilisees);
  const reste = pioche.filter((id) => !sorties.has(id));
  if (reste.length === 0) return { id: null, pioche: [] };
  return { id: reste[0], pioche: reste.slice(1) };
}

/** Les n prochaines chansons à précharger. */
export function prochaines(pioche: string[], n = 3): string[] {
  return pioche.slice(0, n);
}

/**
 * Mémoire inter-parties : ajoute les chansons de la partie terminée.
 * Si toutes les chansons éligibles ont été jouées, la mémoire repart de zéro.
 */
export function majMemoire(memoire: string[], utilisees: string[], eligibles: string[]): string[] {
  const set = new Set([...memoire, ...utilisees]);
  if (eligibles.length > 0 && eligibles.every((id) => set.has(id))) return [...utilisees];
  return [...set];
}
