/** Création de partie et revanche, à partir des réglages et des chansons jouables. */
import { estJouable } from '../data/catalogue';
import { creerPartie, revanche } from '../game/moteur';
import { filtrerCatalogue, majMemoire } from '../game/tirage';
import type { Catalogue, ConfigJoueur, EtatJeu, Filtres, Reglages } from '../game/types';
import { chargerMemoire, sauverMemoire } from './stockage';

/** Chansons tirables : filtres + extrait en ligne ou fichier importé (hors ligne : fichiers seulement). */
export function chansonsEligibles(catalogue: Catalogue, filtres: Filtres, locales: Set<string>, enLigne: boolean): string[] {
  return filtrerCatalogue(catalogue, filtres, (c) => estJouable(c, locales, enLigne));
}

const graine = () => (Math.random() * 2 ** 32) >>> 0;

export function nouvellePartie(
  joueurs: ConfigJoueur[],
  reglages: Reglages,
  catalogue: Catalogue,
  locales: Set<string>,
  enLigne: boolean,
): EtatJeu {
  return creerPartie({
    joueurs,
    reglages,
    catalogue,
    eligibles: chansonsEligibles(catalogue, reglages.filtres, locales, enLigne),
    memoire: chargerMemoire(),
    graine: graine(),
  });
}

/** Revanche : mêmes joueurs ; on mémorise d'abord les chansons de la partie terminée. */
export function lancerRevanche(e: EtatJeu, catalogue: Catalogue, locales: Set<string>, enLigne: boolean): EtatJeu {
  const eligibles = chansonsEligibles(catalogue, e.reglages.filtres, locales, enLigne);
  const memoire = majMemoire(chargerMemoire(), e.utilisees, eligibles);
  sauverMemoire(memoire);
  return revanche(e, { catalogue, eligibles, memoire, graine: graine() });
}

/** Nombre minimal de chansons pour lancer une partie raisonnable. */
export function chansonsNecessaires(nbJoueurs: number, cartesPourGagner: number): number {
  return nbJoueurs + cartesPourGagner + 5;
}
