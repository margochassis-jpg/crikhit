/** Sauvegardes locales (localStorage) : partie en cours, mémoire inter-parties, records, préférences. */
import type { ConfigJoueur, EtatJeu, Reglages } from '../game/types';

const CLES = {
  partie: 'crikhit.partie.v1',
  memoire: 'crikhit.memoire.v1',
  record: 'crikhit.record-coop.v1',
  prefs: 'crikhit.prefs.v1',
  derniereConfig: 'crikhit.config.v1',
};

function lire<T>(cle: string, defaut: T): T {
  try {
    const brut = localStorage.getItem(cle);
    return brut ? (JSON.parse(brut) as T) : defaut;
  } catch {
    return defaut;
  }
}

function ecrire(cle: string, valeur: unknown) {
  try {
    if (valeur === null) localStorage.removeItem(cle);
    else localStorage.setItem(cle, JSON.stringify(valeur));
  } catch {
    /* stockage plein ou privé : la partie continue sans sauvegarde */
  }
}

export const chargerPartie = () => {
  const e = lire<EtatJeu | null>(CLES.partie, null);
  return e && e.version === 1 ? e : null;
};
export const sauverPartie = (e: EtatJeu | null) => ecrire(CLES.partie, e);

export const chargerMemoire = () => lire<string[]>(CLES.memoire, []);
export const sauverMemoire = (m: string[]) => ecrire(CLES.memoire, m);

export const chargerRecord = () => lire<number>(CLES.record, 0);
export const sauverRecord = (n: number) => ecrire(CLES.record, n);

export interface Preferences {
  themeNoel: boolean;
  modeTable: boolean;
}
export const chargerPrefs = (): Preferences => ({ themeNoel: false, modeTable: true, ...lire<Partial<Preferences>>(CLES.prefs, {}) });
export const sauverPrefs = (p: Preferences) => ecrire(CLES.prefs, p);

export interface DerniereConfig {
  joueurs: ConfigJoueur[];
  reglages: Reglages;
}
export const chargerConfig = () => lire<DerniereConfig | null>(CLES.derniereConfig, null);
export const sauverConfig = (c: DerniereConfig) => ecrire(CLES.derniereConfig, c);
