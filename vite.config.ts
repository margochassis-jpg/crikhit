import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/**
 * BASE_PATH : chemin de publication.
 * - Par défaut './' (chemins relatifs) : fonctionne à la racine d'un domaine comme dans un sous-dossier FTP.
 * - GitHub Pages : le workflow passe '/<nom-du-dépôt>/'.
 */
const base = process.env.BASE_PATH ?? './';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png', 'icons/favicon-32.png'],
      manifest: {
        name: "Crik'Hit",
        short_name: "Crik'Hit",
        description: "Le jeu musical d'ambiance : écoute, devine l'époque, construis ta frise.",
        lang: 'fr',
        start_url: '.',
        scope: '.',
        display: 'fullscreen',
        display_override: ['fullscreen', 'standalone'],
        orientation: 'any',
        background_color: '#100b22',
        theme_color: '#100b22',
        categories: ['games', 'music', 'entertainment'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // L'application elle-même fonctionne hors ligne.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Extraits déjà écoutés : rejouables sans réseau.
            urlPattern: /^https:\/\/audio-ssl\.itunes\.apple\.com\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'extraits',
              expiration: { maxEntries: 250, maxAgeSeconds: 30 * 24 * 3600 },
              cacheableResponse: { statuses: [0, 200] },
              rangeRequests: true,
            },
          },
          {
            // Pochettes.
            urlPattern: /^https:\/\/(is\d-ssl\.mzstatic\.com|cdn-images\.dzcdn\.net)\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'pochettes',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 24 * 3600 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  test: { environment: 'node' },
});
