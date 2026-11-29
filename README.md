# 10x Astro Starter

![](./public/template.png)

A modern, opinionated starter template for building fast, accessible web applications.

## Tech Stack

- [Astro](https://astro.build/) v7 - Modern web framework with server-first rendering
- [React](https://react.dev/) v19 - UI library for interactive components
- [TypeScript](https://www.typescriptlang.org/) v6 - Type-safe JavaScript
- [Tailwind CSS](https://tailwindcss.com/) v4 - Utility-first CSS framework
- [Supabase](https://supabase.com/) - Authentication and backend-as-a-service
- [Cloudflare Workers](https://workers.cloudflare.com/) - Edge deployment runtime

## Prerequisites

- Node.js v22.14.0 (as specified in `.nvmrc`)
- npm (comes with Node.js)

## Getting Started

1. Clone the repository:

```bash
git clone https://github.com/przeprogramowani/10x-astro-starter.git
cd 10x-astro-starter
```

2. Install dependencies:

```bash
npm install
```

3. Set up Supabase and configure environment variables — see [Supabase Configuration](#supabase-configuration) below.

4. Create a `.dev.vars` file for local Cloudflare dev secrets:

```bash
cp .env.example .dev.vars
```

5. Run the development server:

```bash
npm run dev
```

## Available Scripts

- `npm run dev` - Start development server (Cloudflare workerd runtime)
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint with type-checked rules
- `npm run lint:fix` - Auto-fix ESLint issues
- `npm run format` - Run Prettier
- `npm run smoke` - Smoke test the magic-link + terms auth flow against a running server (`BASE_URL`, defaults to `http://localhost:4321`; needs `SUPABASE_SECRET_KEY`)

## Project Structure

```md
.
├── src/
│ ├── layouts/ # Astro layouts
│ ├── pages/ # Astro pages
│ │ └── api/ # API endpoints
│ ├── components/ # UI components (Astro & React)
│ └── assets/ # Static assets
├── public/ # Public assets
├── wrangler.jsonc # Cloudflare Workers config
```

## Supabase Configuration

This project uses [Supabase](https://supabase.com/) for authentication. Environment variables are declared via Astro's `astro:env` schema and are treated as **server-only secrets** — they are never exposed to the client.

### First-time setup (local, no cloud project needed)

Requires [Docker](https://www.docker.com/) and ~7 GB RAM.

1. Create your `.env` file:

```bash
cp .env.example .env
```

2. Initialize the local Supabase project (creates a `supabase/` config folder):

```bash
npx supabase init
```

3. Start the local stack (downloads Docker images on first run):

```bash
npx supabase start
```

4. Copy the credentials printed by the CLI into your `.env` and `.dev.vars`:

```
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_KEY=<anon/publishable key from CLI output>
```

For `npm run smoke` only, also set `SUPABASE_SECRET_KEY` to the service-role / secret key from `npx supabase status -o env` (`SERVICE_ROLE_KEY` or `SECRET_KEY`). Never put that secret in `.dev.vars` or Cloudflare Workers secrets for the app runtime.

5. To stop the stack when done:

```bash
npx supabase stop
```

The local Studio UI is available at `http://localhost:54323`.

Recipe catalog schema and seed data live under Supabase CLI files — not an ORM:

- Migrations: `supabase/migrations/`
- Seed: `supabase/seed.sql` (loaded on `db reset` via `supabase/config.toml`)

After `npx supabase start`, apply schema and seed with:

```bash
npx supabase db reset
```

That runs migrations, then seeds the local catalog. Auth still uses Supabase Auth's built-in `auth.users` table.

### Using a cloud Supabase project instead

If you prefer to use a hosted Supabase project, add these variables to your `.env` and `.dev.vars` files:

| Variable              | Description                                                                 |
| --------------------- | --------------------------------------------------------------------------- |
| `SUPABASE_URL`        | Project URL from Supabase dashboard → Settings → API                        |
| `SUPABASE_KEY`        | `anon` / publishable key (app runtime only)                                 |
| `SUPABASE_SECRET_KEY` | Service-role / secret key — **smoke script only**, never ship to Workers    |

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_KEY=<anon-or-publishable-key>
```

In the hosted Auth dashboard, add your production and preview origins to the redirect allow-list (Site URL + Additional Redirect URLs), including `/auth/confirm` and `/auth/callback` on those origins. Local `supabase/config.toml` already allows `http://127.0.0.1:4321` and `http://localhost:4321` (and those paths).

### Magic-link auth (local email)

Sign-in is email magic link + terms acceptance (no password). Local emails are captured by the Supabase email testing UI (Inbucket / Mailpit — see the URL printed by `npx supabase status`, often `http://127.0.0.1:54324`).

Manual flow:

1. Open `/auth/signin`, enter email, accept terms, submit
2. Open Inbucket/Mailpit, open the magic-link message, follow the link to `/auth/confirm`
3. Click **Continue** → session cookie + `profiles` terms row → `/feed`

### Auth routes

| Route             | Description                                                                              |
| ----------------- | ---------------------------------------------------------------------------------------- |
| `/auth/signin`    | Email + terms checkbox; requests a magic link                                            |
| `/auth/check-email` | Post-request "check your inbox" page                                                   |
| `/auth/confirm`   | Confirm Continue page (`token_hash`); POSTs to callback                                  |
| `/auth/callback`  | Completes OTP (`token_hash`) or PKCE `code`; upserts terms on `profiles` when pending    |
| `/terms`          | Terms of service placeholder                                                             |
| `/feed`           | Product recipe feed (requires session + accepted terms; else `/auth/signin`); post-login landing. Signed-in users also get fridge pantry CRUD + soft-sorted match/missing on cards |
| `/recipes/[slug]` | Gated recipe graph detail opened from feed cards (session + accepted terms; else `/auth/signin`) |
| `/dashboard`      | Example protected page (requires session + accepted terms; else `/auth/signin`)          |

Route protection is handled in `src/middleware.ts`. Add paths to the `PROTECTED_ROUTES` array there to require authentication and current terms acceptance.

> **Terms gate (MVP):** acceptance is recorded in `profiles` and enforced in middleware for protected routes. Authenticated clients can also write their own `profiles` row via the Data API (by design for this slice). Treat this as a soft compliance gate for draft ToS, not hard attestation against a forged self-update. Hardening (server-only writes) is deferred.

## Deployment

This project deploys to [Cloudflare Workers](https://workers.cloudflare.com/).

1. Build the project:

```bash
npm run build
```

2. Deploy with Wrangler:

```bash
npx wrangler deploy
```

Set `SUPABASE_URL` and `SUPABASE_KEY` as secrets in your Cloudflare dashboard or via `npx wrangler secret put`.

## Smoke test

`scripts/smoke.mjs` walks the magic-link + terms auth flow over HTTP without a human mailbox: request link with terms → Admin `generateLink` → `POST /auth/callback` with `token_hash` → `/feed` → pantry add/match markers → seed recipe detail and dashboard gate checks → sign-out. It imports `@supabase/supabase-js` only for the Admin call.

Run it against the dev server or the production preview after dependency upgrades:

```bash
# From `npx supabase status -o env`:
export SUPABASE_URL=...          # or API_URL
export SUPABASE_SECRET_KEY=...   # or SERVICE_ROLE_KEY / SECRET_KEY

npm run dev            # or: npm run build && npm run preview
BASE_URL=http://localhost:4321 npm run smoke
```

The script exits with a clear error if the secret key env is missing. Keep `SUPABASE_SECRET_KEY` out of `.dev.vars` and the Workers `env.schema`.

> **Note:** this script exists primarily to guard the development of the starter itself — it is a fast sanity check that dependency upgrades did not break the build, the Cloudflare adapter or the Supabase auth flow. It is **not** a substitute for a real test suite. Once you build your own product on top of this starter, add proper tests (unit, integration, end-to-end) suited to your application.

## CI

GitHub Actions runs two jobs on every push and PR to `master`:

- **ci** — lint, `astro check` and build. Configure `SUPABASE_URL` and `SUPABASE_KEY` as repository secrets for the build step.
- **smoke** — starts a local Supabase via the Supabase CLI, builds, serves the production preview on the Cloudflare runtime and runs `npm run smoke` against it. Preview uses the anon/publishable key; smoke receives the local service-role/secret key from `supabase status -o env` for `generateLink` only.

## License

MIT
