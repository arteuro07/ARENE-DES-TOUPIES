# ARÈNE DES TOUPIES

Jeu de combat de toupies interactif pour TikTok LIVE.

## Environnements
- Interface : https://arene-des-toupies.pages.dev
- API / WebSocket : https://arene-des-toupies-api.papaeuro.workers.dev

## Architecture
- `frontend/` : interface Canvas responsive.
- `worker/src/index.js` : API HTTP, WebSocket, règles de jeu et réception des événements.
- Cloudflare Durable Objects : état autoritaire et simulation d'une salle.
- GitHub Actions : déploiement Worker et Pages.

## Version initiale
La V1 contient une arène testable, 10 combattants maximum, file d'attente, collisions, éliminations, synchronisation temps réel et points d'entrée pour les événements TikTok.

## Déploiement continu
Le workflow GitHub Actions attend deux secrets du dépôt :
- `CLOUDFLARE_API_TOKEN` : token avec droits Workers Scripts (Edit) et Cloudflare Pages (Edit).
- `CLOUDFLARE_ACCOUNT_ID` : identifiant du compte Cloudflare.

## Connecteur TikTok
Le Worker accepte `POST /events?room=main` avec l'en-tête `Authorization: Bearer <TIKTOK_WEBHOOK_SECRET>`.
Le secret doit être configuré comme secret du Worker avant d'activer la passerelle. Types d'événements attendus : `comment`, `like`, `share`, `gift`.

Les likes sont comptabilisés par utilisateur. Le connecteur doit fournir l'identifiant du compte TikTok, le pseudo et le nombre de likes reçus dans l'événement. Les formats exacts devront être adaptés au connecteur retenu.

## Règles de boost V1
- 10 likes cumulés par joueur : boost de 5 secondes.
- 1 partage : boost de 10 secondes.
- Cadeau de moins de 10 pièces : boost de 25 secondes.
- Cadeau d'au moins 10 pièces : 20 secondes par tranche complète de 10 pièces.
- Les boosts actifs se cumulent.

## Limites connues
Le mode de test ne lit pas encore TikTok LIVE directement. Il faut un connecteur/passerelle TikTok capable d'envoyer les événements au webhook. La gratuité de ce connecteur doit être vérifiée séparément.
