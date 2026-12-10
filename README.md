# Compagnon de la Tour

Site compagnon (non officiel) pour CookieRun: Tower of Adventures. Site statique : HTML + JavaScript natif, sans dépendance.
Langues : anglais (par défaut), français, coréen.

## Structure
- `public/` : le site (pages, CSS, JS, images, traductions `i18n/`).
- `data/` : données (`cookies.json`, `artifacts.json`, `details/<cookie>.json`…).
- `scripts/build-data.js` : assemble les données dans `public/data.json` (lancé automatiquement par Vercel).
- `dev-server.js` : serveur local de prévisualisation.
- `docs/A_FOURNIR.md` : données encore à fournir.

## Lancer en local
```
node dev-server.js      # http://localhost:3000
npm test
```

## Mettre en ligne
Render ou Vercel : voir `DEPLOY.md`.
