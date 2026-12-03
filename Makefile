.PHONY: help sync lint check unit build ci smoke supabase-start supabase-stop supabase-env format all

# Optional: SUPABASE_URL / SUPABASE_KEY for build (from .env or env).
# Smoke: Docker + local Supabase; uses SERVICE_ROLE/SECRET from supabase status.

help:
	@printf '%s\n' \
		'make sync             — astro sync' \
		'make lint             — eslint' \
		'make check            — astro check' \
		'make unit             — unit tests' \
		'make build            — production build' \
		'make ci               — sync + lint + check + unit + build (CI job)' \
		'make smoke            — local supabase + build + preview + smoke' \
		'make all              — ci + smoke' \
		'make format           — prettier write' \
		'make supabase-start   — start local stack (smoke excludes)' \
		'make supabase-stop    — stop local stack' \
		'make supabase-env     — write supabase.env from status'

sync:
	npx astro sync

lint:
	npm run lint

check:
	npx astro check

unit:
	npm run test:unit

build:
	npm run build

format:
	npm run format

ci: sync lint check unit build

supabase-start:
	npx supabase start -x studio,imgproxy,edge-runtime,logflare,vector,realtime,storage-api,postgres-meta,supavisor

supabase-stop:
	npx supabase stop --no-backup

supabase-env:
	npx supabase status -o env | grep -E '^(API_URL|ANON_KEY|SERVICE_ROLE_KEY|SECRET_KEY)=' > supabase.env

smoke: supabase-start supabase-env
	set -e; \
	. ./supabase.env; \
	printf 'SUPABASE_URL=%s\nSUPABASE_KEY=%s\n' "$$API_URL" "$$ANON_KEY" > .env; \
	cp .env .dev.vars; \
	npm run build; \
	npm run preview -- --port 4321 & \
	pid=$$!; \
	trap 'kill $$pid 2>/dev/null; $(MAKE) supabase-stop' EXIT; \
	for i in $$(seq 1 60); do curl -sf -o /dev/null http://localhost:4321/ && break; sleep 1; done; \
	SUPABASE_URL="$${SUPABASE_URL:-$$API_URL}" \
	SUPABASE_SECRET_KEY="$${SERVICE_ROLE_KEY:-$$SECRET_KEY}" \
	BASE_URL=http://localhost:4321 npm run smoke

all: ci smoke
