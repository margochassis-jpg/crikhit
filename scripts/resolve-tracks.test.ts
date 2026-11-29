import { describe, expect, it } from 'vitest';
import { accordArtiste, artistePrincipal, coeurDuTitre, mentionsDouteuses, normaliser, score } from './resolve-tracks';

const c = { id: 'x', titre: 'Alors on danse', artiste: 'Stromae', annee: 2009, trackId: null, tags: [] };
const r = (o: Record<string, unknown>) => ({ trackId: 1, kind: 'song', previewUrl: 'u', artistName: 'Stromae', trackName: 'Alors on danse', collectionName: 'Cheese', ...o });

describe('choix de la version originale', () => {
  it('normalise titres et artistes', () => {
    expect(coeurDuTitre('Hey Jude (Remastered 2015)')).toBe('hey jude');
    expect(coeurDuTitre('Bohemian Rhapsody - Remastered 2011')).toBe('bohemian rhapsody');
    expect(artistePrincipal('Renaud & Axelle Red')).toBe('renaud');
  });
  it('accepte la version originale', () => {
    expect(score(c, r({}))).not.toBeNull();
  });
  it('rejette karaoké, live, remix, reprise et extraits absents', () => {
    expect(score(c, r({ trackName: 'Alors on danse (Karaoke Version)' }))).toBeNull();
    expect(score(c, r({ trackName: 'Alors on danse (Live)' }))).toBeNull();
    expect(score(c, r({ trackName: 'Alors on danse (Dubdogz Remix)' }))).toBeNull();
    expect(score(c, r({ collectionName: 'Karaoke Hits Vol. 3' }))).toBeNull();
    expect(score(c, r({ artistName: 'The Cover Band' }))).toBeNull();
    expect(score(c, r({ previewUrl: undefined }))).toBeNull();
  });
  it('préfère un album à une compilation', () => {
    expect(score(c, r({}))!).toBeGreaterThan(score(c, r({ collectionName: 'Best of 2009', collectionArtistName: 'Various Artists' }))!);
  });
});

describe('accord des noms d’artistes', () => {
  const a = (x: string, y: string) => accordArtiste(artistePrincipal(x), normaliser(y), artistePrincipal(y));
  it('accepte initiales et noms de famille', () => {
    expect(a('Jean-Jacques Goldman', 'J.J. Goldman')).toBe(-3);
    expect(a('J.J. Lionel', 'JJ Lionel')).toBe(0);
    expect(a('Stromae', 'Stromae')).toBe(0);
  });
  it('refuse un autre artiste', () => {
    expect(a('Jean-Jacques Goldman', 'M. Pokora & Tal')).toBeNull();
    expect(a('Les Rita Mitsouko', 'Mitsouko Tribute')).toBeNull();
  });
});

describe('versions à écarter', () => {
  it('rejette réenregistrements et « Part 2 »', () => {
    expect(score(c, r({ trackName: 'Alors on danse (Version 2005)' }))).toBeNull();
    expect(score(c, r({ trackName: 'Alors on danse (Part. 2)' }))).toBeNull();
  });
  it('exige chaque artiste d’un duo', () => {
    const duo = { ...c, titre: 'Avant toi', artiste: 'Vitaa & Slimane' };
    expect(score(duo, r({ artistName: 'Vitaa', trackName: 'Avant toi (feat. Amel Bent)' }))).toBeNull();
    expect(score(duo, r({ artistName: 'Vitaa & Slimane', trackName: 'Avant toi' }))).not.toBeNull();
  });
});

describe('mentions de version (liste blanche)', () => {
  const ok = (piste: string, titre = 'Titre') => mentionsDouteuses(piste, titre).length === 0;
  it('accepte les mentions sans changement d’enregistrement', () => {
    expect(ok('Hey Jude (Remastered 2015)')).toBe(true);
    expect(ok('Bohemian Rhapsody - Remastered 2011')).toBe(true);
    expect(ok('Heroes (Single Version)')).toBe(true);
    expect(ok('A Whiter Shade of Pale (Original Single Version (2007 Remaster))')).toBe(true);
    expect(ok('Que je t’aime (Version mono originale)')).toBe(true);
    expect(ok('Get Lucky (feat. Pharrell Williams) [Radio Edit]')).toBe(true);
    expect(ok('Ma Meilleure Ennemie (from the series Arcane League of Legends)')).toBe(true);
    expect(ok('(I Can’t Get No) Satisfaction (Mono Version)', "(I Can't Get No) Satisfaction")).toBe(true);
  });
  it('refuse démo, traductions, versions longues, remix et réenregistrements', () => {
    expect(ok('Space Oddity (Full Demo Version)')).toBe(false);
    expect(ok('Les Champs-Élysées (Version anglaise)')).toBe(false);
    expect(ok('Waterloo (Swedish Version)')).toBe(false);
    expect(ok('Billie Jean (Long Version)')).toBe(false);
    expect(ok('Tainted Love (2023 Version)')).toBe(false);
    expect(ok('Let It Go (Armin van Buuren Radio Edit)')).toBe(false);
    expect(ok('Purple Rain (Piano & a Microphone 1983 Version)')).toBe(false);
  });
  it('refuse une troupe qui chante un artiste', () => {
    const brel = { ...c, titre: 'Amsterdam', artiste: 'Jacques Brel' };
    expect(score(brel, r({ artistName: 'Robert Cuccioli & Jacques Brel Is Alive and Well', trackName: 'Amsterdam' }))).toBeNull();
  });
});

describe('cas réels relevés à l’audit', () => {
  it('« MØ » ne passe pas pour Eminem', () => {
    const lose = { ...c, titre: 'Lose Yourself', artiste: 'Eminem' };
    expect(score(lose, r({ artistName: 'MØ', trackName: 'Lose Yourself' }))).toBeNull();
    expect(score(lose, r({ artistName: 'Eminem', trackName: 'Lose Yourself' }))).not.toBeNull();
  });
  it('mentions d’édition acceptées', () => {
    expect(mentionsDouteuses('Message personnel (Remasterisé en 2013)', 'Message personnel')).toEqual([]);
    expect(mentionsDouteuses('Sapés comme jamais (feat. Niska) [Pilule Bleue]', 'Sapés comme jamais')).toEqual([]);
    expect(mentionsDouteuses('Zitti e buoni (Eurovision 2021 - Italy)', 'Zitti e buoni')).toEqual([]);
  });
});

describe('tubes qui sont un remix', () => {
  const c = { id: 'x', titre: 'Cheerleader (Felix Jaehn Remix)', artiste: 'OMI', annee: 2014, trackId: null, tags: [] };
  const r = (trackName: string) => ({ trackId: 1, kind: 'song', previewUrl: 'u', artistName: 'OMI', trackName, collectionName: 'Me 4 U' });
  it('accepte le remix nommé dans le titre du catalogue', () => {
    expect(score(c, r('Cheerleader (Felix Jaehn Remix) [Radio Edit]'))).not.toBeNull();
  });
  it('refuse un autre remix', () => {
    expect(score(c, r('Cheerleader (Ricky Remix)'))).toBeNull();
  });
  it('refuse toujours les remix pour un titre normal', () => {
    expect(score({ ...c, titre: 'Cheerleader' }, r('Cheerleader (Felix Jaehn Remix)'))).toBeNull();
  });
});
