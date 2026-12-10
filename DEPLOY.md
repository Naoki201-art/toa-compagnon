# Mettre le site en ligne

Le site est statique : aucune base de données, aucun compte.

## Render (hébergement actuel)

**Option A — garder ton service actuel (Web Service Node), rien à changer**
- Build Command : vide (ou `npm install`)
- Start Command : `npm start` (lance `dev-server.js`, qui sert le site et génère `/data.json`)

**Option B — Static Site (recommandé, plus rapide)**
- New → Static Site, ou importer `render.yaml` (Blueprint)
- Build Command : `node scripts/build-data.js`
- Publish Directory : `public`
- Redirects/Rewrites : `/*` → `/index.html` (type Rewrite)

Dans les deux cas, remplace les fichiers du dépôt par ceux du ZIP et supprime les anciens `server.js`, `lib/`, `Dockerfile`.

## Vercel (si besoin)
Preset « Other » ; `vercel.json` fournit le build et les redirections.
