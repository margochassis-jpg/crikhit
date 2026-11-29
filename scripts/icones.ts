/** Génère les icônes PNG de la PWA à partir de public/icons/icon.svg : npm run icones */
import sharp from 'sharp';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dossier = resolve(dirname(fileURLToPath(import.meta.url)), '../public/icons');
const svg = resolve(dossier, 'icon.svg');

const sorties: { nom: string; taille: number; marge?: number }[] = [
  { nom: 'icon-192.png', taille: 192 },
  { nom: 'icon-512.png', taille: 512 },
  // « maskable » : le dessin reste dans la zone sûre (80 %) quel que soit le masque appliqué.
  { nom: 'icon-maskable-512.png', taille: 512, marge: 0.12 },
  { nom: 'apple-touch-icon.png', taille: 180 },
  { nom: 'favicon-32.png', taille: 32 },
];

for (const s of sorties) {
  const interieur = Math.round(s.taille * (1 - 2 * (s.marge ?? 0)));
  const image = await sharp(svg).resize(interieur, interieur).png().toBuffer();
  await sharp({ create: { width: s.taille, height: s.taille, channels: 4, background: '#100b22' } })
    .composite([{ input: image, gravity: 'center' }])
    .png()
    .toFile(resolve(dossier, s.nom));
  console.log('✓', s.nom);
}
