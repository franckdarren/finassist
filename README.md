# Fina — assistant financier personnel (PWA)

Application installable (Android, iPhone, ordinateur) pour :

- **enregistrer tes dépenses et revenus** par catégorie, avec budget mensuel par catégorie ;
- **saisie rapide en langage naturel** : « taxi 2000, pain 500 hier, crédit Airtel 5k » → Gemini propose les opérations, tu valides ;
- **suivre tes souhaits d'achat** : prix, priorité, date cible, épargne déjà mise de côté, bouton « Acheté » qui crée la dépense ;
- **tableau de bord** : dépensé du mois, ruban jour par jour, reste sur le budget, projection de fin de mois, tendance sur 6 mois ;
- **Fina IA (Gemini)** : bilan du mois, prévisions, plan d'achats, conseils d'économies, et questions libres. Les analyses sont historisées.

Montants en FCFA (XAF), interface en français, fuseau `Africa/Libreville`.

## Stack

| Couche | Choix |
| --- | --- |
| Framework | Next.js 16 (App Router, Route Handlers, `proxy.ts`), React 19, TypeScript |
| UI | Tailwind CSS 4, lucide-react, Recharts, polices Bricolage Grotesque + Figtree (auto-hébergées) |
| Base | Neon Postgres + Drizzle ORM (driver HTTP serverless en prod, `pg` en local) |
| IA | `@google/genai` côté serveur uniquement : la clé n'est jamais envoyée au navigateur |
| PWA | `app/manifest.ts` + `public/sw.js` (coque en cache, page hors-ligne, API jamais en cache) |

**Principe IA :** le serveur calcule tous les chiffres (totaux, moyennes sur 3 mois, projections par catégorie) et envoie à Gemini un JSON compact. Gemini interprète et rédige, il ne calcule pas les totaux. Si le modèle principal renvoie 429 (quota gratuit) ou 404, l'app bascule sur les modèles de repli.

## Installation

### 1. Base Neon
1. Crée un projet sur <https://console.neon.tech> (région Europe, la plus proche du Gabon).
2. **Connect** → copie la *connection string* (avec `?sslmode=require`).

### 2. Clé Gemini gratuite
<https://aistudio.google.com/apikey> → **Create API key**.

### 3. Lancer en local
```bash
npm install
cp .env.example .env.local      # puis remplis DATABASE_URL, GEMINI_API_KEY, APP_PASSWORD, AUTH_SECRET
npm run db:migrate              # crée les tables dans Neon
npm run dev                     # http://localhost:3000
```
Les catégories par défaut (Alimentation, Transport, Communication, Eau & électricité…) sont créées automatiquement au premier lancement. Tu peux les modifier dans **Réglages**.

> Pour générer `AUTH_SECRET` : `openssl rand -base64 32`

### 4. Déployer sur Vercel
1. Pousse le projet sur GitHub, puis importe-le sur Vercel.
2. Ajoute les variables : `DATABASE_URL`, `GEMINI_API_KEY`, `APP_PASSWORD`, `AUTH_SECRET`, `NEXT_PUBLIC_TIMEZONE=Africa/Libreville` (et `GEMINI_MODEL` si besoin).
3. Déploie. Les migrations se lancent depuis ta machine (`npm run db:migrate`) : elles visent directement la base Neon.

### 5. Installer l'app sur le téléphone
- **Android (Chrome)** : ouvre l'URL → menu ⋮ → *Installer l'application*.
- **iPhone (Safari)** : bouton Partager → *Sur l'écran d'accueil*.

## Scripts

| Commande | Rôle |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run db:generate` | génère une migration après modification de `src/db/schema.ts` |
| `npm run db:migrate` | applique les migrations |
| `npm run db:studio` | Drizzle Studio (explorer la base) |
| `npm run typecheck` / `lint` | contrôles |

## Variables d'environnement

| Variable | Obligatoire | Rôle |
| --- | --- | --- |
| `DATABASE_URL` | oui | Neon (ou n'importe quel Postgres) |
| `GEMINI_API_KEY` | pour l'IA | clé Google AI Studio |
| `GEMINI_MODEL` | non | défaut `gemini-3.8-flash` |
| `GEMINI_FALLBACK_MODELS` | non | défaut `gemini-3.5-flash-lite,gemini-2.5-flash-lite` |
| `APP_PASSWORD` | fortement conseillé | mot de passe d'accès (vide = app ouverte) |
| `AUTH_SECRET` | avec `APP_PASSWORD` | signature des cookies de session (90 jours) |
| `NEXT_PUBLIC_TIMEZONE` | non | définit « aujourd'hui », défaut `Africa/Libreville` conseillé |
| `DB_DRIVER` | non | forcer `neon` ou `pg` |

## Structure

```
src/
  proxy.ts                 protection par mot de passe (pages → /login, API → 401)
  db/schema.ts             categories, transactions, wishes, ai_reports, settings
  db/index.ts              Drizzle : Neon HTTP en prod, node-postgres en local
  lib/data.ts              statistiques du mois, projections, contexte envoyé à Gemini
  lib/gemini.ts            streaming, JSON structuré, repli de modèles, messages d'erreur
  lib/api.ts               validation Zod + gestion d'erreurs des routes
  app/api/...              REST : transactions, categories, wishes, stats, settings, export, ai/*
  app/(pages)              accueil, operations, souhaits, assistant, reglages, login, offline
  components/              shell + navigation, feuille d'ajout (formulaire / saisie rapide IA), UI
public/sw.js               service worker
drizzle/                   migrations SQL
```

## Bon à savoir

- **Offre gratuite Gemini** : limites de requêtes par minute et par jour, et les données envoyées peuvent servir à Google pour améliorer ses produits. Fina n'envoie que des agrégats, les notes de tes plus grosses dépenses du mois et ta liste de souhaits : aucun identifiant bancaire.
- **Hors-ligne** : l'interface s'ouvre sans réseau, mais la lecture et l'enregistrement des opérations demandent une connexion (les données sont dans Neon).
- **Sauvegarde** : Réglages → *Sauvegarde complète (JSON)* ou export CSV des opérations.
- Fina n'est pas un conseiller financier agréé.
