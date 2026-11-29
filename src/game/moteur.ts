import { anneesDe, insererA, insererTrie } from './frise';
import {
  COUT_ACHAT,
  COUT_CONTESTER,
  COUT_PASSER,
  JETONS_EQUIPE_COOP,
  ajusterJetons,
  jetonsDeDepart,
} from './jetons';
import { prochaineValidation, resoudreManche, type EntreeManche } from './resolution';
import { construirePioche, creerAleatoire, tirer } from './tirage';
import type { Catalogue, ConfigJoueur, EtatJeu, Joueur, Manche, Reglages } from './types';

export type Action =
  | { type: 'ACHETER' }
  | { type: 'ECOUTER' }
  | { type: 'PASSER' }
  | { type: 'PLACER'; position: number }
  | { type: 'SAISIR_ANNEE'; annee: number }
  | { type: 'CONTESTER'; joueurId: string; position: number; annee?: number | null }
  | { type: 'REVELER' }
  | { type: 'VALIDER_NOM'; joueurId: string; trouve: boolean }
  | { type: 'SUIVANT' }
  | { type: 'ANNULER' }
  /** Extrait introuvable / indisponible : remplacement sans pénalité. */
  | { type: 'INDISPONIBLE'; chansonId: string }
  /** Retire des chansons de la pioche (préchargement en échec, mode hors ligne). */
  | { type: 'RETIRER_DE_PIOCHE'; ids: string[] };

export const ANNULATIONS_MAX = 20;

export interface ParamsPartie {
  joueurs: ConfigJoueur[];
  reglages: Reglages;
  catalogue: Catalogue;
  /** Chansons éligibles (filtres + disponibilité déjà appliqués). */
  eligibles: string[];
  /** Chansons sorties lors des parties précédentes. */
  memoire: string[];
  graine: number;
}

// ---------------------------------------------------------------------------
// Création
// ---------------------------------------------------------------------------

export function creerPartie(p: ParamsPartie): EtatJeu {
  if (p.joueurs.length < 1 || p.joueurs.length > 10) throw new Error('De 1 à 10 joueurs');
  if (p.reglages.mode === 'competitif' && p.joueurs.length < 2) throw new Error('Au moins 2 joueurs en compétitif');
  const coop = p.reglages.mode === 'cooperatif';
  let pioche = construirePioche(p.eligibles, p.memoire, creerAleatoire(p.graine));
  const utilisees: string[] = [];
  const piocher = (): string => {
    const t = tirer(pioche, utilisees);
    if (!t.id) throw new Error('Pas assez de chansons pour commencer la partie');
    pioche = t.pioche;
    utilisees.push(t.id);
    return t.id;
  };

  const joueurs: Joueur[] = p.joueurs.map((j, i) => ({
    ...j,
    niveau: coop ? 'original' : j.niveau,
    id: `j${i + 1}`,
    jetons: !coop && p.reglages.jetonsActives ? jetonsDeDepart(j.niveau) : 0,
    frise: coop ? [] : [piocher()],
  }));
  const friseCommune = coop ? [piocher()] : [];

  const etat: EtatJeu = {
    version: 1,
    reglages: p.reglages,
    joueurs,
    actif: 0,
    tour: 1,
    phase: 'intro',
    manche: null,
    pioche,
    utilisees,
    defausse: [],
    friseCommune,
    jetonsEquipe: coop ? JETONS_EQUIPE_COOP : 0,
    fin: null,
    annulation: [],
  };
  return nouvelleManche(etat);
}

function mancheVide(chansonId: string): Manche {
  return {
    chansonId,
    ecoutee: false,
    position: null,
    anneeProposee: null,
    contestations: [],
    nomsTrouves: {},
    resultat: null,
    achat: null,
    message: null,
  };
}

/** Tire une chanson ; renvoie null si la pioche est vide. */
function piocherDans(etat: EtatJeu): { etat: EtatJeu; id: string | null } {
  const t = tirer(etat.pioche, etat.utilisees);
  if (!t.id) return { etat: { ...etat, pioche: [] }, id: null };
  return { etat: { ...etat, pioche: t.pioche, utilisees: [...etat.utilisees, t.id] }, id: t.id };
}

function nouvelleManche(etat: EtatJeu): EtatJeu {
  const { etat: e, id } = piocherDans(etat);
  if (!id) return terminer({ ...e, manche: null }, 'pioche-vide');
  return { ...e, phase: 'intro', manche: mancheVide(id) };
}

// ---------------------------------------------------------------------------
// Sélecteurs
// ---------------------------------------------------------------------------

export const estCoop = (e: EtatJeu) => e.reglages.mode === 'cooperatif';
export const jetonsEnJeu = (e: EtatJeu) => !estCoop(e) && e.reglages.jetonsActives;
export const joueurActif = (e: EtatJeu) => e.joueurs[e.actif];

/** Frise sur laquelle joue le joueur actif. */
export function friseActive(e: EtatJeu): string[] {
  return estCoop(e) ? e.friseCommune : joueurActif(e).frise;
}

export function nombreCartes(e: EtatJeu, joueurId: string): number {
  if (estCoop(e)) return e.friseCommune.length;
  return e.joueurs.find((j) => j.id === joueurId)?.frise.length ?? 0;
}

export function peutAcheter(e: EtatJeu): boolean {
  return e.phase === 'intro' && jetonsEnJeu(e) && joueurActif(e).jetons >= COUT_ACHAT && e.pioche.length > 0;
}

export function peutPasser(e: EtatJeu): boolean {
  if (e.phase !== 'ecoute') return false;
  if (estCoop(e)) return e.jetonsEquipe > COUT_PASSER;
  return jetonsEnJeu(e) && joueurActif(e).jetons >= COUT_PASSER;
}

/** Emplacements encore libres pour une contestation. */
export function positionsLibres(e: EtatJeu): number[] {
  const m = e.manche;
  if (!m || m.position === null) return [];
  const prises = new Set([m.position, ...m.contestations.map((c) => c.position)]);
  const res: number[] = [];
  for (let p = 0; p <= friseActive(e).length; p++) if (!prises.has(p)) res.push(p);
  return res;
}

/** Joueurs pouvant encore contester. */
export function contestatairesPossibles(e: EtatJeu): Joueur[] {
  const m = e.manche;
  if (!m || !jetonsEnJeu(e)) return [];
  if (positionsLibres(e).length === 0) return [];
  const deja = new Set(m.contestations.map((c) => c.joueurId));
  return e.joueurs.filter((j, i) => i !== e.actif && !deja.has(j.id) && j.jetons >= COUT_CONTESTER);
}

function entreeManche(e: EtatJeu, catalogue: Catalogue): EntreeManche {
  const m = e.manche!;
  const actif = joueurActif(e);
  const niveauDe = (id: string) => e.joueurs.find((j) => j.id === id)!.niveau;
  return {
    annees: anneesDe(friseActive(e), catalogue),
    annee: catalogue[m.chansonId].annee,
    actif: { joueurId: actif.id, niveau: estCoop(e) ? 'original' : actif.niveau, position: m.position!, annee: m.anneeProposee },
    contestations: m.contestations.map((c) => ({ ...c, niveau: niveauDe(c.joueurId) })),
    nomsTrouves: m.nomsTrouves,
    jetonAGagner: jetonsEnJeu(e) && actif.niveau === 'original',
  };
}

/** Joueur dont la tablée doit valider « artiste et titre », ou null. */
export function validationEnAttente(e: EtatJeu, catalogue: Catalogue): string | null {
  if (e.phase !== 'revelation' || !e.manche) return null;
  return prochaineValidation(entreeManche(e, catalogue));
}

/**
 * Mode « table » : côté vers lequel l'interface doit se tourner.
 * Pendant la contestation, les boutons s'affichent du côté des adversaires.
 */
export function coteActif(e: EtatJeu): 'bas' | 'haut' {
  return joueurActif(e).cote ?? 'bas';
}

export function coteOppose(c: 'bas' | 'haut'): 'bas' | 'haut' {
  return c === 'bas' ? 'haut' : 'bas';
}

/** Classement : nombre de cartes puis jetons. */
export function classement(e: EtatJeu): Joueur[] {
  return [...e.joueurs].sort((a, b) => b.frise.length - a.frise.length || b.jetons - a.jetons);
}

// ---------------------------------------------------------------------------
// Transitions
// ---------------------------------------------------------------------------

function majJoueur(e: EtatJeu, id: string, f: (j: Joueur) => Joueur): EtatJeu {
  return { ...e, joueurs: e.joueurs.map((j) => (j.id === id ? f(j) : j)) };
}

function majManche(e: EtatJeu, f: Partial<Manche>): EtatJeu {
  return { ...e, manche: { ...e.manche!, ...f } };
}

function terminer(e: EtatJeu, motif: 'victoire' | 'defaite' | 'pioche-vide', gagnantId: string | null = null): EtatJeu {
  if (motif === 'pioche-vide' && !estCoop(e)) gagnantId = classement(e)[0]?.id ?? null;
  return { ...e, phase: 'fin', fin: { motif, gagnantId } };
}

function gagnantCompetitif(e: EtatJeu): string | null {
  return e.joueurs.find((j) => j.frise.length >= e.reglages.cartesPourGagner)?.id ?? null;
}

/** Après le placement (et l'année en Expert) : contestation ou révélation. */
function apresPlacement(e: EtatJeu, catalogue: Catalogue): EtatJeu {
  if (contestatairesPossibles(e).length > 0) return { ...e, phase: 'contestation' };
  return reveler(e, catalogue);
}

function reveler(e: EtatJeu, catalogue: Catalogue): EtatJeu {
  const r = { ...e, phase: 'revelation' as const };
  return prochaineValidation(entreeManche(r, catalogue)) === null ? conclure(r, catalogue) : r;
}

function conclure(e: EtatJeu, catalogue: Catalogue): EtatJeu {
  const m = e.manche!;
  const r = resoudreManche(entreeManche(e, catalogue));
  const actif = joueurActif(e);
  let s = e;

  if (estCoop(s)) {
    if (r.issue.type === 'gardee') {
      s = { ...s, friseCommune: insererA(s.friseCommune, m.position!, m.chansonId) };
    } else {
      s = { ...s, defausse: [...s.defausse, m.chansonId], jetonsEquipe: Math.max(0, s.jetonsEquipe - 1) };
    }
    s = majManche(s, { resultat: { ...r, jetonEquipePerdu: r.issue.type !== 'gardee' } });
    s = { ...s, phase: 'resultat' };
    if (s.jetonsEquipe === 0) return { ...s, fin: { motif: 'defaite', gagnantId: null } };
    if (!s.reglages.scoreMaximal && s.friseCommune.length >= s.reglages.cartesPourGagner) {
      return { ...s, fin: { motif: 'victoire', gagnantId: null } };
    }
    return s;
  }

  const issue = r.issue;
  if (issue.type === 'gardee') {
    s = majJoueur(s, actif.id, (j) => ({ ...j, frise: insererA(j.frise, m.position!, m.chansonId) }));
  } else if (issue.type === 'volee') {
    s = majJoueur(s, issue.joueurId, (j) => ({ ...j, frise: insererTrie(j.frise, m.chansonId, catalogue) }));
  } else {
    s = { ...s, defausse: [...s.defausse, m.chansonId] };
  }
  if (r.jetonGagne) s = majJoueur(s, actif.id, (j) => ({ ...j, jetons: ajusterJetons(j.jetons, 1) }));
  if (r.jetonRendu) s = majJoueur(s, r.jetonRendu, (j) => ({ ...j, jetons: ajusterJetons(j.jetons, COUT_CONTESTER) }));

  s = majManche(s, { resultat: { ...r, jetonEquipePerdu: false } });
  s = { ...s, phase: 'resultat' };
  const g = gagnantCompetitif(s);
  return g ? { ...s, fin: { motif: 'victoire', gagnantId: g } } : s;
}

/** Applique une action sans gérer la pile d'annulation. Action invalide = état inchangé. */
export function transition(e: EtatJeu, a: Action, catalogue: Catalogue): EtatJeu {
  const m = e.manche;
  const actif = joueurActif(e);

  switch (a.type) {
    case 'ACHETER': {
      if (!peutAcheter(e) || !m) return e;
      const { etat, id } = piocherDans(e);
      if (!id) return e;
      let s = majJoueur(etat, actif.id, (j) => ({
        ...j,
        jetons: ajusterJetons(j.jetons, -COUT_ACHAT),
        frise: insererTrie(j.frise, id, catalogue),
      }));
      s = majManche(s, { achat: id, message: null });
      const g = gagnantCompetitif(s);
      return g ? terminer(s, 'victoire', g) : s;
    }

    case 'ECOUTER':
      if (e.phase !== 'intro' || !m) return e;
      return { ...majManche(e, { ecoutee: true, message: null }), phase: 'ecoute' };

    case 'PASSER': {
      if (!peutPasser(e) || !m) return e;
      let s = estCoop(e)
        ? { ...e, jetonsEquipe: e.jetonsEquipe - COUT_PASSER }
        : majJoueur(e, actif.id, (j) => ({ ...j, jetons: ajusterJetons(j.jetons, -COUT_PASSER) }));
      const t = piocherDans(s);
      if (!t.id) return terminer(t.etat, 'pioche-vide');
      s = { ...t.etat, manche: { ...mancheVide(t.id), achat: m.achat, message: 'Chanson passée' } };
      return { ...s, phase: 'intro' };
    }

    case 'INDISPONIBLE': {
      if (!m || m.chansonId !== a.chansonId || (e.phase !== 'intro' && e.phase !== 'ecoute')) return e;
      const t = piocherDans(e);
      if (!t.id) return terminer(t.etat, 'pioche-vide');
      return {
        ...t.etat,
        phase: 'intro',
        manche: { ...mancheVide(t.id), achat: m.achat, message: 'Extrait indisponible : nouvelle chanson tirée' },
      };
    }

    case 'RETIRER_DE_PIOCHE': {
      const ids = new Set(a.ids);
      return { ...e, pioche: e.pioche.filter((id) => !ids.has(id)) };
    }

    case 'PLACER': {
      if (e.phase !== 'ecoute' || !m) return e;
      const n = friseActive(e).length;
      if (!Number.isInteger(a.position) || a.position < 0 || a.position > n) return e;
      const s = majManche(e, { position: a.position });
      if (!estCoop(e) && actif.niveau === 'expert') return { ...s, phase: 'annee' };
      return apresPlacement(s, catalogue);
    }

    case 'SAISIR_ANNEE': {
      if (e.phase !== 'annee' || !m || !anneeValide(a.annee)) return e;
      return apresPlacement(majManche(e, { anneeProposee: a.annee }), catalogue);
    }

    case 'CONTESTER': {
      if (e.phase !== 'contestation' || !m) return e;
      const j = contestatairesPossibles(e).find((x) => x.id === a.joueurId);
      if (!j || !positionsLibres(e).includes(a.position)) return e;
      const annee = a.annee ?? null;
      if (j.niveau === 'expert' && (annee === null || !anneeValide(annee))) return e;
      const s = majJoueur(e, j.id, (x) => ({ ...x, jetons: ajusterJetons(x.jetons, -COUT_CONTESTER) }));
      return majManche(s, {
        contestations: [...m.contestations, { joueurId: j.id, position: a.position, annee: j.niveau === 'expert' ? annee : null }],
      });
    }

    case 'REVELER':
      if (e.phase !== 'contestation' || !m) return e;
      return reveler(e, catalogue);

    case 'VALIDER_NOM': {
      if (e.phase !== 'revelation' || !m) return e;
      if (validationEnAttente(e, catalogue) !== a.joueurId) return e;
      const s = majManche(e, { nomsTrouves: { ...m.nomsTrouves, [a.joueurId]: a.trouve } });
      return prochaineValidation(entreeManche(s, catalogue)) === null ? conclure(s, catalogue) : s;
    }

    case 'SUIVANT': {
      if (e.phase !== 'resultat') return e;
      if (e.fin) return { ...e, phase: 'fin' };
      return nouvelleManche({ ...e, actif: (e.actif + 1) % e.joueurs.length, tour: e.tour + 1 });
    }

    case 'ANNULER':
      return e; // géré par appliquer()
  }
}

export function anneeValide(annee: number): boolean {
  return Number.isInteger(annee) && annee >= 1900 && annee <= 2100;
}

/** Point d'entrée : applique une action et gère la pile d'annulation. */
export function appliquer(e: EtatJeu, a: Action, catalogue: Catalogue): EtatJeu {
  if (a.type === 'ANNULER') {
    if (e.annulation.length === 0) return e;
    const precedent = e.annulation[e.annulation.length - 1];
    return { ...precedent, annulation: e.annulation.slice(0, -1) };
  }
  const { annulation, ...sansPile } = e;
  const s = transition(sansPile as EtatJeu, a, catalogue);
  if (s === sansPile) return e;
  // Les retraits de pioche techniques ne sont pas annulables.
  if (a.type === 'RETIRER_DE_PIOCHE') return { ...s, annulation };
  return { ...s, annulation: [...annulation, sansPile].slice(-ANNULATIONS_MAX) };
}

/** Revanche : mêmes joueurs, mêmes réglages, nouvelle pioche. */
export function revanche(
  e: EtatJeu,
  p: Omit<ParamsPartie, 'joueurs' | 'reglages'>,
): EtatJeu {
  return creerPartie({
    ...p,
    reglages: e.reglages,
    joueurs: e.joueurs.map(({ nom, couleur, niveau, cote }) => ({ nom, couleur, niveau, cote })),
  });
}
