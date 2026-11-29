/**
 * Contrôle des années d'un lot de chansons : compare l'année du catalogue à la plus ANCIENNE
 * date de sortie trouvée sur Deezer pour le même titre et le même artiste.
 *
 * Les plateformes datent souvent les rééditions : une date plus récente que la nôtre est normale
 * pour les vieux titres. En revanche, une date plus ANCIENNE que la nôtre signale presque
 * toujours une erreur de notre côté ; pour les titres récents, un écart dans l'autre sens est
 * aussi suspect. Ne modifie rien : écrit un rapport <lot>.annees.txt à relire.
 *
 *   npx tsx scripts/verifier-annees.ts scripts/ajouts/variete-francaise-1.txt
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { lireLigne } from './add-songs';
import { accordArtiste, artistePrincipal, coeurDuTitre, normaliser } from './resolve-tracks';

interface Piste {
  id: number;
  title: string;
  artist: { name: string };
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function api<T>(url: string): Promise<T | null> {
  for (let essai = 0; essai < 4; essai++) {
    try {
      const r = await fetch(url);
      if (r.ok) {
        const d = (await r.json()) as T & { error?: { code: number } };
        if (!d.error) return d;
      }
    } catch {
      /* réseau : on réessaie */
    }
    await pause(3000 * (essai + 1));
  }
  return null;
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
    const artiste = artistePrincipal(s.artiste);
    const titre = normaliser(coeurDuTitre(s.titre));
    const res = await api<{ data: Piste[] }>(
      `https://api.deezer.com/search?q=${encodeURIComponent(`artist:"${artiste}" track:"${coeurDuTitre(s.titre)}"`)}&limit=50`,
    );
    const pistes = (res?.data ?? [])
      .filter((p) => normaliser(coeurDuTitre(p.title)) === titre)
      .filter((p) => accordArtiste(artiste, normaliser(p.artist.name), artistePrincipal(p.artist.name)) !== null)
      .slice(0, 12);
    const annees: number[] = [];
    for (const p of pistes) {
      const d = await api<{ release_date?: string }>(`https://api.deezer.com/track/${p.id}`);
      const a = Number(d?.release_date?.slice(0, 4));
      if (a > 1900) annees.push(a);
      await pause(120);
    }
    const min = annees.length ? Math.min(...annees) : null;
    let verdict = 'ok';
    if (min === null) verdict = 'introuvable';
    else if (min < s.annee) verdict = `PLUS ANCIEN SUR DEEZER (${min})`;
    else if (s.annee >= 1995 && min > s.annee + 1) verdict = `plus récent sur Deezer (${min})`;
    const l = `${verdict.padEnd(30)} ${s.annee} ${s.artiste} – ${s.titre}`;
    if (verdict !== 'ok') console.log(`[${i}/${lignes.length}] ${l}`);
    rapport.push(l);
    await pause(150);
  }
  writeFileSync(source.replace(/\.txt$/, '.annees.txt'), rapport.join('\n') + '\n');
  console.log('Terminé.');
}

void main();
