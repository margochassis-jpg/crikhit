/**
 * Contrôle des années d'un lot de chansons : compare l'année du catalogue à la plus ANCIENNE
 * date de sortie trouvée sur iTunes pour le même titre et le même artiste.
 *
 * iTunes date souvent les rééditions : une date iTunes plus récente que la nôtre est normale
 * pour les vieux titres. En revanche, une date iTunes plus ANCIENNE que la nôtre signale
 * presque toujours une erreur de notre côté ; pour les titres récents, un écart dans
 * l'autre sens est aussi suspect.
 *
 *   npx tsx scripts/verifier-annees.ts scripts/ajouts/variete-francaise-1.txt
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { accordArtiste, artistePrincipal, coeurDuTitre, normaliser } from './resolve-tracks';
import { lireLigne } from './add-songs';

interface Item {
  trackName: string;
  artistName: string;
  releaseDate: string;
  collectionName?: string;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function chercher(terme: string): Promise<Item[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(terme)}&country=FR&media=music&entity=song&limit=50`;
  for (let essai = 0; essai < 4; essai++) {
    const r = await fetch(url);
    if (r.ok) return ((await r.json()) as { results: Item[] }).results;
    await pause(10_000 * (essai + 1));
  }
  return [];
}

async function main() {
  const source = process.argv[2];
  const lignes = readFileSync(source, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.trim().startsWith('#'));
  const rapport: string[] = [];
  let i = 0;
  for (const ligne of lignes) {
    i++;
    const s = lireLigne(ligne);
    const res = await chercher(`${artistePrincipal(s.artiste)} ${coeurDuTitre(s.titre)}`);
    const titre = normaliser(coeurDuTitre(s.titre));
    const annees = res
      .filter((r) => normaliser(coeurDuTitre(r.trackName)) === titre)
      .filter((r) => accordArtiste(s.artiste, r.artistName, artistePrincipal(r.artistName)) !== null)
      .map((r) => Number(r.releaseDate.slice(0, 4)))
      .filter((a) => a > 1900);
    const min = annees.length ? Math.min(...annees) : null;
    let verdict = 'ok';
    if (min === null) verdict = 'introuvable';
    else if (min < s.annee) verdict = `ITUNES PLUS ANCIEN (${min})`;
    else if (s.annee >= 1995 && min > s.annee + 1) verdict = `itunes plus récent (${min})`;
    const l = `${verdict.padEnd(26)} ${s.annee} ${s.artiste} – ${s.titre}`;
    if (verdict !== 'ok') console.log(`[${i}/${lignes.length}] ${l}`);
    rapport.push(l);
    await pause(3200);
  }
  writeFileSync(source.replace(/\.txt$/, '.annees.txt'), rapport.join('\n') + '\n');
}

void main();
