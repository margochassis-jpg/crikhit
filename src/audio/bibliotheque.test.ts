import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { Bibliotheque, chansonPerso, trouverDansCatalogue, type FichierAudio } from './bibliotheque';

const fichier = (o: Partial<FichierAudio> = {}): FichierAudio => ({
  id: 'f1',
  chansonId: 'perso-f1',
  titre: 'Notre chanson',
  artiste: 'Tonton',
  annee: 1999,
  debut: 15,
  duree: 30,
  francophone: true,
  nomFichier: 'a.mp3',
  type: 'audio/mpeg',
  blob: new Blob([new Uint8Array([1, 2, 3])]),
  ajouteLe: 0,
  ...o,
});

describe('Bibliothèque (IndexedDB)', () => {
  it('enregistre, liste, retrouve par chanson et supprime', async () => {
    const b = new Bibliotheque();
    await b.enregistrer(fichier());
    await b.enregistrer(fichier({ id: 'f2', chansonId: 'renaud-mistral-gagnant' }));
    expect((await b.lister()).map((f) => f.id).sort()).toEqual(['f1', 'f2']);
    expect((await b.pourChanson('renaud-mistral-gagnant'))?.id).toBe('f2');
    await b.supprimer('f2');
    expect(await b.pourChanson('renaud-mistral-gagnant')).toBeNull();
  });
});

describe('correspondance avec le catalogue', () => {
  const cat = [
    { id: 'renaud-mistral-gagnant', titre: 'Mistral gagnant', artiste: 'Renaud', annee: 1985, trackId: 1, tags: ['fr'] },
    { id: 'queen-bohemian-rhapsody', titre: 'Bohemian Rhapsody', artiste: 'Queen', annee: 1975, trackId: 2, tags: ['int'] },
  ];
  it('retrouve une chanson malgré casse, accents et mentions', () => {
    expect(trouverDansCatalogue('mistral gagnant', 'RENAUD', cat)?.id).toBe('renaud-mistral-gagnant');
    expect(trouverDansCatalogue('Bohemian Rhapsody (Remastered 2011)', 'Queen', cat)?.id).toBe('queen-bohemian-rhapsody');
    expect(trouverDansCatalogue('Inconnue', 'Personne', cat)).toBeNull();
  });
  it('crée une chanson personnelle jouable', () => {
    expect(chansonPerso(fichier())).toEqual({ id: 'perso-f1', titre: 'Notre chanson', artiste: 'Tonton', annee: 1999, trackId: null, tags: ['perso', 'fr'] });
  });
});
