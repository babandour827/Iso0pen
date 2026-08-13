# GalsenDownloader — téléchargeur vidéo sans pub

Développé par Iso0pen. PWA installable. X/Twitter, TikTok, Facebook, Instagram, Snapchat.

## Lancer en local

```bash
npm install
cp .env.example .env
npm run dev
```

## Déployer le backend (Supabase)

Deux fonctions, à déployer ensemble.

```bash
supabase login
supabase link --project-ref <ton-projet>

# Secret utilisé pour signer les liens de téléchargement.
# A générer une fois, garder privé.
supabase secrets set TUNNEL_SECRET="$(openssl rand -base64 32)"

# Requis pour TikTok/Facebook/Instagram (pas pour X/Twitter, qui appelle
# directement l'API de syndication). Clé d'un abonnement RapidAPI gratuit à
# "Social Download All In One" : https://rapidapi.com (chercher ce nom).
supabase secrets set RAPIDAPI_KEY="<ta-clé>"

supabase functions deploy extract --no-verify-jwt
supabase functions deploy tunnel  --no-verify-jwt
```

Puis renseigne `VITE_EXTRACT_FN_URL` dans `.env`.

## Déployer le front

`npm run build` → dossier `dist/` → Vercel / Netlify / Cloudflare Pages.
Servir en HTTPS : le service worker (PWA) ne s'enregistre pas autrement.

## Architecture

```
extract/          reçoit le lien, route vers le bon service, signe le résultat
  services/
    types.ts      interface commune à toutes les plateformes
    twitter.ts    connecteur X (API de syndication publique)
    rapidapi.ts   client partagé pour l'API tierce "Social Download All In One"
    tiktok.ts       connecteur TikTok (via rapidapi.ts)
    facebook.ts     connecteur Facebook (via rapidapi.ts)
    instagram.ts    connecteur Instagram (via rapidapi.ts)
    snapchat.ts     connecteur Snapchat (via rapidapi.ts)
tunnel/           relaie le fichier avec Content-Disposition: attachment
_shared/
  signing.ts      signature HMAC des liens de téléchargement
  rate-limit.ts   limiteur par IP
```

Ajouter une plateforme : écrire `services/<nom>.ts` sur le modèle de
`twitter.ts` (scraper dédié) ou `tiktok.ts` (via `rapidapi.ts`), l'enregistrer
dans `extract/index.ts`, ajouter le(s) domaine(s) de son CDN dans
`ALLOWED_HOST_SUFFIXES` (`tunnel/index.ts`).

TikTok/Facebook/Instagram passent par l'API tierce RapidAPI "Social Download
All In One" plutôt qu'un scraper par plateforme (approche repérée dans
[BlackHole++](https://github.com/itx-jd/Black-Hole-Extractor), code non
repris — seule l'existence de l'endpoint est réutilisée).

Ce découpage par service suit le même principe que
[cobalt](https://github.com/imputnet/cobalt) (AGPL-3.0). Le code n'a pas été
copié : cobalt est en AGPL, incompatible avec un produit fermé.

## Pourquoi un tunnel plutôt qu'un lien direct

L'attribut HTML `download` est ignoré sur les URLs cross-origin. Un lien direct
vers `video.twimg.com` **ouvre** la vidéo au lieu de l'enregistrer, et lui donne
un nom illisible. Le tunnel relaie le flux en y ajoutant
`Content-Disposition: attachment` et un nom de fichier propre.

Conséquences assumées :

- **Bande passante** : chaque téléchargement transite par le projet Supabase.
  C'est le principal poste de coût — à surveiller si le trafic monte.
- **Proxy ouvert** : un relai qui accepte n'importe quelle URL serait
  exploitable par des tiers. Deux barrières : les liens sont signés en HMAC et
  expirent après 30 min (`_shared/signing.ts`), et la cible doit appartenir à
  une liste de CDN autorisés.
- Le flux est relayé en streaming et les `Range` sont répercutés (reprise de
  téléchargement possible, pas de gros fichier chargé en mémoire).

## Limites connues

- **Rate limiting en mémoire** : l'état est propre à chaque instance de
  fonction et disparaît quand elle s'endort. Arrête l'abus ordinaire, pas un
  attaquant déterminé. Pour un vrai quota : table Postgres ou Redis.
- **API non contractuelle** : l'API de syndication X peut changer sans préavis.
  Ces connecteurs demandent une maintenance régulière — c'est vrai de tous les
  outils de ce type.
- **TikTok/Facebook/Instagram/Snapchat dépendent d'un tiers** (RapidAPI) : si
  son format de réponse change, ou si les médias renvoyés viennent d'un hôte
  CDN absent de `ALLOWED_HOST_SUFFIXES` (`tunnel/index.ts`), le téléchargement
  échoue avec « Cible non autorisée » — complète la liste au besoin. Vérifié
  en conditions réelles pour TikTok et Snapchat ; Facebook et Instagram
  utilisent le même connecteur mais n'ont pas encore été testés avec un lien
  réel.
- **Pas de tests automatisés** sur les connecteurs.

## Piste : yt-dlp

Pour couvrir beaucoup de plateformes d'un coup, [yt-dlp](https://github.com/yt-dlp/yt-dlp)
(MIT, le moteur derrière VidBee) évite de réimplémenter chaque site à la main.
Contrepartie : c'est un binaire Python, impossible à exécuter dans une Edge
Function Deno — il faudrait un serveur (VPS/Docker) au lieu du serverless
actuel. À trancher selon le nombre de plateformes visées.

## Cadre d'usage

Outil destiné au téléchargement de contenus publics, pour usage personnel.
Le téléchargement depuis ces plateformes est contraire à leurs conditions
d'utilisation, et la réutilisation d'un contenu reste soumise au droit d'auteur
de son auteur.
