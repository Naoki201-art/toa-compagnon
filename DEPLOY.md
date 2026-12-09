# Mettre le site en ligne

Le site est un serveur Node (sans dépendance) avec une base SQLite : il faut un hébergeur qui exécute Node ou Docker **et** garde un disque persistant (comptes, guildes, progression).

## Option A — Render (le plus simple)
1. Crée un dépôt GitHub avec ce dossier et pousse-le.
2. Sur render.com : New + > Blueprint > choisis le dépôt (le fichier `render.yaml` configure tout).
3. Render donne une adresse https://….onrender.com (HTTPS automatique). Un domaine perso se branche dans Settings > Custom Domains.

## Option B — Fly.io / Railway / VPS
Utilise le `Dockerfile` : le conteneur écoute sur `PORT` (3000), stocke la base dans `/data` (monter un volume dessus).

## Variables d'environnement (déjà fixées dans le Dockerfile)
- `SECURE_COOKIES=1` : cookies de session réservés au HTTPS.
- `TRUST_PROXY=1` : lit l'IP réelle derrière le proxy (limitation des essais de connexion).
- `DB_FILE=/data/toa.sqlite` : emplacement de la base (sur le disque persistant).

## Avant d'ouvrir au public
- Vérifier la page Crédits / mentions (site non officiel, noms et marques appartiennent à Devsisters / OvenGames).
- Les données « à vérifier / à fournir » restent signalées comme telles sur le site.
- Sauvegarder régulièrement le fichier `/data/toa.sqlite`.
