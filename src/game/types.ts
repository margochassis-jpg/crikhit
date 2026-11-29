export type Niveau = 'original' | 'pro' | 'expert';
export type Mode = 'competitif' | 'cooperatif';

export interface Chanson {
  id: string;
  titre: string;
  artiste: string;
  /** Année de sortie ORIGINALE du single (jamais la date iTunes). */
  annee: number;
  /** Identifiant iTunes ; null pour un fichier personnel sans équivalent en ligne. */
  trackId: number | null;
  /** Identifiant Deezer, seconde source d'extrait quand iTunes n'a pas la chanson. */
  deezerId?: number | null;
  tags: string[];
}

export type Catalogue = Record<string, Chanson>;

export interface Filtres {
  /** Décennies retenues (1950, 1960…). Vide = toutes. */
  decennies: number[];
  francophoneUniquement: boolean;
  /** Style imposé (tag de chanson, ex. « ambiance »). Absent ou null = tous les styles. */
  style?: string | null;
  /** Inclure les chansons de Noël. */
  noel: boolean;
}

export interface Reglages {
  mode: Mode;
  jetonsActives: boolean;
  cartesPourGagner: number;
  /** Coopératif : continuer jusqu'à épuisement des jetons. */
  scoreMaximal: boolean;
  filtres: Filtres;
}

/** Côté de la table où se trouve l'équipe (iPad posé à plat au milieu). */
export type Cote = 'bas' | 'haut';

export interface ConfigJoueur {
  nom: string;
  couleur: string;
  niveau: Niveau;
  /** Mode « table » : l'interface se tourne vers ce côté pendant le tour de l'équipe. */
  cote?: Cote;
}

export interface Joueur extends ConfigJoueur {
  id: string;
  jetons: number;
  /** Identifiants de chansons, triés par année croissante. */
  frise: string[];
}

export interface Contestation {
  joueurId: string;
  /** Index d'insertion dans la frise du joueur actif (0..longueur). */
  position: number;
  /** Année proposée (contestataire de niveau Expert). */
  annee: number | null;
}

export type Issue =
  | { type: 'gardee' }
  | { type: 'volee'; joueurId: string }
  | { type: 'defaussee' };

export interface ResultatManche {
  issue: Issue;
  placementCorrect: boolean;
  anneeCorrecte: boolean | null;
  /** Le joueur actif gagne un jeton (artiste + titre, niveau Original). */
  jetonGagne: boolean;
  /** Contestataire dont le jeton misé est rendu (vol réussi en Pro/Expert). */
  jetonRendu: string | null;
  /** Coopératif : un jeton d'équipe perdu. */
  jetonEquipePerdu: boolean;
}

export interface Manche {
  chansonId: string;
  ecoutee: boolean;
  position: number | null;
  anneeProposee: number | null;
  contestations: Contestation[];
  /** Validations de la tablée « artiste et titre trouvés ». */
  nomsTrouves: Record<string, boolean>;
  resultat: ResultatManche | null;
  /** Chanson obtenue par achat direct pendant ce tour. */
  achat: string | null;
  /** Message discret (extrait indisponible, chanson passée…). */
  message: string | null;
}

export type Phase =
  | 'intro'
  | 'ecoute'
  | 'annee'
  | 'contestation'
  | 'revelation'
  | 'resultat'
  | 'fin';

export type MotifFin = 'victoire' | 'defaite' | 'pioche-vide';

export interface EtatJeu {
  version: 1;
  reglages: Reglages;
  joueurs: Joueur[];
  actif: number;
  tour: number;
  phase: Phase;
  manche: Manche | null;
  /** Ordre de tirage pré-mélangé : les prochaines chansons sont en tête. */
  pioche: string[];
  /** Toutes les chansons sorties dans cette partie. */
  utilisees: string[];
  defausse: string[];
  /** Coopératif. */
  friseCommune: string[];
  jetonsEquipe: number;
  fin: { motif: MotifFin; gagnantId: string | null } | null;
  /** Pile d'annulation (états précédents, sans leur propre pile). */
  annulation: Omit<EtatJeu, 'annulation'>[];
}
