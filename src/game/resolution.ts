import { placementCorrect } from './frise';
import type { Issue, Niveau } from './types';

export interface Participant {
  joueurId: string;
  niveau: Niveau;
  position: number;
  /** Année saisie (Expert). */
  annee: number | null;
}

export interface EntreeManche {
  /** Années de la frise du joueur actif, avant la carte. */
  annees: number[];
  /** Année réelle de la chanson. */
  annee: number;
  actif: Participant;
  /** Contestataires, dans l'ordre d'arrivée. */
  contestations: Participant[];
  /** Validations « artiste et titre trouvés » déjà données par la tablée. */
  nomsTrouves: Record<string, boolean>;
  /** Le joueur actif peut gagner un jeton en nommant la chanson (Original, jetons activés). */
  jetonAGagner: boolean;
}

/** Placement (et année en Expert) corrects : conditions préalables avant la question du nom. */
export function conditionsPrealables(p: Participant, annees: number[], annee: number): boolean {
  if (!placementCorrect(annees, p.position, annee)) return false;
  if (p.niveau === 'expert' && p.annee !== annee) return false;
  return true;
}

/** Le nom (artiste + titre) est-il exigé pour garder ou voler la carte ? */
export function nomExige(niveau: Niveau): boolean {
  return niveau !== 'original';
}

/** Réussite complète d'un participant, si la tablée a déjà tranché sur son nom. */
export function reussit(p: Participant, e: EntreeManche): boolean | undefined {
  if (!conditionsPrealables(p, e.annees, e.annee)) return false;
  if (!nomExige(p.niveau)) return true;
  const nom = e.nomsTrouves[p.joueurId];
  return nom === undefined ? undefined : nom;
}

/**
 * Prochain joueur pour qui la tablée doit valider « artiste et titre ».
 * On ne pose la question que si elle peut changer quelque chose.
 */
export function prochaineValidation(e: EntreeManche): string | null {
  const a = e.actif;
  const nomActif = e.nomsTrouves[a.joueurId];
  const actifConcerne =
    (nomExige(a.niveau) && conditionsPrealables(a, e.annees, e.annee)) ||
    (a.niveau === 'original' && e.jetonAGagner);
  if (actifConcerne && nomActif === undefined) return a.joueurId;

  if (reussit(a, e) === true) return null;

  for (const c of e.contestations) {
    const r = reussit(c, e);
    if (r === undefined) return c.joueurId;
    if (r === true) return null;
  }
  return null;
}

export interface IssueManche {
  issue: Issue;
  placementCorrect: boolean;
  anneeCorrecte: boolean | null;
  jetonGagne: boolean;
  /** Vol réussi en Pro/Expert : le jeton misé est rendu. */
  jetonRendu: string | null;
}

/** Résout la manche. Toutes les validations nécessaires doivent avoir été données. */
export function resoudreManche(e: EntreeManche): IssueManche {
  if (prochaineValidation(e) !== null) throw new Error('Validation de la tablée manquante');
  const a = e.actif;
  const placementOk = placementCorrect(e.annees, a.position, e.annee);
  const anneeCorrecte = a.niveau === 'expert' ? a.annee === e.annee : null;
  const jetonGagne = a.niveau === 'original' && e.jetonAGagner && e.nomsTrouves[a.joueurId] === true;

  if (reussit(a, e) === true) {
    return { issue: { type: 'gardee' }, placementCorrect: placementOk, anneeCorrecte, jetonGagne, jetonRendu: null };
  }
  for (const c of e.contestations) {
    if (reussit(c, e) === true) {
      return {
        issue: { type: 'volee', joueurId: c.joueurId },
        placementCorrect: placementOk,
        anneeCorrecte,
        jetonGagne,
        jetonRendu: c.niveau === 'original' ? null : c.joueurId,
      };
    }
  }
  return { issue: { type: 'defaussee' }, placementCorrect: placementOk, anneeCorrecte, jetonGagne, jetonRendu: null };
}
