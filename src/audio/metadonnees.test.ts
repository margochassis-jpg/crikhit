import { describe, expect, it } from 'vitest';
import { depuisNomFichier, lireMetadonnees } from './metadonnees';

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const syncsafe = (n: number) => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127];

function id3(version: 3 | 4, frames: [string, string][]): Uint8Array {
  const corps = frames.flatMap(([id, val]) => {
    const data = [3, ...new TextEncoder().encode(val)]; // UTF-8
    return [...ascii(id), ...(version === 4 ? syncsafe(data.length) : be32(data.length)), 0, 0, ...data];
  });
  return new Uint8Array([...ascii('ID3'), version, 0, 0, ...syncsafe(corps.length), ...corps, 0xff, 0xfb]);
}

function boite(type: string, contenu: number[]): number[] {
  const t = [...type].map((c) => c.charCodeAt(0)); // type sur 4 octets latin1 (© = 0xA9)
  return [...be32(8 + contenu.length), ...t, ...contenu];
}

function mp4(champs: Record<string, string>): Uint8Array {
  const items = Object.entries(champs).flatMap(([k, v]) =>
    boite(k, boite('data', [0, 0, 0, 1, 0, 0, 0, 0, ...new TextEncoder().encode(v)])),
  );
  const meta = boite('meta', [0, 0, 0, 0, ...boite('ilst', items)]);
  return new Uint8Array([...boite('ftyp', ascii('M4A ')), ...boite('moov', boite('udta', meta))]);
}

describe('métadonnées', () => {
  it('lit un mp3 ID3v2.3', () => {
    const m = lireMetadonnees(id3(3, [['TIT2', 'Mistral gagnant'], ['TPE1', 'Renaud'], ['TYER', '1985']]));
    expect(m).toEqual({ titre: 'Mistral gagnant', artiste: 'Renaud', annee: 1985 });
  });

  it('lit un mp3 ID3v2.4 avec accents', () => {
    const m = lireMetadonnees(id3(4, [['TIT2', 'Désenchantée'], ['TPE1', 'Mylène Farmer'], ['TDRC', '1991-03-18']]));
    expect(m).toEqual({ titre: 'Désenchantée', artiste: 'Mylène Farmer', annee: 1991 });
  });

  it('lit un m4a (atomes iTunes)', () => {
    const m = lireMetadonnees(mp4({ '©nam': 'Santé', '©ART': 'Stromae', '©day': '2021-10-15T07:00:00Z' }));
    expect(m).toEqual({ titre: 'Santé', artiste: 'Stromae', annee: 2021 });
  });

  it('fichier inconnu : rien', () => {
    expect(lireMetadonnees(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))).toEqual({});
  });

  it('devine depuis le nom de fichier', () => {
    expect(depuisNomFichier('03 - Renaud - Mistral gagnant.mp3')).toEqual({ artiste: 'Renaud', titre: 'Mistral gagnant' });
    expect(depuisNomFichier('Ma_chanson.m4a')).toEqual({ titre: 'Ma chanson' });
  });
});
