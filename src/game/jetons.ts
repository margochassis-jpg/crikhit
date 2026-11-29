import type { Niveau } from './types';

export const JETONS_MAX = 5;
export const COUT_PASSER = 1;
export const COUT_ACHAT = 3;
export const COUT_CONTESTER = 1;
export const JETONS_EQUIPE_COOP = 5;

export function jetonsDeDepart(niveau: Niveau): number {
  switch (niveau) {
    case 'original':
      return 2;
    case 'pro':
      return 5;
    case 'expert':
      return 3;
  }
}

/** Ajoute (ou retire) des jetons, borné entre 0 et 5. */
export function ajusterJetons(jetons: number, delta: number): number {
  return Math.max(0, Math.min(JETONS_MAX, jetons + delta));
}

/** Seul le niveau Original permet de gagner des jetons. */
export function peutGagnerJeton(niveau: Niveau): boolean {
  return niveau === 'original';
}
