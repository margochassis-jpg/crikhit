import { describe, expect, it } from 'vitest';
import { CHANSONS, construireCatalogue, estJouable } from './catalogue';

describe('catalogue songs.json', () => {
  it('contient au moins 300 chansons', () => {
    expect(CHANSONS.length).toBeGreaterThanOrEqual(300);
  });

  it('a des identifiants uniques et des champs complets', () => {
    const ids = new Set<string>();
    for (const s of CHANSONS) {
      expect(s.id).toMatch(/^[a-z0-9-]+$/);
      expect(ids.has(s.id)).toBe(false);
      ids.add(s.id);
      expect(s.titre.trim()).not.toBe('');
      expect(s.artiste.trim()).not.toBe('');
      expect(Array.isArray(s.tags)).toBe(true);
      expect(s.trackId === null || Number.isInteger(s.trackId)).toBe(true);
    }
  });

  it('couvre 1950 à 2025 (quelques classiques plus anciens admis)', () => {
    for (const s of CHANSONS) {
      expect(Number.isInteger(s.annee)).toBe(true);
      expect(s.annee).toBeGreaterThanOrEqual(1920);
      expect(s.annee).toBeLessThanOrEqual(2025);
    }
    const decennies = new Set(CHANSONS.map((s) => Math.floor(s.annee / 10) * 10));
    for (const d of [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020]) expect(decennies.has(d)).toBe(true);
  });

  it('assez de chansons pour chaque type de partie', () => {
    const fr = CHANSONS.filter((s) => s.tags.includes('fr')).length;
    expect(fr).toBeGreaterThanOrEqual(300); // Variété française
    expect(CHANSONS.length - fr).toBeGreaterThanOrEqual(250); // la partie normale reste variée
  });

  it('au moins 15 chansons de Noël', () => {
    expect(CHANSONS.filter((s) => s.tags.includes('noel')).length).toBeGreaterThanOrEqual(15);
  });

  it('pas de doublon titre + artiste', () => {
    const cles = CHANSONS.map((s) => `${s.artiste}|${s.titre}`.toLowerCase());
    expect(new Set(cles).size).toBe(cles.length);
  });
});

describe('jouabilité', () => {
  const s = { id: 'x', titre: 't', artiste: 'a', annee: 2000, trackId: null, tags: [] };
  it('fichier importé : jouable même hors ligne', () => {
    expect(estJouable(s, new Set(['x']), false)).toBe(true);
  });
  it('sans fichier : il faut un trackId et du réseau', () => {
    expect(estJouable(s, new Set(), true)).toBe(false);
    expect(estJouable({ ...s, trackId: 1 }, new Set(), true)).toBe(true);
    expect(estJouable({ ...s, trackId: 1 }, new Set(), false)).toBe(false);
  });
  it('les chansons personnelles s’ajoutent au catalogue', () => {
    expect(construireCatalogue([{ ...s, id: 'perso-1' }])['perso-1']).toBeDefined();
  });
});
