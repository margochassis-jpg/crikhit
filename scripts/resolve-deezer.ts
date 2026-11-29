/**
 * Seconde source d'extraits : Deezer (API publique, gratuite, sans clé).
 * Pour chaque chanson SANS trackId iTunes, cherche la version originale sur Deezer
 * avec les mêmes règles que resolve-tracks (pas de reprise, live, remix, karaoké…)
 * et enregistre son identifiant dans `deezerId`.
 *
 *   npm run resolve-deezer              → chansons sans trackId ni deezerId
 *   npm run resolve-deezer -- --revoir  → refait aussi celles qui ont déjà un deezerId
 *
 * Les URL d'extrait Deezer expirent : le jeu les redemande au moment de jouer.
 * L'année n'est JAMAIS lue depuis Deezer.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { artistePrincipal, coeurDuTitre, score } from './resolve-tracks';

interface Chanson {
  id: string;
  titre: string;
  artiste: string;
  annee: number;
  trackId: number | null;
  deezerId?: number | null;
  tags: string[];
}

interface PisteDeezer {
  id: number;
  title: string;
  preview?: string;
  readable?: boolean;
  artist: { name: string };
  album: { title: string };
}

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FICHIER = resolve(RACINE, 'src/data/songs.json');
const RAPPORT = resolve(RACINE, 'scripts/resolve-deezer-report.json');
const revoir = process.argv.includes('--revoir');
const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function chercher(q: string): Promise<PisteDeezer[]> {
  const url = `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=50`;
  for (let essai = 0; essai < 5; essai++) {
    const rep = await fetch(url);
    if (rep.ok) {
      const d = (await rep.json()) as { data?: PisteDeezer[]; error?: { code: number } };
      if (d.error?.code === 4) {
        await attendre(5000 * (essai + 1)); // quota dépassé
        continue;
      }
      return d.data ?? [];
    }
    await attendre(5000 * (essai + 1));
  }
  return [];
}

/** Meilleure version originale parmi les résultats Deezer (règles de resolve-tracks). */
export function choisir(c: Chanson, pistes: PisteDeezer[]): PisteDeezer | null {
  const notes = pistes
    .filter((p) => p.readable !== false && p.preview)
    .map((p) => ({
      p,
      s: score(c, {
        trackId: p.id,
        kind: 'song',
        trackName: p.title,
        artistName: p.artist.name,
        collectionName: p.album.title,
        previewUrl: p.preview,
      }),
    }))
    .filter((x): x is { p: PisteDeezer; s: number } => x.s !== null)
    .sort((a, b) => b.s - a.s);
  return notes[0]?.p ?? null;
}

async function main() {
  const chansons: Chanson[] = JSON.parse(readFileSync(FICHIER, 'utf8'));
  let rapport: Record<string, unknown> = {};
  try {
    rapport = JSON.parse(readFileSync(RAPPORT, 'utf8'));
  } catch {
    /* premier passage */
  }
  const cibles = chansons.filter((c) => c.trackId === null && (revoir || !c.deezerId));
  console.log(`${cibles.length} chanson(s) sans extrait iTunes à chercher sur Deezer.`);
  const echecs: Chanson[] = [];
  let n = 0;
  for (const c of cibles) {
    n++;
    const artiste = artistePrincipal(c.artiste);
    const titre = coeurDuTitre(c.titre);
    let choix = choisir(c, await chercher(`artist:"${artiste}" track:"${titre}"`));
    if (!choix) {
      await attendre(250);
      choix = choisir(c, await chercher(`${artiste} ${titre}`));
    }
    if (choix) {
      c.deezerId = choix.id;
      rapport[c.id] = { attendu: `${c.artiste} – ${c.titre} (${c.annee})`, trouve: `${choix.artist.name} – ${choix.title}`, album: choix.album.title };
      console.log(`✓ [${n}/${cibles.length}] ${c.artiste} – ${c.titre} → ${choix.artist.name} – ${choix.title} [${choix.album.title}]`);
    } else {
      c.deezerId = null;
      echecs.push(c);
      console.log(`✗ [${n}/${cibles.length}] ${c.artiste} – ${c.titre}`);
    }
    if (n % 20 === 0) writeFileSync(FICHIER, JSON.stringify(chansons, null, 2) + '\n');
    await attendre(250);
  }
  writeFileSync(FICHIER, JSON.stringify(chansons, null, 2) + '\n');
  writeFileSync(RAPPORT, JSON.stringify(rapport, null, 2) + '\n');
  console.log(`\n${cibles.length - echecs.length} trouvée(s) sur Deezer, ${echecs.length} introuvable(s).`);
  for (const c of echecs) console.log(`  - ${c.artiste} – ${c.titre} (${c.annee})`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) void main();
