/**
 * Lecture minimale des métadonnées d'un fichier audio importé, pour pré-remplir
 * titre, artiste et année. mp3 : ID3v2.2/2.3/2.4. m4a/mp4 : atomes ©nam, ©ART, ©day.
 * L'année lue ici n'est qu'une suggestion : l'utilisateur la confirme.
 */

export interface Metadonnees {
  titre?: string;
  artiste?: string;
  annee?: number;
}

function anneeDe(s: string | undefined): number | undefined {
  const m = s?.match(/(19|20)\d{2}/);
  return m ? Number(m[0]) : undefined;
}

function decoderTexte(octets: Uint8Array, encodage: number): string {
  const enc = encodage === 0 ? 'latin1' : encodage === 1 ? 'utf-16' : encodage === 2 ? 'utf-16be' : 'utf-8';
  return new TextDecoder(enc).decode(octets).replace(/\u0000+$/g, '').replace(/^﻿/, '').trim();
}

const syncsafe = (b: Uint8Array, i: number) => ((b[i] & 0x7f) << 21) | ((b[i + 1] & 0x7f) << 14) | ((b[i + 2] & 0x7f) << 7) | (b[i + 3] & 0x7f);
const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
const texte = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

export function lireId3(b: Uint8Array): Metadonnees {
  if (texte(b, 0, 3) !== 'ID3') return {};
  const version = b[3];
  const taille = syncsafe(b, 6);
  const fin = Math.min(b.length, 10 + taille);
  const champs: Record<string, string> = {};
  let i = 10;
  if (b[5] & 0x40 && version >= 3) i += version === 4 ? syncsafe(b, i) : u32(b, i) + 4; // en-tête étendu

  const v22 = version === 2;
  const tailleEntete = v22 ? 6 : 10;
  while (i + tailleEntete <= fin) {
    const id = texte(b, i, v22 ? 3 : 4);
    if (!/^[A-Z0-9]+$/.test(id)) break;
    const n = v22 ? (b[i + 3] << 16) | (b[i + 4] << 8) | b[i + 5] : version === 4 ? syncsafe(b, i + 4) : u32(b, i + 4);
    const debut = i + tailleEntete;
    if (n <= 0 || debut + n > fin) break;
    if (id[0] === 'T') champs[id] = decoderTexte(b.subarray(debut + 1, debut + n), b[debut]);
    i = debut + n;
  }
  return {
    titre: (champs.TIT2 ?? champs.TT2) || undefined,
    artiste: (champs.TPE1 ?? champs.TP1) || undefined,
    annee: anneeDe(champs.TDRC ?? champs.TYER ?? champs.TDOR ?? champs.TORY ?? champs.TYE),
  };
}

const CONTENEURS = new Set(['moov', 'udta', 'ilst', 'trak', 'mdia']);

export function lireMp4(b: Uint8Array): Metadonnees {
  const res: Record<string, string> = {};
  const parcourir = (debut: number, fin: number) => {
    let i = debut;
    while (i + 8 <= fin) {
      let taille = u32(b, i);
      const type = new TextDecoder('latin1').decode(b.subarray(i + 4, i + 8));
      let entete = 8;
      if (taille === 1) {
        taille = Number(new DataView(b.buffer, b.byteOffset + i + 8, 8).getBigUint64(0));
        entete = 16;
      } else if (taille === 0) taille = fin - i;
      if (taille < entete || i + taille > fin) break;
      if (CONTENEURS.has(type)) parcourir(i + entete, i + taille);
      else if (type === 'meta') parcourir(i + entete + 4, i + taille);
      else if (type === '©nam' || type === '©ART' || type === '©day') {
        const d = i + entete;
        if (texte(b, d + 4, 4) === 'data') res[type] = new TextDecoder('utf-8').decode(b.subarray(d + 16, d + u32(b, d))).trim();
      }
      i += taille;
    }
  };
  parcourir(0, b.length);
  return { titre: res['©nam'] || undefined, artiste: res['©ART'] || undefined, annee: anneeDe(res['©day']) };
}

export function lireMetadonnees(b: Uint8Array): Metadonnees {
  if (texte(b, 0, 3) === 'ID3') return lireId3(b);
  if (texte(b, 4, 4) === 'ftyp') return lireMp4(b);
  return {};
}

/** Titre et artiste devinés depuis un nom de fichier « Artiste - Titre.mp3 ». */
export function depuisNomFichier(nom: string): Metadonnees {
  const base = nom.replace(/\.[^.]+$/, '').replace(/^\d+[\s._-]+/, '').replace(/_/g, ' ');
  const [a, ...t] = base.split(/\s+-\s+/);
  return t.length ? { artiste: a.trim(), titre: t.join(' - ').trim() } : { titre: base.trim() };
}
