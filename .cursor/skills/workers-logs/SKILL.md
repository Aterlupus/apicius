---
name: workers-logs
description: >
  Access Cloudflare Workers production logs and diagnose deployed-only failures
  via Wrangler CLI. Use when the user asks about Worker logs, wrangler tail,
  production errors that work locally, deployed auth/signup failures, Cloudflare
  error codes (1003, 1101, …), or "logi Workers" / "wrangler tail" / "co widać
  na produkcji". Prefer this over guessing from local .env alone.
---

# Workers logs — jak czytać logi produkcji

Procedura z sesji debugowania Apicius (Auth signup na `*.workers.dev` vs lokalnie).
Źródło prawdy dla **żywych** logów Workera to Wrangler CLI, nie dashboard i nie lokalny `.env`.

## Kiedy używać

- Błąd tylko na deployu (lokalnie OK)
- User pyta o logi / `wrangler tail` / Observability
- Odpowiedź Cloudflare typu `error code: 1xxx` albo `is not valid JSON` po `response.json()`

## Kiedy nie

- Błąd w `npm run dev` — najpierw lokalne logi terminala / Network w przeglądarce
- Potrzebujesz historycznego APM / metryk dashboardu — CLI `tail` jest **request-scoped i live**; MCP Observability wymaga osobnego auth (patrz niżej)

## Dostęp — checklist

Uruchamiaj z katalogu repo (używa lokalnego `wrangler` z `package.json` / lockfile).

1. **Auth**
   ```bash
   npx wrangler whoami
   ```
   Musi pokazać konto z Workerem. Potrzebny scope m.in. `workers_tail` (OAuth wrangler login zwykle go ma).

2. **Który Worker**
   Nazwa z `wrangler.jsonc` → pole `name` (tu: `10x-astro-starter`).  
   URL produkcyjny zwykle: `https://<name>.<subdomain>.workers.dev/`.

3. **Observability w configu**
   W `wrangler.jsonc` powinno być:
   ```jsonc
   "observability": { "enabled": true }
   ```
   To włącza zbieranie po stronie Cloudflare; **nie zastępuje** `wrangler tail` w CLI.

4. **MCP Observability (opcjonalnie)**
   Namespace `cloudflare-observability` często ma status `needsAuth`.  
   Jeśli `needsAuth` — **nie blokuj debugowania**: użyj `wrangler tail`. Poproś usera o auth MCP tylko gdy potrzebujesz historycznych query z dashboardu.

## Live tail (główna ścieżka)

W **jednym** terminalu, **przed** reprodukcją:

```bash
npx wrangler tail --format pretty
# albo JSON do pliku / dalszej analizy:
npx wrangler tail --format json
```

Filtrowanie (gdy wspierane przez lokalną wersję — sprawdź `npx wrangler tail --help`):

```bash
npx wrangler tail --status error
```

Następnie odtwórz request (przeglądarka lub curl). Tail łączy się z Workerem i streamuje eventy do wygaśnięcia sesji.

### Reprodukcja HTTP z CLI (Astro CSRF)

Formularze POST na Astro SSR odrzucają cross-site POST bez nagłówków same-origin:

```text
Cross-site POST form submissions are forbidden
```

Przy curl **zawsze** ustaw Origin + Referer na URL Workera:

```bash
BASE=https://10x-astro-starter.apicius.workers.dev

curl -sS -D - -o /tmp/body.txt -X POST "$BASE/api/auth/signup" \
  -H "Origin: $BASE" \
  -H "Referer: $BASE/auth/signup" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  --data-urlencode "email=debug-$(date +%s)@example.com" \
  --data-urlencode "password=testpass123"
```

Czytaj `Location` przy 302 — często niesie `?error=...` z message z API/Supabase.

## Sekrety i env (bez wycieku wartości)

```bash
npx wrangler secret list          # tylko NAZWY
npx wrangler deployments list     # ostatnie wersje / secret change
```

**Nigdy** nie wypisuj wartości sekretów do chatu / commitów.

Lokalne `.env` / `.dev.vars` **nie są** automatycznie produkcją. Porównuj **kształt** URL (scheme, hostname, czy to IP), nie wartości kluczy:

```bash
# przykład: pokaż tylko host SUPABASE_URL z lokalnych plików
# (nie cat-uj całych secretów do logów agenta bez potrzeby)
```

### Szybki sygnał z cookies Supabase SSR

Klient `@supabase/ssr` buduje nazwy cookies z hosta `SUPABASE_URL`, np.:

- `sb-xxxx-auth-token-...` → host projektu Supabase
- `sb-127-auth-token-...` → **`127.0.0.1` / localhost w produkcji** (zła konfiguracja)

Jeśli w `Set-Cookie` widać `sb-127-...`, sekrety Workera wskazują na lokalny Supabase — typowy powód `error code: 1003` + `is not valid JSON` (Cloudflare zwraca plain text zamiast JSON Auth API).

## Interpretacja częstych błędów

| Objaw | Znaczenie w tym stacku |
|---|---|
| `error code: 1003` + JSON parse | Często outbound `fetch` na IP / niedozwolony host (np. `http://127.0.0.1` jako `SUPABASE_URL` na Workerze) |
| `Supabase is not configured` | Brak `SUPABASE_URL` / `SUPABASE_KEY` w secrets Workera |
| Działa lokalnie, pada na `*.workers.dev` | Najpierw `secret list` + kształt URL + `wrangler tail` przy reprodukcji |
| Tail: 0 eventów | Tail wystartowany **po** requeście, zły Worker/konto, albo request nie doszedł do Workera (CDN/CSRF 403) |

## Kolejność diagnostyki (skrót)

1. `wrangler whoami` — właściwe konto  
2. `wrangler secret list` + deployments — sekrety istnieją?  
3. `wrangler tail` **potem** reprodukcja z Origin/Referer  
4. Sprawdź `Location` / `Set-Cookie` / body — nie zgaduj z lokalnego `.env`  
5. Dopiero potem zmiana sekretów (`wrangler secret put`) — **tylko za zgodą usera** i z hosted Supabase URL, nigdy `127.0.0.1`

## Powiązane

- Ops overview: `context/foundation/infrastructure.md` → sekcja Operational Story / Logs  
- Deploy / secrets: ten sam plik + `AGENTS.md`  
- Ogólny Wrangler: personal skill `wrangler` (jeśli dostępny) — ten skill jest **projektowy** i opisuje Apicius-specific pułapki (Astro CSRF, Supabase cookie prefix)
