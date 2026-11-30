# Apicius

Recipe graphs for home cooks. Turn a wall of text into a readable plan: ingredient and stage vertices, technique edges, plus clear inventories for ingredients, tools, and skills. Signed-in cooks can also keep a personal pantry and see the feed ranked by what they already have.

## Tech Stack

- [Astro](https://astro.build/) — server-first web framework
- [React](https://react.dev/) — interactive UI (pantry, auth forms)
- [TypeScript](https://www.typescriptlang.org/) — type-safe application code
- [Tailwind CSS](https://tailwindcss.com/) — styling
- [Supabase](https://supabase.com/) — Auth, Postgres, recipe catalog
- [Cloudflare Workers](https://workers.cloudflare.com/) — edge deployment

## Prerequisites

- Node.js v22.14.0 (see `.nvmrc`)
- npm
- [Docker](https://www.docker.com/) for local Supabase (~7 GB RAM)

## Getting Started

1. Clone the repository:

```bash
git clone https://github.com/Aterlupus/apicius.git
cd apicius
```

2. Install dependencies:

```bash
npm install
```

3. Set up Supabase and environment variables — see [Supabase Configuration](#supabase-configuration).

4. Create `.dev.vars` for local Cloudflare secrets:

```bash
cp .env.example .dev.vars
```

5. Start the dev server:

```bash
npm run dev
```

## Available Scripts

- `npm run dev` — development server (Cloudflare workerd)
- `npm run build` — production build
- `npm run preview` — preview production build
- `npm run lint` — ESLint with type-checked rules
- `npm run lint:fix` — auto-fix ESLint issues
- `npm run format` — Prettier
- `npm run test:unit` — unit tests for pantry match and inventory derivation
- `npm run smoke` — end-to-end smoke of magic-link + terms + feed/pantry against a running server (`BASE_URL`, default `http://localhost:4321`; needs `SUPABASE_SECRET_KEY`)

## Project Structure

```md
.
├── src/
│   ├── layouts/          # Page layouts
│   ├── pages/            # Routes
│   │   ├── api/          # API endpoints (auth, pantry)
│   │   ├── auth/         # Sign-in, confirm, callback
│   │   ├── feed/         # Recipe feed
│   │   └── recipes/      # Recipe graph detail
│   ├── components/       # UI (Astro & React)
│   │   ├── auth/         # Auth forms
│   │   └── pantry/       # Pantry panel
│   └── lib/              # Supabase client, services, helpers
├── supabase/
│   ├── migrations/       # Catalog + profiles schema
│   └── seed.sql          # Seed recipes
├── scripts/              # Smoke test
└── wrangler.jsonc        # Cloudflare Workers config
```

## What it does today

After magic-link sign-in and terms acceptance:

- **Feed** (`/feed`) — catalog recipes; with a pantry, cards show match/missing against what you have
- **Recipe detail** (`/recipes/[slug]`) — graph plan plus ingredients, tools, and skills
- **Pantry** — add / edit / remove fridge items (scoped to the signed-in user)

Product context lives under `context/foundation/` (PRD, roadmap).

## Supabase Configuration

Auth and data use [Supabase](https://supabase.com/). Env vars are declared via Astro's `astro:env` schema as **server-only secrets** — they are never exposed to the client.

### First-time setup (local)

1. Create `.env`:

```bash
cp .env.example .env
```

2. Initialize local Supabase (creates `supabase/` if missing):

```bash
npx supabase init
```

3. Start the stack:

```bash
npx supabase start
```

4. Copy credentials from the CLI into `.env` and `.dev.vars`:

```
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_KEY=<anon/publishable key from CLI output>
```

For `npm run smoke` only, also set `SUPABASE_SECRET_KEY` to the service-role / secret key from `npx supabase status -o env` (`SERVICE_ROLE_KEY` or `SECRET_KEY`). Never put that secret in `.dev.vars` or Cloudflare Workers secrets for the app runtime.

5. Apply migrations and seed:

```bash
npx supabase db reset
```

6. Stop when done:

```bash
npx supabase stop
```

Local Studio: `http://localhost:54323`.

Schema and seed:

- Migrations: `supabase/migrations/`
- Seed: `supabase/seed.sql` (loaded on `db reset` via `supabase/config.toml`)
- Feed loads `FEED_PAGE_SIZE` (6) recipes per page with a client **Load more** control

Auth uses Supabase Auth's `auth.users` table; product profile/terms live in `profiles`.

### Cloud Supabase

| Variable              | Description                                                              |
| --------------------- | ------------------------------------------------------------------------ |
| `SUPABASE_URL`        | Project URL → Settings → API                                             |
| `SUPABASE_KEY`        | `anon` / publishable key (app runtime)                                   |
| `SUPABASE_SECRET_KEY` | Service-role key — **smoke script only**, never ship to Workers          |

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_KEY=<anon-or-publishable-key>
```

In the hosted Auth dashboard, allow your production and preview origins (Site URL + Additional Redirect URLs), including `/auth/confirm` and `/auth/callback`. Local `supabase/config.toml` already allows `http://127.0.0.1:4321` and `http://localhost:4321`.

#### Seeding the recipe catalog on production

`supabase db push` applies **migrations only** — it does **not** run `seed.sql`. Local `db reset` is what loads seeds.

On an empty hosted project, run the seed once by hand:

1. Open the Supabase dashboard → **SQL Editor** (or `psql` against the prod DB URL)
2. Paste the full contents of [`supabase/seed.sql`](supabase/seed.sql) and run it
3. Confirm ~15 rows in `recipes` (Studio table browser or `select slug from recipes order by title`)

Do not re-run plain seed inserts on a non-empty catalog — `recipes.slug` is unique and the script will fail on conflict. For a wipe-and-reload, truncate `recipes` (cascades to nodes/edges) first, then re-run the seed.

### Magic-link auth (local email)

Sign-in is email magic link + terms acceptance (no password). Local mail is captured by Inbucket / Mailpit (URL from `npx supabase status`, often `http://127.0.0.1:54324`).

1. Open `/auth/signin`, enter email, accept terms, submit
2. Open Inbucket/Mailpit, follow the magic link to `/auth/confirm`
3. Click **Continue** → session cookie + `profiles` terms row → `/feed`

### Routes

| Route             | Description                                                                 |
| ----------------- | --------------------------------------------------------------------------- |
| `/`               | Public landing                                                              |
| `/auth/signin`    | Email + terms; requests a magic link                                        |
| `/auth/check-email` | Post-request “check your inbox”                                           |
| `/auth/confirm`   | Confirm Continue (`token_hash`); POSTs to callback                          |
| `/auth/callback`  | Completes OTP or PKCE; upserts terms on `profiles` when pending             |
| `/terms`          | Terms of service                                                            |
| `/feed`           | Recipe feed (session + terms); pantry CRUD + match markers on cards         |
| `/recipes/[slug]` | Recipe graph detail (session + terms)                                       |
| `/dashboard`      | Example protected page (session + terms)                                    |

Protection is in `src/middleware.ts`. Add paths to `PROTECTED_ROUTES` to require auth and current terms acceptance.

> **Terms gate (MVP):** acceptance is stored on `profiles` and enforced in middleware. Authenticated clients can also write their own `profiles` row via the Data API (by design for this slice). Soft compliance gate for draft ToS — not hard attestation. Server-only writes deferred.

## Deployment

Deploys to [Cloudflare Workers](https://workers.cloudflare.com/).

```bash
npm run build
npx wrangler deploy
```

Set `SUPABASE_URL` and `SUPABASE_KEY` as Workers secrets (`npx wrangler secret put` or the Cloudflare dashboard).

## Smoke test

`scripts/smoke.mjs` walks magic-link + terms over HTTP without a mailbox: request link with terms → Admin `generateLink` → `POST /auth/callback` → `/feed` → pantry add/match → seed recipe detail and dashboard gates → sign-out.

```bash
# From `npx supabase status -o env`:
export SUPABASE_URL=...
export SUPABASE_SECRET_KEY=...

npm run dev            # or: npm run build && npm run preview
BASE_URL=http://localhost:4321 npm run smoke
```

Keep `SUPABASE_SECRET_KEY` out of `.dev.vars` and the Workers `env.schema`. This is a fast sanity check for the auth → feed → pantry path, not a full test suite. Unit coverage for match/inventory lives in `npm run test:unit`.

## CI

GitHub Actions on push/PR to `master`:

- **ci** — lint, `astro check`, build. Needs `SUPABASE_URL` and `SUPABASE_KEY` as repository secrets.
- **smoke** — local Supabase via CLI, build, Cloudflare preview, `npm run smoke` (service-role key from `supabase status` for `generateLink` only).

## License

MIT
