/**
 * Résout le trackId iTunes de chaque chanson du catalogue.
 *
 *   npm run resolve-tracks              → chansons sans trackId uniquement
 *   npm run resolve-tracks -- --all     → tout le catalogue
 *   npm run resolve-tracks -- --verify  → vérifie que les trackId existants ont encore un extrait
 *   npm run resolve-tracks -- --id <id> → une seule chanson
 *   npm run resolve-tracks -- --revoir  → refait les choix que les règles actuelles refusent
 *
 * Choisit la version originale de l'artiste (pas de reprise, karaoké, live, remix…)
 * avec un previewUrl. L'année n'est JAMAIS lue depuis iTunes.
 * Écrit src/data/songs.json et un rapport scripts/resolve-report.json à relire.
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

interface ResultatItunes {
  trackId: number;
  trackName: string;
  artistName: string;
  collectionName?: string;
  collectionArtistName?: string;
  previewUrl?: string;
  releaseDate?: string;
  kind?: string;
}

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FICHIER = resolve(RACINE, 'src/data/songs.json');
const RAPPORT = resolve(RACINE, 'scripts/resolve-report.json');
const PAYS = 'BE';
const PAUSE_MS = 3200; // l'API tolère ~20 requêtes/minute

const args = process.argv.slice(2);
const tout = args.includes('--all');
const verifier = args.includes('--verify');
const seulId = args.includes('--id') ? args[args.indexOf('--id') + 1] : null;
const revoir = args.includes('--revoir');

const attendre = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Minuscules, sans accents ni ponctuation. */
export function normaliser(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\bet\b/g, ' and ')
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Titre sans parenthèses, crochets ni suffixe « - Remastered 2011 ». */
export function coeurDuTitre(s: string): string {
  return normaliser(s.replace(/\s*[([].*?[)\]]/g, '').replace(/\s+-\s+.*$/, ''));
}

/** Premier artiste (avant « & », « , », « feat. »). */
export function artistePrincipal(s: string): string {
  return normaliser(s.split(/\s*(?:&|,|\bfeat\.?|\bft\.?|\bwith\b|\bet\b)\s*/i)[0]);
}

const compact = (s: string) => s.replace(/ /g, '');

/**
 * Accord entre l'artiste attendu et celui d'iTunes : 0 si net, -3 si seulement par le nom de famille
 * (« Jean-Jacques Goldman » ↔ « J.J. Goldman »), null si aucun.
 */
export function accordArtiste(attendu: string, trouve: string, trouvePrincipal: string): number | null {
  // Comparaison mot à mot (« MØ » réduit à « m » ne doit pas correspondre à « eminem »).
  const contient = (grand: string, petit: string) => petit.length >= 2 && ` ${grand} `.includes(` ${petit} `);
  if (contient(trouve, attendu) || contient(attendu, trouvePrincipal)) return 0;
  const ca = compact(attendu);
  const ct = compact(trouvePrincipal);
  if (ca.length >= 4 && ct.length >= 4 && (compact(trouve).includes(ca) || ca === ct)) return 0;
  const mots = attendu.split(' ');
  const nom = mots[mots.length - 1];
  if (mots.length >= 2 && nom.length >= 4 && !['les', 'the', 'la', 'le'].includes(mots[0]) && trouve.split(' ').includes(nom)) return -3;
  return null;
}

const INTERDITS =
  /version \d{4}|\(\d{4}\)|nouvelle version|new version|re-?enregistr|\bpart\.? ?[2-9]|\bpt\.? ?[2-9]|karaoke|karaoké|tribute|hommage|made famous|in the style|originally performed|cover|reprise|\blive\b|en direct|en public|concert|remix|\bmix\b|instrumental|acoustic|acoustique|re-?recorded|orchestral|piano version|lullaby|berceuse|8-bit|workout|cardio|sped up|slowed/i;

/**
 * Mentions acceptées entre parenthèses / crochets / après un tiret : elles ne changent pas l'enregistrement.
 * Toute autre mention (« Version anglaise », « Demo », « Long Version », « 2023 Version »…) est refusée,
 * sauf si elle fait partie du titre du catalogue (« (I Can't Get No) Satisfaction »).
 */
const MENTIONS_OK = [
  /^(digital )?remaster(ed)?( version)?$/,
  /^remasteris(e|ee|es)( en)?( version)?$/,
  /^pilule bleue$/,
  /^eurovision( song contest)?( italy| version| \w+)*$/,
  /^version remasterisee$/,
  /^(original )?(single|radio|7)( version| edit| mix)?$/,
  /^(short |single |radio )?edit(ed)?( version)?$/,
  /^(original )?mono( version)?$/,
  /^stereo( version| mix)?$/,
  /^version (single|courte|originale|mono|mono originale|stereo|radio)$/,
  /^(feat|ft|featuring|with|avec|en duo avec|duet with)\b.*/,
  /^(from|extrait d[eu]s?|extrait de la|tire d[eu]s?|bof)\b.*/,
  /^original( version)?$/,
  /^album version$/,
  /^explicit$/,
  /^clean$/,
];

/** Mentions de la piste iTunes qui signalent un autre enregistrement que l'original. */
export function mentionsDouteuses(trackName: string, titreCatalogue: string): string[] {
  const morceaux = [...trackName.matchAll(/[([]([^)\]]*)[)\]]/g)].map((m) => m[1]);
  morceaux.push(...trackName.replace(/[([][^)\]]*[)\]]/g, '').split(/\s+-\s+/).slice(1));
  const titre = normaliser(titreCatalogue);
  return morceaux.filter((m) => {
    const n = normaliser(m)
      .replace(/\b(19|20)\d{2}\b/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/^original single version( remaster(ed)?)?$/, 'single version')
      .replace(/ remaster(ed)?$/, '');
    if (!n) return false;
    if (titre.includes(normaliser(m))) return false;
    return !MENTIONS_OK.some((r) => r.test(n));
  });
}

const COMPILATION = /best of|greatest|hits|collection|essential|gold|anthology|compil|now that|annees|années|tubes|\b100\b|platinum|legend/i;

export function score(c: Chanson, r: ResultatItunes): number | null {
  if (!r.previewUrl || r.kind !== 'song') return null;
  const titreAttendu = coeurDuTitre(c.titre);
  const titreTrouve = coeurDuTitre(r.trackName);
  if (!titreTrouve || !titreAttendu) return null;
  const titreOk =
    titreTrouve === titreAttendu || titreTrouve.startsWith(titreAttendu) || titreAttendu.startsWith(titreTrouve);
  if (!titreOk) return null;

  const artisteAttendu = artistePrincipal(c.artiste);
  const artisteTrouve = normaliser(r.artistName);
  const accord = accordArtiste(artisteAttendu, artisteTrouve, artistePrincipal(r.artistName));
  if (accord === null) return null;

  // Duos : chaque artiste crédité doit apparaître (artiste ou titre iTunes), au moins par son nom de famille.
  const autres = c.artiste.split(/\s*(?:&|,)\s*/).slice(1).map(normaliser).filter(Boolean);
  const credits = normaliser(`${r.artistName} ${r.trackName}`);
  for (const a of autres) {
    const nom = a.split(' ').pop()!;
    if (!credits.includes(a) && !credits.split(' ').includes(nom)) return null;
  }

  // L'artiste attendu doit être le premier crédité (pas une troupe qui « reprend » Brel…),
  // sauf pour un collectif dont tous les membres attendus sont crédités.
  const plusieurs = c.artiste.split(/\s*(?:&|,)\s*/).length > 1;
  if (!plusieurs && accordArtiste(artisteAttendu, artistePrincipal(r.artistName), artistePrincipal(r.artistName)) === null) return null;

  // Ce qui dépasse du titre attendu (parenthèses, suffixes) ne doit pas signaler une autre version.
  const surplus = r.trackName.replace(/^[^([-]*/, '');
  // Une mention interdite (remix…) est acceptée si le titre du catalogue la nomme : certains tubes sont un remix
  // (« Cheerleader (Felix Jaehn Remix) »). La mention exacte doit alors figurer dans le titre trouvé.
  const remixVoulu = INTERDITS.test(c.titre);
  if (remixVoulu && !normaliser(r.trackName).includes(normaliser(c.titre.replace(/^[^([]*/, '').replace(/[()[\]]/g, '')))) return null;
  if (!remixVoulu && (INTERDITS.test(surplus) || INTERDITS.test(r.collectionName ?? ''))) return null;
  if (mentionsDouteuses(r.trackName, c.titre).length) return null;

  let s = accord;
  if (titreTrouve === titreAttendu) s += 5;
  if (artisteTrouve === normaliser(c.artiste) || artisteTrouve === artisteAttendu) s += 5;
  if (/various|artistes divers|multi-interpretes/i.test(r.collectionArtistName ?? '')) s -= 6;
  if (COMPILATION.test(r.collectionName ?? '')) s -= 2;
  if (/remaster/i.test(r.trackName)) s -= 1;
  if (/extended|maxi|12"|club/i.test(surplus)) s -= 2;
  // Préférer l'album d'origine à une bande originale de film qui reprend le morceau.
  if (/soundtrack|bande originale|\bost\b|music from|motion picture/i.test(r.collectionName ?? '')) s -= 3;
  return s;
}

async function requete(url: string): Promise<{ results: ResultatItunes[] }> {
  for (let essai = 0; essai < 5; essai++) {
    const rep = await fetch(url);
    if (rep.ok) return (await rep.json()) as { results: ResultatItunes[] };
    if (rep.status === 403 || rep.status === 429 || rep.status >= 500) {
      const pause = 15000 * (essai + 1);
      console.warn(`  HTTP ${rep.status}, nouvelle tentative dans ${pause / 1000} s`);
      await attendre(pause);
      continue;
    }
    throw new Error(`HTTP ${rep.status}`);
  }
  throw new Error('Trop de tentatives');
}

async function rechercher(c: Chanson): Promise<{ choix: ResultatItunes | null; candidats: number }> {
  const terme = `${artistePrincipal(c.artiste)} ${coeurDuTitre(c.titre)}`;
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(terme)}&country=${PAYS}&media=music&entity=song&limit=50`;
  const { results } = await requete(url);
  const notes = results
    .map((r) => ({ r, s: score(c, r) }))
    .filter((x): x is { r: ResultatItunes; s: number } => x.s !== null)
    .sort((a, b) => b.s - a.s || (a.r.releaseDate ?? '').localeCompare(b.r.releaseDate ?? ''));
  return { choix: notes[0]?.r ?? null, candidats: notes.length };
}

async function previewExiste(trackId: number): Promise<boolean> {
  const { results } = await requete(`https://itunes.apple.com/lookup?id=${trackId}&country=${PAYS}`);
  return Boolean(results[0]?.previewUrl);
}

async function main() {
  const chansons: Chanson[] = JSON.parse(readFileSync(FICHIER, 'utf8'));
  let rapport: Record<string, unknown> = {};
  try {
    rapport = JSON.parse(readFileSync(RAPPORT, 'utf8'));
  } catch {
    /* premier passage */
  }

  /** Le choix enregistré dans le rapport passe-t-il encore les règles actuelles ? */
  const choixValide = (c: Chanson) => {
    const r = rapport[c.id] as { trouve?: string; album?: string } | undefined;
    if (!r?.trouve) return false;
    const [artistName, ...t] = r.trouve.split(' – ');
    return score(c, { trackId: 0, kind: 'song', previewUrl: '-', artistName, trackName: t.join(' – '), collectionName: r.album }) !== null;
  };
  const cibles = chansons.filter((c) =>
    seulId
      ? c.id === seulId
      : verifier
        ? c.trackId !== null
        : revoir
          ? c.trackId === null || !choixValide(c)
          : tout || c.trackId === null,
  );
  console.log(`${cibles.length} chanson(s) à traiter (${verifier ? 'vérification' : 'résolution'}).`);

  const echecs: Chanson[] = [];
  let n = 0;
  for (const c of cibles) {
    n++;
    try {
      if (verifier) {
        if (!(await previewExiste(c.trackId!))) {
          console.log(`✗ [${n}/${cibles.length}] ${c.artiste} – ${c.titre} : extrait disparu`);
          c.trackId = null;
          echecs.push(c);
        }
      } else {
        const { choix, candidats } = await rechercher(c);
        if (choix) {
          c.trackId = choix.trackId;
          rapport[c.id] = {
            attendu: `${c.artiste} – ${c.titre} (${c.annee})`,
            trouve: `${choix.artistName} – ${choix.trackName}`,
            album: choix.collectionName,
            candidats,
          };
          console.log(`✓ [${n}/${cibles.length}] ${c.artiste} – ${c.titre} → ${choix.artistName} – ${choix.trackName} [${choix.collectionName}]`);
        } else {
          c.trackId = null;
          delete rapport[c.id];
          echecs.push(c);
          console.log(`✗ [${n}/${cibles.length}] ${c.artiste} – ${c.titre} : aucune version originale avec extrait`);
        }
      }
    } catch (e) {
      echecs.push(c);
      console.log(`! [${n}/${cibles.length}] ${c.artiste} – ${c.titre} : ${(e as Error).message}`);
    }
    if (n % 10 === 0 || n === cibles.length) {
      writeFileSync(FICHIER, JSON.stringify(chansons, null, 2) + '\n');
      writeFileSync(RAPPORT, JSON.stringify(rapport, null, 2) + '\n');
    }
    if (n < cibles.length) await attendre(PAUSE_MS);
  }

  const resolues = chansons.filter((c) => c.trackId !== null).length;
  console.log(`\nRésolues : ${resolues}/${chansons.length}`);
  if (echecs.length) {
    console.log(`\nNon résolues (${echecs.length}) — à remplacer ou retirer :`);
    for (const c of echecs) console.log(`  - ${c.id} : ${c.artiste} – ${c.titre} (${c.annee})`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
