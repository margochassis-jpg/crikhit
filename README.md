# Crik'Hit

Jeu musical d'ambiance pour une soirée en famille, sur un seul iPad posé au milieu de la table
(ou passé de main en main). Une chanson est jouée sans que son titre soit affiché ; l'équipe
active doit la placer au bon endroit de sa frise chronologique. Les premiers à 10 cartes gagnent.

- Application 100 % statique (Vite + React + TypeScript), sans serveur, sans compte, sans clé d'API,
  sans collecte de données.
- Extraits de 30 secondes fournis par l'API iTunes, et par l'API Deezer pour les titres absents d'iTunes
  (toutes deux gratuites, sans clé). Vos propres fichiers audio peuvent les remplacer (écran « Ma musique »), y compris hors ligne.
- PWA installable sur l'écran d'accueil de l'iPad, plein écran, partie sauvegardée à chaque action.

---

## 1. Installation (ordinateur)

Prérequis : [Node.js](https://nodejs.org) 20 ou plus récent.

```bash
npm install        # installe les dépendances
npm run dev        # lance le jeu en local : http://localhost:5173
npm test           # tests unitaires (logique de jeu, catalogue, audio)
npm run build      # produit le dossier dist/ à publier
npm run preview    # sert dist/ en local pour vérifier la version publiée
```

### Tester sur l'iPad sans rien publier

`npm run dev` est lancé avec `--host` : il affiche une adresse « Network » du type
`http://192.168.1.20:5173`. Ouvrez-la dans Safari sur l'iPad (même Wi-Fi que l'ordinateur).
Le jeu fonctionne, mais l'installation sur l'écran d'accueil, le mode hors ligne et l'anti-veille
exigent une adresse **https** : pour ça, publiez le jeu (section 4 ou 5).

---

## 2. Comment jouer

1. **Choisir un catalogue** sur l’accueil : **Partie normale** (tout le catalogue), **Variété française**
   (chansons francophones), **Radio Contact** (la playlist de Tonton) ou **France Summer Party**.
   Une même chanson peut appartenir à plusieurs catalogues. Puis, dans la mise en place : 2 à 10 joueurs
   ou équipes (nom, couleur, niveau), mode compétitif ou coopératif, jetons, nombre de cartes pour gagner,
   filtres (décennies, chansons de Noël).
2. **iPad posé au milieu de la table** (option cochée par défaut) : chaque équipe choisit son côté
   (bas ou haut). L'écran se tourne vers l'équipe qui joue, l'écran de contestation se tourne vers
   l'équipe adverse, et la révélation s'affiche en miroir pour que tout le monde la lise en même temps.
3. Un tour : **Écouter** → placer la carte (toucher un emplacement ou glisser la carte « ? ») →
   **Valider** → contestations éventuelles → révélation → « Artiste et titre trouvés ? » si nécessaire.
4. Menu ☰ : règles, annuler la dernière action, thème de Noël, quitter la partie.

Les règles complètes (jetons, niveaux Original / Pro / Expert, coopératif) sont dans le jeu, menu « Règles ».

---

## 3. Le catalogue de chansons

Fichier : `src/data/songs.json` (587 chansons de 1950 à 2025, environ 45 % francophones, 18 de Noël).

```json
{ "id": "renaud-mistral-gagnant", "titre": "Mistral gagnant", "artiste": "Renaud",
  "annee": 1985, "trackId": 1440891234, "tags": ["fr"] }
```

- `annee` : année de sortie **originale** du single. C'est le point critique du jeu :
  n'utilisez jamais la date affichée par iTunes, Spotify ou une compilation (souvent une réédition).
- `tags` : `fr` (francophone), `be` (belge), `qc` (québécois), `int` (international), `noel`,
  et une étiquette par catalogue : `ambiance` (Radio Contact), `ete` (France Summer Party).

### Ajouter un catalogue (rock, années 80…)

1. Étiquetez les chansons concernées (par exemple `rock`) : dans un fichier d’ajout, une chanson déjà
   présente reçoit simplement l’étiquette en plus.
2. Ajoutez une entrée dans `src/app/typesPartie.ts` avec `style: 'rock'`. Le bouton apparaît sur l’accueil.
- `trackId` : identifiant iTunes de la version originale, trouvé par le script ci-dessous.

### Ajouter des chansons

1. Créez un fichier texte, une chanson par ligne : `année|titre|artiste|tags`

   ```text
   1985|Mistral gagnant|Renaud|fr
   1984|Last Christmas|Wham!|int,noel
   ```

2. Ajoutez-les au catalogue (les doublons sont ignorés) :

   ```bash
   npm run add-songs -- mes-chansons.txt
   ```

3. Trouvez leurs extraits :

   ```bash
   npm run resolve-tracks
   ```

### Le script de résolution (`scripts/resolve-tracks.ts`)

Pour chaque chanson, il interroge l'API iTunes (Belgique), écarte reprises, karaoké, live, remix,
démos, versions traduites, versions longues et réenregistrements, vérifie qu'un extrait existe,
puis écrit le `trackId`. Il n'accepte entre parenthèses que des mentions sûres (« Remastered »,
« Single Version », « Radio Edit », « Mono », « feat. … »…).

```bash
npm run resolve-tracks                 # chansons sans trackId
npm run resolve-tracks -- --revoir     # refait les choix que les règles actuelles refusent
npm run resolve-tracks -- --verify     # vérifie que les extraits existent toujours
npm run resolve-tracks -- --all        # tout le catalogue (≈ 50 min : l'API limite le débit)
npm run resolve-tracks -- --id <id>    # une seule chanson
```

### Seconde source : Deezer (`scripts/resolve-deezer.ts`)

Pour les chansons qu'iTunes n'a pas trouvées, cherche la version originale sur Deezer (mêmes règles)
et enregistre son identifiant dans `deezerId`. Le jeu redemande l'extrait à Deezer au moment de jouer
(les liens Deezer expirent au bout de quelques minutes).

```bash
npm run resolve-deezer
```

À la fin, il liste les chansons non résolues : corrigez le titre ou l'artiste (orthographe iTunes),
ou retirez-les du catalogue. Le fichier `scripts/resolve-report.json` indique, pour chaque chanson,
la version retenue (artiste, titre, album) : à relire après un ajout.

Après toute modification du catalogue : `npm test` (contrôles d'intégrité) puis republier.

---

## 4. Déploiement sur GitHub Pages (recommandé, gratuit, https)

Le workflow `.github/workflows/deploy.yml` construit et publie le jeu à chaque push sur `main`.

1. Créez un dépôt sur GitHub (par exemple `crikhit`) et poussez le projet :

   ```bash
   git remote add origin https://github.com/<vous>/crikhit.git
   git push -u origin main
   ```

2. Sur GitHub : **Settings → Pages → Build and deployment → Source : « GitHub Actions »**.
3. Onglet **Actions** : attendez la fin du workflow « Déployer sur GitHub Pages ».
4. Le jeu est en ligne sur `https://<vous>.github.io/crikhit/`.

Le chemin de base Vite est réglé automatiquement sur `/<nom-du-dépôt>/` par le workflow
(variable `BASE_PATH`).

---

## 5. Déploiement sur un hébergement classique (FTP), dans un sous-dossier

1. Construisez : `npm run build`. Par défaut, les chemins sont **relatifs** (`./`) : le même
   `dist/` fonctionne à la racine d'un site comme dans n'importe quel sous-dossier.
2. Avec votre client FTP (FileZilla…), créez un dossier, par exemple `/www/crikhit/`.
3. Envoyez **le contenu** de `dist/` (pas le dossier lui-même) dans ce dossier, **y compris le fichier
   caché `.htaccess`** (dans FileZilla : menu Serveur → « Forcer l'affichage des fichiers cachés »).
4. Ouvrez `https://votre-site.be/crikhit/`.

Points d'attention :

- **https obligatoire** pour installer la PWA sur l'iPad et pour le mode hors ligne. Le `.htaccess`
  fourni redirige automatiquement vers https (hébergement Apache).
- Le `.htaccess` déclare aussi le type du manifest et empêche la mise en cache de `sw.js`
  (sinon les mises à jour du jeu n'arriveraient pas). Sur un serveur Nginx, reproduisez ces deux réglages.
- Pour mettre à jour : reconstruisez et renvoyez tout le contenu de `dist/` (en écrasant).
- Si vous préférez des chemins absolus : `BASE_PATH=/crikhit/ npm run build`.

---

## 6. Installer le jeu sur l'écran d'accueil de l'iPad

1. Ouvrez l'adresse du jeu (https) dans **Safari** (pas Chrome : seul Safari sait installer une PWA sur iPad).
2. Touchez le bouton **Partager** (carré avec une flèche vers le haut, en haut à droite).
3. Faites défiler et choisissez **« Sur l'écran d'accueil »**, puis **Ajouter**.
4. Lancez Crik'Hit depuis son icône : il s'ouvre en plein écran, sans barre Safari.

Conseils pour la soirée :

- Ouvrez le jeu une première fois avec du réseau : l'application est alors disponible hors ligne.
- Coupez le mode silencieux et montez le volume (ou branchez une enceinte Bluetooth).
- Désactivez le verrouillage de l'orientation si vous voulez passer de paysage à portrait.
- L'écran ne se met pas en veille pendant une partie (si l'iPad le permet). Si la page se recharge,
  la partie reprend exactement où elle en était.

---

## 7. « Ma musique » (fichiers personnels, optionnel)

- Écran **Ma musique** → **Importer des fichiers** → choisissez des m4a / mp3 dans l'app Fichiers.
- Titre, artiste et année sont pré-remplis depuis les métadonnées ou le nom du fichier
  (« Artiste - Titre.mp3 »). Si la chanson est reconnue dans le catalogue, son année vérifiée est
  reprise et le fichier remplace l'extrait en ligne. Sinon, c'est une chanson personnelle :
  **vérifiez l'année de sortie originale**.
- Réglages par fichier : point de départ de la lecture et durée d'écoute (30 s, 60 s, complet).
- Les fichiers restent **sur l'iPad uniquement** (IndexedDB), jamais envoyés à un serveur.
- **Hors ligne**, la partie ne tire que des chansons qui ont un fichier importé ; l'écran de mise
  en place indique combien sont disponibles.

---

## 8. Structure du code

```text
src/game/      logique de jeu pure (placement, jetons, contestations, niveaux, coopératif, tirage)
src/audio/     extraits iTunes, lecteur, préchargement, fichiers importés (IndexedDB), métadonnées
src/data/      catalogue songs.json et contrôles
src/app/       état de l'application, sauvegardes localStorage, création de partie
src/ui/        écrans et composants
scripts/       resolve-tracks (extraits iTunes), add-songs (ajout de chansons), icones (PWA)
```

Les tests unitaires (Vitest) couvrent la logique de jeu : placements en début, milieu et fin de frise,
années identiques, contestations multiples, plafond de 5 jetons, règles Pro et Expert, victoire et
défaite en coopératif, ainsi que le tirage, le catalogue, le lecteur et le choix des versions iTunes.

---

## Mentions

Extraits musicaux et pochettes fournis par l'API iTunes Search d'Apple et l'API publique de Deezer,
à des fins de prévisualisation.
Crik'Hit est un projet personnel, sans lien avec un jeu commercial existant.
