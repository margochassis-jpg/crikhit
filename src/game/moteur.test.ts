import { describe, expect, it } from 'vitest';
import { catalogueTest, reglagesTest } from './fixtures';
import {
  appliquer,
  contestatairesPossibles,
  creerPartie,
  peutAcheter,
  positionsLibres,
  validationEnAttente,
  type Action,
} from './moteur';
import type { EtatJeu, Niveau, Reglages } from './types';

const cat = catalogueTest();
const tous = Object.keys(cat);

function partie(niveaux: Niveau[], r: Partial<Reglages> = {}): EtatJeu {
  return creerPartie({
    joueurs: niveaux.map((niveau, i) => ({ nom: `J${i + 1}`, couleur: '#f00', niveau })),
    reglages: reglagesTest(r),
    catalogue: cat,
    eligibles: tous,
    memoire: [],
    graine: 123,
  });
}

/** Fixe les frises et la chanson en cours pour un scénario déterministe. */
function scenario(e: EtatJeu, frises: string[][], chanson: string, jetons?: number[]): EtatJeu {
  const fixes = new Set([...frises.flat(), chanson]);
  return {
    ...e,
    joueurs: e.joueurs.map((j, i) => ({ ...j, frise: frises[i] ?? j.frise, jetons: jetons?.[i] ?? j.jetons })),
    friseCommune: e.reglages.mode === 'cooperatif' ? frises[0] : e.friseCommune,
    manche: { ...e.manche!, chansonId: chanson },
    pioche: e.pioche.filter((id) => !fixes.has(id)),
    utilisees: [...fixes],
  };
}

const jouer = (e: EtatJeu, ...actions: Action[]) => actions.reduce((s, a) => appliquer(s, a, cat), e);
const j = (e: EtatJeu, id: string) => e.joueurs.find((x) => x.id === id)!;

describe('mise en place', () => {
  it('chaque joueur reçoit une carte de départ et ses jetons selon son niveau', () => {
    const e = partie(['original', 'pro', 'expert']);
    expect(e.joueurs.map((x) => x.frise.length)).toEqual([1, 1, 1]);
    expect(e.joueurs.map((x) => x.jetons)).toEqual([2, 5, 3]);
    expect(e.phase).toBe('intro');
    const toutes = [...e.joueurs.flatMap((x) => x.frise), e.manche!.chansonId];
    expect(new Set(toutes).size).toBe(toutes.length);
  });

  it('sans jetons : 0 jeton pour tous', () => {
    expect(partie(['original', 'pro'], { jetonsActives: false }).joueurs.map((x) => x.jetons)).toEqual([0, 0]);
  });

  it('refuse moins de 2 joueurs en compétitif et plus de 10', () => {
    expect(() => partie(['original'])).toThrow();
    expect(() => partie(Array(11).fill('original'))).toThrow();
  });
});

describe('tour en mode Original', () => {
  const base = () => scenario(partie(['original', 'original'], { jetonsActives: false }), [['s1980'], ['s1990']], 's1970');

  it('bon placement en début de frise : la carte reste', () => {
    const e = jouer(base(), { type: 'ECOUTER' }, { type: 'PLACER', position: 0 });
    expect(e.phase).toBe('resultat');
    expect(e.manche!.resultat!.issue.type).toBe('gardee');
    expect(j(e, 'j1').frise).toEqual(['s1970', 's1980']);
  });

  it('mauvais placement : la carte est défaussée', () => {
    const e = jouer(base(), { type: 'ECOUTER' }, { type: 'PLACER', position: 1 });
    expect(e.manche!.resultat!.issue.type).toBe('defaussee');
    expect(j(e, 'j1').frise).toEqual(['s1980']);
    expect(e.defausse).toContain('s1970');
  });

  it('même année : les deux côtés sont acceptés', () => {
    for (const position of [0, 1]) {
      const e = scenario(partie(['original', 'original'], { jetonsActives: false }), [['s1980'], ['s1990']], 's1980b');
      const r = jouer(e, { type: 'ECOUTER' }, { type: 'PLACER', position });
      expect(r.manche!.resultat!.issue.type).toBe('gardee');
    }
  });

  it('passe au joueur suivant et tire une nouvelle chanson jamais sortie', () => {
    const e = jouer(base(), { type: 'ECOUTER' }, { type: 'PLACER', position: 0 }, { type: 'SUIVANT' });
    expect(e.actif).toBe(1);
    expect(e.phase).toBe('intro');
    expect(['s1970', 's1980', 's1990']).not.toContain(e.manche!.chansonId);
  });

  it('refuse un placement avant l\'écoute', () => {
    const e = base();
    expect(appliquer(e, { type: 'PLACER', position: 0 }, cat)).toBe(e);
  });

  it('victoire dès que le nombre de cartes est atteint', () => {
    const e = scenario(partie(['original', 'original'], { jetonsActives: false, cartesPourGagner: 2 }), [['s1980'], ['s1990']], 's2000');
    const r = jouer(e, { type: 'ECOUTER' }, { type: 'PLACER', position: 1 });
    expect(r.fin).toEqual({ motif: 'victoire', gagnantId: 'j1' });
    expect(jouer(r, { type: 'SUIVANT' }).phase).toBe('fin');
  });
});

describe('jetons', () => {
  it('gagner un jeton en nommant la chanson, même mal placée', () => {
    const e = scenario(partie(['original', 'original']), [['s1980'], ['s1990']], 's1970', [2, 0]);
    let r = jouer(e, { type: 'ECOUTER' }, { type: 'PLACER', position: 1 });
    expect(r.phase).toBe('revelation');
    expect(validationEnAttente(r, cat)).toBe('j1');
    r = jouer(r, { type: 'VALIDER_NOM', joueurId: 'j1', trouve: true });
    expect(r.manche!.resultat!.issue.type).toBe('defaussee');
    expect(j(r, 'j1').jetons).toBe(3);
  });

  it('plafond de 5 jetons', () => {
    const e = scenario(partie(['original', 'original']), [['s1980'], ['s1990']], 's1970', [5, 0]);
    const r = jouer(e, { type: 'ECOUTER' }, { type: 'PLACER', position: 0 }, { type: 'VALIDER_NOM', joueurId: 'j1', trouve: true });
    expect(j(r, 'j1').jetons).toBe(5);
  });

  it('passer coûte 1 jeton et remplace la chanson', () => {
    const e = scenario(partie(['original', 'original']), [['s1980'], ['s1990']], 's1970', [2, 0]);
    const r = jouer(e, { type: 'ECOUTER' }, { type: 'PASSER' });
    expect(j(r, 'j1').jetons).toBe(1);
    expect(r.manche!.chansonId).not.toBe('s1970');
    expect(r.utilisees).toContain('s1970');
    expect(r.phase).toBe('intro');
  });

  it('passer impossible sans jeton', () => {
    const e = jouer(scenario(partie(['original', 'original']), [['s1980'], ['s1990']], 's1970', [0, 0]), { type: 'ECOUTER' });
    expect(appliquer(e, { type: 'PASSER' }, cat)).toBe(e);
  });

  it('achat direct : 3 jetons, avant l\'écoute uniquement, carte bien placée', () => {
    const e = scenario(partie(['original', 'original']), [['s1980'], ['s1990']], 's1970', [3, 0]);
    expect(peutAcheter(e)).toBe(true);
    const r = jouer(e, { type: 'ACHETER' });
    expect(j(r, 'j1').jetons).toBe(0);
    expect(j(r, 'j1').frise).toHaveLength(2);
    const annees = j(r, 'j1').frise.map((id) => cat[id].annee);
    expect([...annees].sort((a, b) => a - b)).toEqual(annees);
    const ecoute = jouer(scenario(partie(['original', 'original']), [['s1980'], ['s1990']], 's1970', [3, 0]), { type: 'ECOUTER' });
    expect(appliquer(ecoute, { type: 'ACHETER' }, cat)).toBe(ecoute);
  });

  it('achat impossible avec moins de 3 jetons', () => {
    expect(peutAcheter(scenario(partie(['original', 'original']), [['s1980'], ['s1990']], 's1970', [2, 0]))).toBe(false);
  });
});

describe('contestations', () => {
  /** J1 actif (frise 1960, 1980), chanson de 1970 : bon emplacement = 1. */
  const base = (niveaux: Niveau[] = ['original', 'original', 'original', 'original'], jetons = [2, 2, 2, 2]) =>
    jouer(
      scenario(partie(niveaux), [['s1960', 's1980'], ['s1990'], ['s2000'], ['s2010']], 's1970', jetons),
      { type: 'ECOUTER' },
    );

  it('ouvre la phase de contestation après le placement', () => {
    const e = jouer(base(), { type: 'PLACER', position: 0 });
    expect(e.phase).toBe('contestation');
    expect(contestatairesPossibles(e).map((x) => x.id)).toEqual(['j2', 'j3', 'j4']);
    expect(positionsLibres(e)).toEqual([1, 2]);
  });

  it('pas de contestation si personne n\'a de jeton', () => {
    const e = jouer(base(undefined, [2, 0, 0, 0]), { type: 'PLACER', position: 1 });
    expect(e.phase).not.toBe('contestation');
  });

  it('joueur actif correct : il garde la carte, les jetons misés sont perdus', () => {
    let e = jouer(base(), { type: 'PLACER', position: 1 }, { type: 'CONTESTER', joueurId: 'j2', position: 0 });
    expect(j(e, 'j2').jetons).toBe(1);
    e = jouer(e, { type: 'REVELER' }, { type: 'VALIDER_NOM', joueurId: 'j1', trouve: false });
    expect(e.manche!.resultat!.issue.type).toBe('gardee');
    expect(j(e, 'j1').frise).toEqual(['s1960', 's1970', 's1980']);
    expect(j(e, 'j2').jetons).toBe(1);
  });

  it('deux contestataires ne peuvent pas choisir le même emplacement', () => {
    const e = jouer(base(), { type: 'PLACER', position: 0 }, { type: 'CONTESTER', joueurId: 'j2', position: 1 });
    const refus = appliquer(e, { type: 'CONTESTER', joueurId: 'j3', position: 1 }, cat);
    expect(refus).toBe(e);
    expect(appliquer(e, { type: 'CONTESTER', joueurId: 'j3', position: 0 }, cat)).toBe(e); // emplacement du joueur actif
    expect(appliquer(e, { type: 'CONTESTER', joueurId: 'j2', position: 2 }, cat)).toBe(e); // déjà contesté
  });

  it('contestations multiples : le contestataire correct vole la carte', () => {
    let e = jouer(
      base(),
      { type: 'PLACER', position: 0 },
      { type: 'CONTESTER', joueurId: 'j3', position: 2 },
      { type: 'CONTESTER', joueurId: 'j2', position: 1 },
    );
    expect(contestatairesPossibles(e)).toEqual([]); // plus d'emplacement libre
    e = jouer(e, { type: 'REVELER' }, { type: 'VALIDER_NOM', joueurId: 'j1', trouve: false });
    expect(e.manche!.resultat!.issue).toEqual({ type: 'volee', joueurId: 'j2' });
    expect(j(e, 'j2').frise).toEqual(['s1970', 's1990']); // insérée au bon endroit
    expect(j(e, 'j1').frise).toEqual(['s1960', 's1980']);
    expect(j(e, 'j2').jetons).toBe(1); // Original : jeton non rendu
    expect(j(e, 'j3').jetons).toBe(1);
  });

  it('premier arrivé, premier servi quand plusieurs emplacements sont corrects', () => {
    // Frise 1980, 1980b ; chanson de 1980 : tous les emplacements sont corrects, mais l'actif a forcément raison.
    // On teste donc avec l'actif faux : frise 1960, 1970, chanson 1980 → seul l'emplacement 2 est correct.
    let e = jouer(
      scenario(partie(['original', 'original', 'original']), [['s1960', 's1970'], ['s1990'], ['s2000']], 's1980', [2, 2, 2]),
      { type: 'ECOUTER' },
      { type: 'PLACER', position: 0 },
      { type: 'CONTESTER', joueurId: 'j3', position: 2 },
      { type: 'CONTESTER', joueurId: 'j2', position: 1 },
      { type: 'REVELER' },
      { type: 'VALIDER_NOM', joueurId: 'j1', trouve: false },
    );
    expect(e.manche!.resultat!.issue).toEqual({ type: 'volee', joueurId: 'j3' });
  });

  it('personne n\'a raison : carte défaussée, jetons perdus', () => {
    // frise 1960, 1980 ; chanson 1970 ; actif en 2, contestataire en 0.
    const e = jouer(
      base(),
      { type: 'PLACER', position: 2 },
      { type: 'CONTESTER', joueurId: 'j2', position: 0 },
      { type: 'REVELER' },
      { type: 'VALIDER_NOM', joueurId: 'j1', trouve: true },
    );
    expect(e.manche!.resultat!.issue.type).toBe('defaussee');
    expect(j(e, 'j2').jetons).toBe(1);
    expect(j(e, 'j1').jetons).toBe(3); // jeton gagné par le nom malgré tout
  });

  it('un vol peut faire gagner le contestataire', () => {
    const e = jouer(
      scenario(partie(['original', 'original'], { cartesPourGagner: 3 }), [['s1960', 's1980'], ['s1990', 's2000']], 's1970', [2, 2]),
      { type: 'ECOUTER' },
      { type: 'PLACER', position: 0 },
      { type: 'CONTESTER', joueurId: 'j2', position: 1 },
      { type: 'REVELER' },
      { type: 'VALIDER_NOM', joueurId: 'j1', trouve: false },
    );
    expect(e.fin).toEqual({ motif: 'victoire', gagnantId: 'j2' });
  });
});

describe('niveau Pro', () => {
  const base = () =>
    jouer(scenario(partie(['pro', 'pro']), [['s1960', 's1980'], ['s1990']], 's1970', [5, 5]), { type: 'ECOUTER' });

  it('bon emplacement mais nom non trouvé : carte défaussée, aucun jeton gagné', () => {
    let e = jouer(base(), { type: 'PLACER', position: 1 }, { type: 'REVELER' });
    expect(validationEnAttente(e, cat)).toBe('j1');
    e = jouer(e, { type: 'VALIDER_NOM', joueurId: 'j1', trouve: false });
    expect(e.manche!.resultat!.issue.type).toBe('defaussee');
    expect(j(e, 'j1').jetons).toBe(5);
  });

  it('bon emplacement et nom trouvé : carte gardée, pas de jeton gagné', () => {
    const e = jouer(base(), { type: 'PLACER', position: 1 }, { type: 'REVELER' }, { type: 'VALIDER_NOM', joueurId: 'j1', trouve: true });
    expect(e.manche!.resultat!.issue.type).toBe('gardee');
    expect(j(e, 'j1').jetons).toBe(5);
  });

  it('mauvais emplacement : aucune question pour le joueur actif', () => {
    const e = jouer(base(), { type: 'PLACER', position: 0 }, { type: 'REVELER' });
    expect(e.phase).toBe('resultat');
    expect(e.manche!.resultat!.issue.type).toBe('defaussee');
  });

  it('vol réussi : il faut le nom, et le jeton misé est rendu', () => {
    let e = jouer(base(), { type: 'PLACER', position: 0 }, { type: 'CONTESTER', joueurId: 'j2', position: 1 });
    expect(j(e, 'j2').jetons).toBe(4);
    e = jouer(e, { type: 'REVELER' });
    expect(validationEnAttente(e, cat)).toBe('j2');
    e = jouer(e, { type: 'VALIDER_NOM', joueurId: 'j2', trouve: true });
    expect(e.manche!.resultat!.issue).toEqual({ type: 'volee', joueurId: 'j2' });
    expect(j(e, 'j2').jetons).toBe(5);
  });

  it('vol sans le nom : échec, jeton perdu', () => {
    const e = jouer(
      base(),
      { type: 'PLACER', position: 0 },
      { type: 'CONTESTER', joueurId: 'j2', position: 1 },
      { type: 'REVELER' },
      { type: 'VALIDER_NOM', joueurId: 'j2', trouve: false },
    );
    expect(e.manche!.resultat!.issue.type).toBe('defaussee');
    expect(j(e, 'j2').jetons).toBe(4);
  });

  it('actif Pro correct mais sans le nom : le contestataire peut voler', () => {
    // frise 1980, 1980b → chanson 1980 ... on prend frise [1960,1980], chanson 1970, actif en 1 (correct).
    const e = jouer(
      base(),
      { type: 'PLACER', position: 1 },
      { type: 'CONTESTER', joueurId: 'j2', position: 0 },
      { type: 'REVELER' },
      { type: 'VALIDER_NOM', joueurId: 'j1', trouve: false },
    );
    // Le contestataire est en 0 (faux) : défausse.
    expect(e.manche!.resultat!.issue.type).toBe('defaussee');
  });
});

describe('niveau Expert', () => {
  const base = () =>
    jouer(scenario(partie(['expert', 'expert']), [['s1960', 's1980'], ['s1990']], 's1970', [3, 3]), { type: 'ECOUTER' });

  it('demande l\'année après le placement', () => {
    const e = jouer(base(), { type: 'PLACER', position: 1 });
    expect(e.phase).toBe('annee');
    expect(appliquer(e, { type: 'SAISIR_ANNEE', annee: 12 }, cat)).toBe(e);
  });

  it('bon emplacement + nom + année exacte : carte gardée', () => {
    const e = jouer(
      base(),
      { type: 'PLACER', position: 1 },
      { type: 'SAISIR_ANNEE', annee: 1970 },
      { type: 'REVELER' },
      { type: 'VALIDER_NOM', joueurId: 'j1', trouve: true },
    );
    expect(e.manche!.resultat!.issue.type).toBe('gardee');
    expect(e.manche!.resultat!.anneeCorrecte).toBe(true);
  });

  it('année fausse : carte défaussée sans même demander le nom', () => {
    const e = jouer(base(), { type: 'PLACER', position: 1 }, { type: 'SAISIR_ANNEE', annee: 1971 }, { type: 'REVELER' });
    expect(e.phase).toBe('resultat');
    expect(e.manche!.resultat!.issue.type).toBe('defaussee');
  });

  it('contestataire Expert : doit saisir une année ; vol réussi rend le jeton', () => {
    let e = jouer(base(), { type: 'PLACER', position: 0 }, { type: 'SAISIR_ANNEE', annee: 1970 });
    expect(appliquer(e, { type: 'CONTESTER', joueurId: 'j2', position: 1 }, cat)).toBe(e);
    e = jouer(e, { type: 'CONTESTER', joueurId: 'j2', position: 1, annee: 1970 }, { type: 'REVELER' });
    e = jouer(e, { type: 'VALIDER_NOM', joueurId: 'j2', trouve: true });
    expect(e.manche!.resultat!.issue).toEqual({ type: 'volee', joueurId: 'j2' });
    expect(j(e, 'j2').jetons).toBe(3);
  });

  it('niveaux mélangés : un Original vole sans nom ni année, sans récupérer son jeton', () => {
    const e = jouer(
      scenario(partie(['expert', 'original']), [['s1960', 's1980'], ['s1990']], 's1970', [3, 2]),
      { type: 'ECOUTER' },
      { type: 'PLACER', position: 0 },
      { type: 'SAISIR_ANNEE', annee: 1970 },
      { type: 'CONTESTER', joueurId: 'j2', position: 1 },
      { type: 'REVELER' },
    );
    expect(e.manche!.resultat!.issue).toEqual({ type: 'volee', joueurId: 'j2' });
    expect(j(e, 'j2').jetons).toBe(1);
  });
});

describe('mode coopératif', () => {
  const coop = (r: Partial<Reglages> = {}) =>
    creerPartie({
      joueurs: [{ nom: 'A', couleur: '#f00', niveau: 'expert' }, { nom: 'B', couleur: '#0f0', niveau: 'original' }],
      reglages: reglagesTest({ mode: 'cooperatif', ...r }),
      catalogue: cat,
      eligibles: tous,
      memoire: [],
      graine: 5,
    });

  it('une frise commune et 5 jetons d\'équipe', () => {
    const e = coop();
    expect(e.friseCommune).toHaveLength(1);
    expect(e.jetonsEquipe).toBe(5);
    expect(e.joueurs.every((x) => x.frise.length === 0 && x.niveau === 'original')).toBe(true);
  });

  it('chaque erreur coûte un jeton, sans contestation', () => {
    const e = jouer(scenario(coop(), [['s1980']], 's1970'), { type: 'ECOUTER' }, { type: 'PLACER', position: 1 });
    expect(e.phase).toBe('resultat');
    expect(e.jetonsEquipe).toBe(4);
    expect(e.manche!.resultat!.jetonEquipePerdu).toBe(true);
  });

  it('victoire à N cartes', () => {
    const e = jouer(scenario(coop({ cartesPourGagner: 2 }), [['s1980']], 's1970'), { type: 'ECOUTER' }, { type: 'PLACER', position: 0 });
    expect(e.friseCommune).toEqual(['s1970', 's1980']);
    expect(e.fin).toEqual({ motif: 'victoire', gagnantId: null });
  });

  it('défaite à 0 jeton', () => {
    let e: EtatJeu = { ...scenario(coop(), [['s1980']], 's1970'), jetonsEquipe: 1 };
    e = jouer(e, { type: 'ECOUTER' }, { type: 'PLACER', position: 1 });
    expect(e.jetonsEquipe).toBe(0);
    expect(e.fin).toEqual({ motif: 'defaite', gagnantId: null });
    expect(jouer(e, { type: 'SUIVANT' }).phase).toBe('fin');
  });

  it('score maximal : pas de victoire à N cartes, on continue', () => {
    const e = jouer(
      scenario(coop({ cartesPourGagner: 2, scoreMaximal: true }), [['s1980']], 's1970'),
      { type: 'ECOUTER' },
      { type: 'PLACER', position: 0 },
    );
    expect(e.fin).toBeNull();
    const s = jouer(e, { type: 'SUIVANT' });
    expect(s.phase).toBe('intro');
    expect(s.actif).toBe(1);
  });
});

describe('robustesse', () => {
  it('extrait indisponible : nouvelle chanson sans pénalité', () => {
    const e = scenario(partie(['original', 'original']), [['s1980'], ['s1990']], 's1970', [2, 2]);
    const r = jouer(e, { type: 'ECOUTER' }, { type: 'INDISPONIBLE', chansonId: 's1970' });
    expect(r.manche!.chansonId).not.toBe('s1970');
    expect(r.manche!.message).toMatch(/indisponible/);
    expect(j(r, 'j1').jetons).toBe(2);
    expect(r.phase).toBe('intro');
  });

  it('annuler la dernière action', () => {
    const e = scenario(partie(['original', 'original'], { jetonsActives: false }), [['s1980'], ['s1990']], 's1970');
    const r = jouer(e, { type: 'ECOUTER' }, { type: 'PLACER', position: 1 });
    expect(r.phase).toBe('resultat');
    const u = jouer(r, { type: 'ANNULER' });
    expect(u.phase).toBe('ecoute');
    expect(u.defausse).toEqual([]);
    expect(jouer(u, { type: 'ANNULER' }).phase).toBe('intro');
  });

  it('pioche vide : fin de partie, le meilleur gagne', () => {
    const e = { ...scenario(partie(['original', 'original'], { jetonsActives: false }), [['s1960', 's1980'], ['s1990']], 's1970'), pioche: [] };
    const r = jouer(e, { type: 'ECOUTER' }, { type: 'PLACER', position: 1 }, { type: 'SUIVANT' });
    expect(r.phase).toBe('fin');
    expect(r.fin).toEqual({ motif: 'pioche-vide', gagnantId: 'j1' });
  });

  it('l\'état est sérialisable en JSON (sauvegarde localStorage)', () => {
    const e = jouer(partie(['original', 'pro']), { type: 'ECOUTER' });
    expect(JSON.parse(JSON.stringify(e))).toEqual(e);
  });
});

describe('mode table (deux équipes face à face)', () => {
  it('conserve le côté de chaque équipe et le reprend en revanche', async () => {
    const { coteActif, coteOppose, revanche } = await import('./moteur');
    const e = creerPartie({
      joueurs: [
        { nom: 'Bleus', couleur: '#00f', niveau: 'original', cote: 'bas' },
        { nom: 'Rouges', couleur: '#f00', niveau: 'original', cote: 'haut' },
      ],
      reglages: reglagesTest(),
      catalogue: cat,
      eligibles: tous,
      memoire: [],
      graine: 9,
    });
    expect(coteActif(e)).toBe('bas');
    expect(coteActif({ ...e, actif: 1 })).toBe('haut');
    expect(coteOppose('haut')).toBe('bas');
    const r = revanche(e, { catalogue: cat, eligibles: tous, memoire: e.utilisees, graine: 10 });
    expect(r.joueurs.map((j) => j.cote)).toEqual(['bas', 'haut']);
  });
});
