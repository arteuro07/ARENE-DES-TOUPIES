# Passerelle TikTok LIVE → Arène des Toupies

Cette passerelle Node.js tourne sur Android avec Termux. Elle écoute le LIVE public de `@antiviral33` et transmet les commentaires, likes, partages et cadeaux au Worker Cloudflare.

## Installation dans Termux

Depuis le dossier du dépôt :

```sh
cd ~/ARENE-DES-TOUPIES/bridge
cp .env.example .env
nano .env
npm install
npm start
```

Dans `.env`, conserve `TIKTOK_USERNAME=antiviral33` et remplace uniquement la valeur de `TIKTOK_WEBHOOK_SECRET` par le secret configuré sur le Worker. Ne publie jamais ce fichier et ne partage pas ce secret.

## Secret du Worker

Le Worker doit posséder un secret nommé `TIKTOK_WEBHOOK_SECRET`. Génère une valeur aléatoire dans Termux avec :

```sh
openssl rand -hex 32
```

Configure exactement cette même valeur comme secret du Worker Cloudflare (Workers & Pages → arene-des-toupies-api → Settings → Variables and Secrets → Add → Secret). Colle-la aussi dans le fichier local `.env`. Ne la colle pas dans une conversation ou dans GitHub en clair.

## Démarrer pendant le LIVE

Le LIVE de `@antiviral33` doit être actif et public. Puis :

```sh
termux-wake-lock
npm start
```

Laisse Termux ouvert en arrière-plan. Pour arrêter : `Ctrl+C`, puis `termux-wake-unlock`.

Android peut arrêter Termux en arrière-plan selon les réglages batterie du téléphone. Autorise Termux à fonctionner sans restriction de batterie. Le connecteur ne peut pas garantir une écoute continue si Android ferme le processus.

## Événements transmis

- Commentaire : fait entrer le spectateur dans l'arène.
- Like : applique les règles de boost existantes.
- Partage : applique le boost de partage.
- Cadeau : transmet la valeur totale en pièces, en tenant compte des séries ; les séries ne sont traitées qu'une fois terminées.

## Limites

`tiktok-live-connector` est un projet non officiel qui reverse-engineer le service Webcast interne de TikTok. TikTok peut modifier son protocole et interrompre son fonctionnement. Il ne demande pas ton mot de passe TikTok. La disponibilité des événements likes dépend aussi de TikTok.
