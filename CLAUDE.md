# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

**Fina** : PWA mono-utilisateur de finances personnelles (dépenses/revenus par catégorie, souhaits d'achat, analyses Gemini). Interface et code commentés en français, montants en FCFA (XAF, entiers), fuseau `Africa/Libreville`. Voir `README.md` pour l'installation et la liste des variables d'environnement.

## Commandes

```bash
npm run dev          # http://localhost:3000
npm run build
npm run lint         # eslint (config next core-web-vitals + typescript)
npm run typecheck    # tsc --noEmit
npm run db:generate  # génère une migration SQL dans drizzle/ après modification de src/db/schema.ts
npm run db:migrate   # applique les migrations (lit .env.local)
npm run db:studio
```

Aucun lanceur de tests n'est configuré. Vérification = `typecheck` + `lint` + `build`.

**Base de données = Neon Postgres (pas Supabase).** `drizzle.config.ts` charge `.env.local` : `db:migrate` / `db:push` écrivent directement dans la base pointée par `DATABASE_URL` (souvent la prod Neon). Vérifier la cible avant d'exécuter.

## Next.js 16 — attention

Lire `AGENTS.md` : cette version de Next diffère des connaissances d'entraînement ; consulter la doc embarquée (`node_modules/next/dist/docs/`) avant d'écrire du code Next.

- `next.config.ts` active `cacheComponents: true` et `partialPrefetching`. Les Route Handlers deviennent dynamiques via `await connection()`, fait dans le wrapper `handler()` de `src/lib/api.ts` — **toute nouvelle route doit passer par `handler()`**.
- L'authentification est dans `src/proxy.ts` (remplaçant de `middleware.ts`), pas dans un middleware.
- Tailwind 4 est chargé via la règle Turbopack `@tailwindcss/turbopack` dans `next.config.ts` (pas de PostCSS).

## Architecture

**Front entièrement client.** Toutes les pages de `src/app/*/page.tsx` sont `"use client"` ; `AppShell` (`src/components/app-shell.tsx`) ne rend le contenu qu'après montage (dates/fuseau de l'appareil) et fournit via `useShell()` la feuille d'ajout de transaction (`openAdd`) et les toasts. Les données passent uniquement par l'API REST interne :
- `useApi<T>(url)` / `api()` / `streamPost()` dans `src/lib/client.ts`. Un 401 redirige vers `/login`.
- Après une mutation, appeler `notifyChanged()` : tous les `useApi` montés rechargent (événement `fina:changed`). Pas de cache client ni de state global.

**API** (`src/app/api/**/route.ts`) :
- Chaque handler est `export const GET = handler(async (req) => …)`. Lever `HttpError(status, message)` pour une erreur métier ; les `ZodError` sont converties en 400 avec un message lisible.
- Validation via les schémas Zod de `src/lib/api.ts`, selon le motif `xxxPatch` (tout optionnel, **sans `.default()`** — en Zod 4 `.partial()` conserverait les défauts et écraserait les champs non envoyés sur un PATCH) puis `xxxInput` = patch + champs requis + défauts pour la création. Respecter ce motif pour toute nouvelle entité.
- `POST /api/transactions` accepte un objet ou un tableau (saisie rapide IA multiple).

**Données** :
- `src/db/schema.ts` : `categories`, `transactions`, `wishes`, `ai_reports`, `settings` (clé/valeur JSON). Dates stockées en chaînes `AAAA-MM-JJ`, montants entiers.
- `src/db/index.ts` : `getDb()` choisit le driver Neon HTTP si l'URL contient `neon.tech` (sinon `pg`), forçable par `DB_DRIVER`. Le type exposé est `NeonHttpDatabase` : ne pas compter sur les transactions interactives (`db.transaction`), non supportées par le driver HTTP.
- `src/lib/data.ts` : logique métier serveur — `ensureSeeded()` (catégories par défaut au premier appel, depuis `default-categories.ts`), réglages, `monthStats()` (totaux, budgets, projection fin de mois, tendance 6 mois) et `buildAiContext()`.
- Application mono-utilisateur : pas de colonne `user_id`, pas de cloisonnement ; la seule protection est le mot de passe `APP_PASSWORD` (cookie HMAC signé, `src/lib/auth.ts`, Web Crypto uniquement car exécuté dans le proxy). `APP_PASSWORD` vide = app ouverte.

**IA (Gemini, serveur uniquement)** — `src/lib/gemini.ts` :
- Principe : le serveur calcule tous les chiffres (`buildAiContext`) et envoie un JSON compact ; Gemini rédige, il ne calcule pas. Ne pas déléguer de totaux au modèle.
- `modelChain()` = `GEMINI_MODEL` puis `GEMINI_FALLBACK_MODELS` ; bascule automatique sur 404/429/500/503. Les erreurs sont traduites en messages français (`friendly`).
- `streamText()` lit le premier morceau avant de répondre (pour détecter les erreurs à temps) ; `textStreamResponse()` renvoie le flux texte ; son callback `onDone` reçoit le texte complet (les routes `ai/report` et `ai/chat` l'utilisent pour historiser dans `ai_reports`) et les routes passent l'en-tête `X-Model`, lu par `streamPost()` côté client. `generateJson()` sert à la saisie en langage naturel (`/api/ai/parse`).
- `GEMINI_BASE_URL` permet de pointer vers un serveur simulé.

**PWA** : `src/app/manifest.ts` + `public/sw.js` (cache de la coque et des assets `/_next/static/`, jamais `/api/`). Incrémenter `VERSION` dans `sw.js` si la liste `SHELL` ou la stratégie de cache change. Les routes publiques (login, offline, assets PWA) sont exclues dans le `matcher` de `src/proxy.ts` : y ajouter toute nouvelle ressource qui doit rester accessible sans session.

**Formatage partagé** : `src/lib/format.ts` (client + serveur) — `fcfa()`, `todayISO()` (respecte `NEXT_PUBLIC_TIMEZONE`), `monthRange()`, `shiftMonth()`, libellés de mois, moyens de paiement locaux (Airtel/Moov Money…), priorités et statuts de souhaits. Utiliser ces helpers plutôt que `new Date().toISOString()` pour « aujourd'hui ».

**Mois = période budgétaire** : le réglage `monthStartDay` (1–28, défaut 1 = mois civil, stocké dans `settings`) fait commencer le « mois » au jour de paie. La période porte le nom du mois qui contient la majorité de ses jours (25 → « janvier » = 25 déc. → 24 janv.). Ne jamais construire une plage avec `${month}-01` ni grouper par `to_char(date, 'YYYY-MM')` :
- plages : `monthRange(month, startDay)`, période d'une date : `periodOf(date, startDay)`, période en cours : `currentMonth(startDay)` ;
- SQL : `periodSql(startDay)` dans `data.ts` (même résultat que `periodOf`, vérifié sur 3 ans) ;
- écrans : `useBudgetMonth()` (`src/lib/client.ts`) renvoie `month = null` tant que les réglages ne sont pas chargés ; passer `current` et `startDay` à `MonthPicker`.
