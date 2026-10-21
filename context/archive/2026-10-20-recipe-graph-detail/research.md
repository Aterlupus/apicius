---
date: 2026-10-20T21:43:12+02:00
researcher: arczi
git_commit: 613bc2b167a793a0d5dfb587cef27b56a9a81488
branch: master
repository: apicius
topic: "Dobre/najlepsze sposoby realizacji grafu realizacji przepisu kulinarnego (jak zakłada Apicius)"
tags: [research, codebase, recipe-graph, S-03, FR-004]
status: complete
last_updated: 2026-10-20
last_updated_by: arczi
last_updated_note: Initial research for recipe-graph-detail (S-03 presentation options on locked F-01 model)
---

# Research: Sposoby realizacji grafu realizacji przepisu (Apicius)

**Date**: 2026-10-20T21:43:12+02:00  
**Researcher**: arczi  
**Git Commit**: 613bc2b167a793a0d5dfb587cef27b56a9a81488  
**Branch**: master  
**Repository**: apicius

## Research Question

Jakie są dobre / najlepsze sposoby na zrealizowanie grafu takiego, jak zakłada ten projekt (graf realizacji przepisu kulinarnego)?

## Summary

Dla Apicius **model danych grafu jest już rozstrzygnięty i zaimplementowany** (F-01): wierzchołki `ingredient` | `stage`, krawędzie techniki z `tools[]` / `skills[]`, listy inventarzy wyliczane przy odczycie. „Realizacja grafu” w S-03 to więc przede wszystkim **czytelna prezentacja** istniejącego `RecipeDetail` na `/recipes/[slug]`, a nie nowe modelowanie.

Wśród sposobów **zgodnych z założeniami projektu** ranking dla MVP:

1. **SSR „flow document” / layered DAG w HTML lub SVG** (bez biblioteki grafowej) — najlepsze dopasowanie do małego seeda, Astro SSR, Cloudflare i FR-004 na telefonie.
2. **React island tylko gdy** interakcja (zoom, sticky step, pan) okaże się konieczna do legibility — ten sam kontrakt danych, bez client-side fetch.
3. **Biblioteka typu React Flow / Cytoscape / D3** — możliwa, ale **nie przygotowana w repo** i ryzykuje budżet FR-004; traktować jako eskalację, nie default.

Podejścia **sprzeczne z PRD / F-01** (nie „najlepsze” tutaj): zamiana na samą listę kroków; osobne tabele inventarzy dublujące graf; model „krok = węzeł, składniki tylko w prozie”; force-directed / edytor-first UX.

## Detailed Findings

### 1. Co projekt już zakłada (kontrakt, nie opcja)

**Semantyka produktowa** (PRD / shape): przepis = graf; wierzchołki = składniki lub stany pośrednie (stage); krawędzie = techniki/kroki; inventarze (składniki z ilościami, narzędzia, skills) obok grafu — graf jest reprezentacją główną ([context/foundation/prd.md:62-89](context/foundation/prd.md)).

**SoT w Postgres** (ta migracja): trzy tabele `recipes`, `recipe_nodes`, `recipe_edges`; CHECK `type in ('ingredient', 'stage')`; narzędzia i skills na krawędziach jako `text[]`; FK wymuszają ten sam `recipe_id` dla końców krawędzi ([supabase/migrations/20261005104309_recipe_graph_seed.sql:4-51](supabase/migrations/20261005104309_recipe_graph_seed.sql)).

**DTO + derive** (ten inspected path): `RecipeDetail` niesie `nodes`, `edges` oraz wyprowadzone `ingredients` / `tools` / `skills` ([src/types.ts:40-46](src/types.ts)); `deriveInventories` filtruje węzły ingredient po `position`, tools/skills = unique + sort z tablic na krawędziach ([src/lib/services/derive-inventories.ts:13-30](src/lib/services/derive-inventories.ts)).

**Seedy pokazują wymagane kształty topologii** (nie pełny katalog świata): `scrambled-eggs` = łańcuch liniowy z wieloma wejściami do stage; `weeknight-pasta` = równoległe gałęzie łączące się w join ([supabase/seed.sql:5-78](supabase/seed.sql), [supabase/seed.sql:73-138](supabase/seed.sql)).

**Wniosek:** „Najlepszy sposób” musi **konsumować ten graf**, nie proponować konkurencyjnego SoT, chyba że celowo otwiera się nową zmianę modelu (poza S-03 według roadmapy).

### 2. Alternatywy modelowania vs założenia Apicius

| Podejście | Idea | Dopasowanie do Apicius | Werdykt |
|-----------|------|------------------------|---------|
| **A. Ingredient/stage nodes + technique edges (obecne)** | Stan/materiał na węźle, akcja na krawędzi | Identyczne z PRD FR-004 i F-01 | **Założony standard** |
| **B. Step nodes (lista numerowanych kroków jako graf)** | Węzeł = krok; składniki w atrybutach lub osobno | PRD rozważał i **odrzucił** „structured steps first” na rzecz grafu ([context/foundation/prd.md:63-64](context/foundation/prd.md)) | Nie spełnia insight produktu |
| **C. Ingredient-only DAG (bez stage)** | Tylko składniki → danie końcowe | Gubi stany pośrednie; seed pasta/jajka **używa** stage ([supabase/seed.sql:36-38](supabase/seed.sql)) | Za słabe względem seeda |
| **D. Action nodes + ingredient edges** | Węzeł = technika; krawędzie = „uses ingredient” | Odwraca słownik PRD (technika ma być krawędzią) | Sprzeczne ze słownictwem produktu |
| **E. Osobne tabele inventarzy** | Shopping list / tools jako SoT | F-01 plan: **rejected** — derive at read ([context/archive/2026-10-05-recipe-graph-seed/plan.md:33-40](context/archive/2026-10-05-recipe-graph-seed/plan.md)) | Nie wracać w S-03 |
| **F. Normalized tool/skill entities + FK** | Słownik narzędzi/technik | Seed MVP używa free-form `text[]` na krawędziach ([supabase/migrations/20261005104309_recipe_graph_seed.sql:40-41](supabase/migrations/20261005104309_recipe_graph_seed.sql)) | Późniejsza ewolucja (FR-008 / skill tracks), nie wymóg S-03 |
| **G. Property graph DB / Neo4j** | Natywny silnik grafowy | Stack: Supabase Postgres + Astro/Cloudflare ([context/foundation/tech-stack.md:22-24](context/foundation/tech-stack.md)); model już w relacyjnych tabelach | Overkill dla MVP seed catalog |

**Historyczne claimy (osobno):**

- Twierdzenie „graf jest SoT; inventarze derive” — **supported** przez F-01 plan ([context/archive/2026-10-05-recipe-graph-seed/plan.md:45](context/archive/2026-10-05-recipe-graph-seed/plan.md)) i kod derive ([src/lib/services/derive-inventories.ts:13-30](src/lib/services/derive-inventories.ts)).
- Twierdzenie roadmap F-01 Unknown „jak przechowywać vertices/edges” ([context/foundation/roadmap.md:82-83](context/foundation/roadmap.md)) — **stale relative to F-01 archive**; model został rozstrzygnięty w archive plan; nie traktować jako otwartej decyzji modelowej dla S-03.

### 3. Sposoby prezentacji (właściwy zakres S-03)

Brak biblioteki grafowej w `package.json` dependencies (inspected: Astro/React/Supabase/Tailwind/zod/lucide — bez react-flow/cytoscape/d3) ([package.json:16-38](package.json)). Brak `src/pages/recipes/*` — feed linkuje `/recipes/${slug}` ([src/components/RecipeFeed.astro:34-36](src/components/RecipeFeed.astro)).

| Podejście UI | Opis | Zalety względem założeń | Ryzyka |
|--------------|------|-------------------------|--------|
| **P1. Flow document (Astro SSR HTML)** | Topologiczne/warstwowe sekcje: stage jako kamienie milowe, krawędzie jako opisane połączenia; inventarze obok | Zero nowego bundla; SSR + cookie Supabase jak feed; czytelne na telefonie jako dokument | Mniej „wygląda jak graf” przy joinach równoległych — trzeba wizualnie pokazać gałęzie |
| **P2. Server SVG DAG** | Jedno `<svg>`: węzły + ścieżki; layout z sortu topologicznego / warstw `position` | Spełnia „readable graph” dosłownie; nadal SSR; pasuje do 3 małych seedów | Ręczny layout parallel join; a11y/tekst; zoom na małym ekranie |
| **P3. React island interakcji** | `[slug].astro` fetch → props do island (`client:load` / `visible`) tylko pod pan/focus/expand | Wzorzec już w auth (`SignInForm`); dane nadal server-side | Drugi duży island w produkcie; nie fetchować grafu z klienta |
| **P4. Graph library** | React Flow / Cytoscape / similar | Szybki pan/zoom, handles | Nowa zależność, bundle na Workers, edytorski look vs „cook while phone”; PRD flaguje Graph UX jako ryzyko czasu ([context/foundation/roadmap.md:120-122](context/foundation/roadmap.md)) |
| **P5. Mermaid/Graphviz runtime** | Generowany diagram z tekstu | Szybki prototyp | Słaba kontrola typografii/brand; niepasujące do inventarzy „alongside”; nie w app deps |

**Rekomendacja syntezy (nie decyzja produktowa użytkownika):** dla S-03 domyślnie **P1 lub P2** (ew. P1 z elementami SVG dla gałęzi pasta), z inventarzami z `RecipeDetail` bez ponownego derive w UI; eskalacja do P3/P4 tylko jeśli po szkicu HTML/SVG FR-004 (legibility + navigate na phone) nie przechodzi.

### 4. Algorytmiczne / layout subtleties (przy zachowaniu modelu)

Na inspected seedzie i schemacie:

- **Kierunek:** krawędzie są skierowane `from_node_id → to_node_id` ([supabase/migrations/20261005104309_recipe_graph_seed.sql:37-38](supabase/migrations/20261005104309_recipe_graph_seed.sql)); DB **nie** egzekwuje acyclicity — layout powinien zakładać DAG jak w seedzie, nie polegać na CHECK cyklu.
- **`position`:** porządek wyświetlania węzłów/krawędzi w serwisie (sort), nie współrzędne x/y — layout współrzędnych jest wyłącznie po stronie UI.
- **Multi-in / multi-out:** seed jajek ma wiele krawędzi do tego samego stage; pasta ma join dwóch stage → plated — UI musi pokazać **równoległość**, inaczej „graf realizacji” spłaszcza się do listy.
- **Ilości:** PRD: volumes nie muszą być na wierzchołkach wizualnych — zawsze na liście ingredients ([context/foundation/prd.md:65-66](context/foundation/prd.md)); UI grafu może pokazywać krótki label, lista trzyma amount/unit.
- **Skills:** muszą być osobną listą, nie tylko labelami krawędzi ([context/foundation/prd.md:69-70](context/foundation/prd.md)) — dane już w `RecipeDetail.skills`.

### 5. Granice S-03 (co nie jest „sposobem na graf”, a wymaganiem towarzyszącym)

Z archive feed + roadmap (ten change):

- Dodać stronę detail i **gated** `/recipes` (lub path detail) w `PROTECTED_ROUTES` — feed już linkuje, dane nie mogą zostać publiczne ([context/archive/2026-10-17-recipe-feed/follow-ups/review-fixes.md:5-8](context/archive/2026-10-17-recipe-feed/follow-ups/review-fixes.md); [context/foundation/roadmap.md:120-122](context/foundation/roadmap.md)).
- Konsumować `getRecipeBySlug` / `RecipeDetail` — nie budować REST `/api/recipes` w F-01 (nadal poza kontraktami F-01; S-03 może zostać przy SSR service).

## Code References

- `supabase/migrations/20261005104309_recipe_graph_seed.sql:4-51` — schema nodes/edges + tools/skills arrays
- `supabase/seed.sql:5-138` — linear + parallel-join seed shapes
- `src/types.ts:1-46` — `RecipeNode` / `RecipeEdge` / `RecipeDetail`
- `src/lib/services/derive-inventories.ts:13-30` — inventory derivation rules
- `src/lib/services/recipes.ts:112-155` — `loadDetail` + derive wiring (per worker + grep)
- `src/components/RecipeFeed.astro:34-36` — `/recipes/${slug}` link contract
- `package.json:16-38` — no graph visualization dependency in dependencies block inspected
- `context/foundation/prd.md:62-89` — FR-004–007 + business rule
- `context/archive/2026-10-05-recipe-graph-seed/plan.md:33-45` — rejected alternatives + SoT decision
- `context/foundation/roadmap.md:113-122` — S-03 outcome, gating blocker, readability risk

## Architecture Insights

- **Graf = plan wykonania w domenie kulinarnej:** materiał/stan na węźle, transformacja na krawędzi — to jest „recipe execution graph” w tym repo, nie generic workflow engine.
- **Jedno źródło prawdy + derive:** unika dual-write inventarzy; UI inventarzy powinno czytać pola DTO, nie reimplementować reguł (chyba że celowo współdzieli ten sam pure helper).
- **SSR-first:** detail page powinna powtórzyć wzorzec feed (server fetch + Astro present), a island dodać dopiero pod interakcję.
- **Skalowalność modelu:** free-form tools/skills i brak walidacji DAG w DB są OK dla seed catalog; UGC / skill pathways są non-goals MVP i mogą później wymusić normalizację — nie blokują S-03.

## Historical Context (from prior changes)

- `context/archive/2026-10-05-recipe-graph-seed/` — F-01 zaimplementował kontrakt danych **bez** research/frame; plan z roadmap + PRD. Decyzje modelowe dla S-03 są **odziedziczone**, nie do ponownego otwierania bez nowej zmiany.
- `context/archive/2026-10-17-recipe-feed/` — feed + linki do detail; **carry-over:** gate `/recipes` przy S-03.
- `context/changes/recipe-graph-detail/change.md` — stub `status: new`; brak wcześniejszego research/plan przed tym dokumentem.

## Related Research

- Brak innych `research.md` pod `context/changes/**/` ani `context/archive/**/` w inspected zakresie (F-01 i feed nie miały artefaktu research).

## Open Questions

1. **Preferencja UI użytkownika dla S-03:** flow-document (P1) vs SVG DAG (P2) vs od razu biblioteka (P4)? Research rekomenduje P1/P2; to decyzja produktowa / UX przed `/10x-plan`.
2. **IA layoutu na mobile:** graf nad inventarzami vs inventarze (readiness) najpierw, potem graf? PRD mówi „graph primary… inventories alongside” ([context/foundation/prd.md:89](context/foundation/prd.md)) — na wąskim viewport „alongside” wymaga wyboru stack order (nie rozstrzygnięte w archive).
3. **Czy pokazywać amount na węzłach ingredient w grafie?** PRD dopuszcza ich brak na grafie; lista zawsze ma quantities — decyzja wizualna.
4. **Czy egzekwować DAG w DB/serwisie?** Obecnie nie; dla seeda wystarczy. Otwarte tylko jeśli kiedyś wejdzie authoring.
