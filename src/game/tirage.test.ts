import { describe, expect, it } from 'vitest';
import { catalogueTest } from './fixtures';
import { ajusterJetons, jetonsDeDepart } from './jetons';
import { construirePioche, creerAleatoire, filtrerCatalogue, majMemoire, prochaines, tirer } from './tirage';

describe('jetons', () => {
  it('plafonne à 5 et ne descend pas sous 0', () => {
    expect(ajusterJetons(4, 1)).toBe(5);
    expect(ajusterJetons(5, 1)).toBe(5);
    expect(ajusterJetons(5, 3)).toBe(5);
    expect(ajusterJetons(1, -3)).toBe(0);
  });
  it('jetons de départ par niveau', () => {
    expect(jetonsDeDepart('original')).toBe(2);
    expect(jetonsDeDepart('pro')).toBe(5);
    expect(jetonsDeDepart('expert')).toBe(3);
  });
});

describe('filtres', () => {
  const c = catalogueTest();
  it('exclut Noël si demandé', () => {
    const f = filtrerCatalogue(c, { decennies: [], francophoneUniquement: false, noel: false });
    expect(f).not.toContain('noel1');
    expect(filtrerCatalogue(c, { decennies: [], francophoneUniquement: false, noel: true })).toContain('noel1');
  });
  it('filtre par décennie et langue', () => {
    const f = filtrerCatalogue(c, { decennies: [1980], francophoneUniquement: true, noel: false });
    expect(f.sort()).toEqual(['s1980', 's1983', 's1986', 's1989']);
  });
  it('filtre par style (type de partie « Ambiance »)', () => {
    const avecStyle = { ...c, fete: { ...c.s1999, id: 'fete', tags: ['int', 'ambiance'] } };
    expect(filtrerCatalogue(avecStyle, { decennies: [], francophoneUniquement: false, style: 'ambiance', noel: true })).toEqual(['fete']);
    expect(filtrerCatalogue(avecStyle, { decennies: [], francophoneUniquement: false, style: null, noel: true })).toContain('s1999');
  });
  it('regroupe les chansons d’avant 1950 dans « Avant 50 »', () => {
    const ancien = { ...c, vieux: { ...c.s1950, id: 'vieux', annee: 1930 } };
    expect(filtrerCatalogue(ancien, { decennies: [1940], francophoneUniquement: false, noel: true })).toEqual(['vieux']);
  });
  it('filtre de disponibilité (hors ligne)', () => {
    const f = filtrerCatalogue(c, { decennies: [], francophoneUniquement: false, noel: true }, (s) => s.id === 's1999');
    expect(f).toEqual(['s1999']);
  });
});

describe('pioche', () => {
  it('ne sort jamais deux fois la même chanson', () => {
    let pioche = construirePioche(['a', 'b', 'c'], [], creerAleatoire(1));
    const sorties: string[] = [];
    for (let i = 0; i < 3; i++) {
      const t = tirer(pioche, sorties);
      sorties.push(t.id!);
      pioche = t.pioche;
    }
    expect(new Set(sorties).size).toBe(3);
    expect(tirer(pioche, sorties).id).toBeNull();
  });

  it('ignore les chansons déjà utilisées même si elles sont dans la pioche', () => {
    expect(tirer(['a', 'b'], ['a']).id).toBe('b');
  });

  it('place les chansons des parties précédentes en dernier', () => {
    const p = construirePioche(['a', 'b', 'c', 'd'], ['a', 'b'], creerAleatoire(42));
    expect(p.slice(0, 2).sort()).toEqual(['c', 'd']);
    expect(p.slice(2).sort()).toEqual(['a', 'b']);
  });

  it('est déterministe pour une graine donnée', () => {
    const ids = Array.from({ length: 50 }, (_, i) => `x${i}`);
    expect(construirePioche(ids, [], creerAleatoire(7))).toEqual(construirePioche(ids, [], creerAleatoire(7)));
  });

  it('donne les 3 prochaines chansons à précharger', () => {
    expect(prochaines(['a', 'b', 'c', 'd'])).toEqual(['a', 'b', 'c']);
  });

  it('réinitialise la mémoire quand le catalogue est épuisé', () => {
    expect(majMemoire(['a'], ['b'], ['a', 'b', 'c']).sort()).toEqual(['a', 'b']);
    expect(majMemoire(['a', 'b'], ['c'], ['a', 'b', 'c'])).toEqual(['c']);
  });
});
