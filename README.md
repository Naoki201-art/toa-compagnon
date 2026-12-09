# Compagnon de la Tour — fan-site non officiel (CookieRun: Tower of Adventures)

## Lancer
Prérequis : Node.js ≥ 22.5 (SQLite intégré). Aucune dépendance npm.

    npm start            # http://localhost:3000
    npm test             # 16 tests (API, droits, moteur d'équipes)

Variables : `PORT` (3000), `DB_FILE` (db/toa.sqlite, créé au premier lancement), `SECURE_COOKIES=1` derrière HTTPS.
Aucun service externe à configurer. Pour une mise en ligne : un hôte Node avec disque persistant + HTTPS.

## Architecture
- `server.js` : HTTP + API JSON, sessions par cookie HttpOnly, mots de passe scrypt, contrôle de propriété côté serveur.
- `data/*.json` : données sourcées (cookies, artefacts, modes, saisons, équipes, synergies, news, sources) — ajouter une entrée suffit, les pages se génèrent.
- `public/` : SPA sans build ; `public/js/builder.js` = moteur du Team Builder.

## Données et visuels
Voir `docs/ASSETS_TODO.md` (visuels) et la page `/credits` (sources). Chaque champ manquant est affiché « à compléter ».
Liaison Devsisters : aucune API publique trouvée → non implémentée ; saisie manuelle + export/import JSON du roster.

## Cookies à venir (page réservée à l'administrateur)

- Données privées dans `data/upcoming/` (jamais servies en statique ni par `/api/data`) ; portraits dans `data/upcoming/portraits/<id>.png`. Détails optionnels : `data/upcoming/<id>.json` (même format que `data/details/_modele.json`).
- Accès : `/admin/a-venir`, seulement pour un compte administrateur. Personne n'est administrateur par défaut. Après avoir créé votre compte sur le site, lancez sur le serveur : `node scripts/make-admin.js votre@email` (avec `DB_FILE=…` si la base n'est pas celle par défaut).
- Pour ajouter un autre Cookie à venir : l'ajouter dans `data/upcoming/cookies.json` et déposer son portrait.

## Fiche Cookie (refonte)

Rendu : `public/js/cookiepage.js` + `public/css/cookiepage.css` (identique pour tous les Cookies). Personnalisation par Cookie dans `data/details/<id>.json` : `theme` (`fx`, `art`, `vars`), `skills[]` (`summary`, `when`, `recommendedLevel`, `why`, `main`, `levelColumns`, `icon`…). Voir `data/details/_modele.json`. Tout champ absent s'affiche « À vérifier ».

## Languages (EN default, FR, KO)
- The site opens in English; the EN / FR / 한국어 switcher (header) is persisted in `localStorage` (`?lang=fr|ko|en` also works).
- `public/js/i18n.js` translates the displayed text from catalogs `public/i18n/en.json` and `ko.json` (French is the source language). Untranslated strings stay as-is (no on-the-fly guessing).
- Cookie names: EN = `nameEn`, FR = `nameFr`, KO = `nameKo` if provided, otherwise `nameEn`. **Korean text and official Korean names/terms are provisional**: add `nameKo` to `data/cookies.json` and fix wording in `ko.json` once the in-game Korean terms are available.
