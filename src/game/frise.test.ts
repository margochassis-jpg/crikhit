import { describe, expect, it } from 'vitest';
import { insererTrie, placementCorrect, positionsCorrectes } from './frise';
import { catalogueTest } from './fixtures';

describe('placementCorrect', () => {
  const frise = [1970, 1985, 2001];

  it('accepte un placement en début de frise', () => {
    expect(placementCorrect(frise, 0, 1962)).toBe(true);
    expect(placementCorrect(frise, 0, 1990)).toBe(false);
  });

  it('accepte un placement au milieu', () => {
    expect(placementCorrect(frise, 1, 1977)).toBe(true);
    expect(placementCorrect(frise, 2, 1995)).toBe(true);
    expect(placementCorrect(frise, 1, 1995)).toBe(false);
  });

  it('accepte un placement en fin de frise', () => {
    expect(placementCorrect(frise, 3, 2020)).toBe(true);
    expect(placementCorrect(frise, 3, 1999)).toBe(false);
  });

  it('frise vide : un seul emplacement, toujours correct', () => {
    expect(placementCorrect([], 0, 1999)).toBe(true);
  });

  it('années identiques : les deux côtés sont corrects', () => {
    expect(placementCorrect(frise, 1, 1985)).toBe(true);
    expect(placementCorrect(frise, 2, 1985)).toBe(true);
    expect(placementCorrect(frise, 0, 1985)).toBe(false);
    expect(positionsCorrectes([1980, 1980], 1980)).toEqual([0, 1, 2]);
  });

  it('refuse une position hors limites', () => {
    expect(placementCorrect(frise, -1, 1960)).toBe(false);
    expect(placementCorrect(frise, 4, 2030)).toBe(false);
    expect(placementCorrect(frise, 1.5, 1975)).toBe(false);
  });
});

describe('insererTrie', () => {
  it('insère au bon endroit', () => {
    const c = catalogueTest();
    expect(insererTrie(['s1960', 's1990'], 's1975', c)).toEqual(['s1960', 's1975', 's1990']);
    expect(insererTrie(['s1960', 's1990'], 's1950', c)).toEqual(['s1950', 's1960', 's1990']);
    expect(insererTrie(['s1960', 's1990'], 's2010', c)).toEqual(['s1960', 's1990', 's2010']);
    expect(insererTrie(['s1980', 's1990'], 's1980b', c)).toEqual(['s1980', 's1980b', 's1990']);
  });
});
