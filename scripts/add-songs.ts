/**
 * Ajoute des chansons au catalogue à partir d'un fichier texte, une chanson par ligne :
 *
 *   année|titre|artiste|tags
 *   1985|Mistral gagnant|Renaud|fr
 *   1984|Last Christmas|Wham!|int,noel
 *
 * Tags : fr (francophone), be (Belgique), qc (Québec), int (international), noel.
 * L'année doit être celle de la sortie ORIGINALE du single.
 * Les doublons (même artiste et même titre) sont ignorés ; les trackId existants sont conservés.
 * Lancer ensuite `npm run resolve-tracks` pour trouver les extraits.
 *
 *   npm run add-songs -- mes-chansons.txt
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

interface Chanson {
  id: string;
  titre: string;
  artiste: string;
  annee: number;
  trackId: number | null;
  tags: string[];
}

export function slug(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' et ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function lireLigne(ligne: string): Omit<Chanson, 'id' | 'trackId'> {
  const [annee, titre, artiste, tags = 'int'] = ligne.split('|').map((x) => x.trim());
  const a = Number(annee);
  if (!Number.isInteger(a) || a < 1900 || a > 2100) throw new Error(`Année invalide : « ${ligne} »`);
  if (!titre || !artiste) throw new Error(`Titre ou artiste manquant : « ${ligne} »`);
  return { annee: a, titre, artiste, tags: tags.split(',').map((t) => t.trim()).filter(Boolean) };
}

function main() {
  const source = process.argv[2];
  if (!source) {
    console.error('Usage : npm run add-songs -- <fichier.txt>');
    process.exit(1);
  }
  const fichier = resolve(dirname(fileURLToPath(import.meta.url)), '../src/data/songs.json');
  const chansons: Chanson[] = JSON.parse(readFileSync(fichier, 'utf8'));
  const cles = new Set(chansons.map((c) => `${slug(c.artiste)}|${slug(c.titre)}`));
  const ids = new Set(chansons.map((c) => c.id));

  let ajoutees = 0;
  for (const ligne of readFileSync(source, 'utf8').split(/\r?\n/)) {
    if (!ligne.trim() || ligne.trim().startsWith('#')) continue;
    const s = lireLigne(ligne);
    const cle = `${slug(s.artiste)}|${slug(s.titre)}`;
    if (cles.has(cle)) {
      // Déjà au catalogue : on se contente d'ajouter les étiquettes manquantes (ex. « ambiance »).
      const existante = chansons.find((c) => `${slug(c.artiste)}|${slug(c.titre)}` === cle)!;
      const nouveaux = s.tags.filter((t) => t !== 'int' && !existante.tags.includes(t));
      existante.tags.push(...nouveaux);
      console.log(`= déjà présente : ${s.artiste} – ${s.titre}${nouveaux.length ? ` (+ ${nouveaux.join(', ')})` : ''}`);
      continue;
    }
    let id = slug(`${s.artiste.split(/ & |, /)[0]}-${s.titre}`).slice(0, 60);
    for (let i = 2; ids.has(id); i++) id = `${id.replace(/-\d+$/, '')}-${i}`;
    chansons.push({ id, ...s, trackId: null });
    cles.add(cle);
    ids.add(id);
    ajoutees++;
    console.log(`+ ${s.annee} ${s.artiste} – ${s.titre}`);
  }
  chansons.sort((a, b) => a.annee - b.annee || a.artiste.localeCompare(b.artiste));
  writeFileSync(fichier, JSON.stringify(chansons, null, 2) + '\n');
  console.log(`\n${ajoutees} chanson(s) ajoutée(s), ${chansons.length} au total.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
