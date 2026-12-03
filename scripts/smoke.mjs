// Smoke test: proves the built app, the Cloudflare adapter, and the Supabase
// magic-link + terms auth flow still work together (callback lands on /feed).
//
// Dead-token callback negatives run first (explicit failure, no gated session).
// Risk #1 happy path then proves session without mailbox UI: OTP request
// (pending_terms_version) → Admin generateLink + POST /auth/callback → /feed
// with catalog body. Delivery ≠ session — never scrape Inbucket/Mailpit.
//
// After signed feed: pantry add (Eggs) → matched-feed markers → delete cleanup.
//
// Requires a live server and Admin credentials for generateLink (no mailbox):
//   SUPABASE_URL + SUPABASE_SECRET_KEY
// Fallbacks match `supabase status -o env`: API_URL, SERVICE_ROLE_KEY, SECRET_KEY.
//
//   BASE_URL=http://localhost:4321 npm run smoke

import { createClient } from "@supabase/supabase-js";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:4321";
const email = `smoke-${Date.now()}@example.com`;
const jar = new Map();
/** @type {string | null} */
let smokeUserId = null;
/** @type {number | null} */
let pantryEggsId = null;

const supabaseUrl = process.env.SUPABASE_URL ?? process.env.API_URL;
const supabaseSecret = process.env.SUPABASE_SECRET_KEY ?? process.env.SERVICE_ROLE_KEY ?? process.env.SECRET_KEY;

if (!supabaseUrl || !supabaseSecret) {
  console.error(
    "Missing Supabase Admin env for smoke.\n" +
      "Set SUPABASE_URL and SUPABASE_SECRET_KEY (service role).\n" +
      "Local: `npx supabase status -o env` → API_URL + SERVICE_ROLE_KEY (or SECRET_KEY).\n" +
      "Do not put the secret in .dev.vars / Workers env.schema.",
  );
  process.exit(1);
}

const admin = createClient(supabaseUrl, supabaseSecret, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function cookieHeader() {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function storeCookies(response) {
  for (const raw of response.headers.getSetCookie()) {
    const [pair, ...attrs] = raw.split(";");
    const [name, ...rest] = pair.split("=");
    const expired = attrs.some((a) => /max-age=0/i.test(a.trim()));
    if (expired) jar.delete(name.trim());
    else jar.set(name.trim(), rest.join("="));
  }
}

/** Normalize Location to pathname + search for assertions. */
function locationPath(location) {
  if (!location) return "";
  try {
    const url = new globalThis.URL(location, BASE_URL);
    return `${url.pathname}${url.search}`;
  } catch {
    return location;
  }
}

async function request(path, { method = "GET", form, readBody = false, headers = {} } = {}) {
  const response = await fetch(BASE_URL + path, {
    method,
    redirect: "manual",
    headers: {
      Cookie: cookieHeader(),
      Origin: BASE_URL,
      ...headers,
      ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  storeCookies(response);
  return {
    status: response.status,
    location: locationPath(response.headers.get("location") ?? ""),
    ...(readBody ? { body: await response.text() } : {}),
  };
}

async function requestMagicLink() {
  return request("/api/auth/signin", {
    method: "POST",
    form: { email, terms: "on" },
  });
}

async function resolveUserIdFromEmail() {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (error) return { id: null, error: error.message };
  const match = data?.users?.find((u) => u.email === email);
  return { id: match?.id ?? null, error: match ? null : `no auth user for ${email}` };
}

async function completeMagicLinkViaAdmin() {
  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
    options: { redirectTo: `${BASE_URL}/auth/confirm` },
  });

  if (error) {
    return { status: 0, location: "", error: error.message };
  }

  const hashedToken = data?.properties?.hashed_token;
  if (!hashedToken) {
    return { status: 0, location: "", error: "generateLink response missing properties.hashed_token" };
  }

  smokeUserId = data?.user?.id ?? null;
  if (!smokeUserId) {
    const lookup = await resolveUserIdFromEmail();
    if (!lookup.id) {
      return { status: 0, location: "", error: lookup.error ?? "could not resolve smoke user id" };
    }
    smokeUserId = lookup.id;
  }

  return request("/auth/callback", {
    method: "POST",
    form: { token_hash: hashedToken, type: "magiclink" },
  });
}

/** Delete profiles row so session cookies remain but ToS gate fails. */
async function stripProfileThenGetFeed() {
  if (!smokeUserId) {
    return { status: 0, location: "", error: "smoke user id missing for profile strip" };
  }

  const { error } = await admin.from("profiles").delete().eq("user_id", smokeUserId);
  if (error) {
    return { status: 0, location: "", error: `profile delete failed: ${error.message}` };
  }

  return request("/feed");
}

const steps = [
  ["home renders", () => request("/"), { status: 200 }],
  ["dashboard redirects anonymous user", () => request("/dashboard"), { status: 302, location: "/auth/signin" }],
  ["feed redirects anonymous user", () => request("/feed"), { status: 302, location: "/auth/signin" }],
  [
    "recipe detail redirects anonymous user",
    () => request("/recipes/scrambled-eggs"),
    { status: 302, location: "/auth/signin" },
  ],
  [
    "callback rejects empty token_hash",
    () =>
      request("/auth/callback", {
        method: "POST",
        form: { token_hash: "", type: "magiclink" },
      }),
    {
      status: 302,
      location: "/auth/signin?error=Missing%20sign-in%20token.%20Request%20a%20new%20magic%20link.",
    },
  ],
  ["feed still gated after empty token_hash", () => request("/feed"), { status: 302, location: "/auth/signin" }],
  [
    "callback rejects garbage token_hash",
    () =>
      request("/auth/callback", {
        method: "POST",
        form: { token_hash: "not-a-real-token", type: "magiclink" },
      }),
    { status: 302, location: "/auth/signin?error=" },
  ],
  ["feed still gated after garbage token_hash", () => request("/feed"), { status: 302, location: "/auth/signin" }],
  // Risk #1 happy path: session via Admin token (CI without mailbox), not email delivery.
  [
    "magic-link request with terms → check-email (pending_terms)",
    async () => {
      const actual = await requestMagicLink();
      if (!jar.has("pending_terms_version")) {
        return { ...actual, location: `${actual.location} (missing pending_terms_version cookie)` };
      }
      return actual;
    },
    { status: 302, location: "/auth/check-email" },
  ],
  [
    "admin generateLink + callback → /feed (session, no mailbox)",
    completeMagicLinkViaAdmin,
    { status: 302, location: "/feed" },
  ],
  [
    "signed feed 200 with catalog markers + load more",
    () => request("/feed", { readBody: true }),
    {
      status: 200,
      // First page is title-ordered; FEED_PAGE_SIZE=6 so load-more must show with 16 seeds.
      bodyIncludes: [
        'href="/recipes/avocado-toast"',
        'href="/recipes/garlic-butter-toast"',
        'data-feed-load-more="true"',
      ],
      bodyExcludes: ["Feed unavailable", "No recipes yet"],
    },
  ],
  [
    "feed load-more API page 2 returns later catalog slugs",
    () =>
      request("/api/feed/recipes?offset=6&limit=6", {
        readBody: true,
        headers: { Accept: "application/json" },
      }),
    {
      status: 200,
      bodyIncludes: ['"slug":"scrambled-eggs"', '"hasMore":true'],
    },
  ],
  // Pantry + matched feed (FR-008/009): form add → SSR first-page markers → full list via API.
  // Hand oracle with pantry=[Eggs]: scrambled-eggs missing 2 (Butter, Salt); garlic-butter-toast 3;
  // weeknight-pasta 5. First HTML page is only FEED_PAGE_SIZE cards after soft-sort.
  [
    "pantry add Eggs → redirect /feed",
    () =>
      request("/api/pantry/add", {
        method: "POST",
        form: { label: "Eggs" },
      }),
    { status: 302, location: "/feed" },
  ],
  [
    "matched feed first page shows top pantry match markers",
    async () => {
      const actual = await request("/feed", { readBody: true });
      if (typeof actual.body === "string") {
        const idMatch = actual.body.match(/name="id"\s+value="(\d+)"/);
        if (idMatch) pantryEggsId = Number(idMatch[1]);
      }
      return actual;
    },
    {
      status: 200,
      bodyIncludes: [
        'data-pantry-match="true"',
        'data-missing-count="2"',
        'data-missing-count="3"',
        "To buy (2)",
        "To buy (3)",
        "Salt",
        "Bread",
        'href="/recipes/scrambled-eggs"',
        'href="/recipes/garlic-butter-toast"',
        'data-feed-load-more="true"',
      ],
      bodyExcludes: ["Feed unavailable", "No recipes yet"],
    },
  ],
  [
    "matched feed API full page includes weeknight-pasta oracle",
    () =>
      request("/api/feed/recipes?offset=0&limit=50", {
        readBody: true,
        headers: { Accept: "application/json" },
      }),
    {
      status: 200,
      bodyIncludes: [
        '"slug":"weeknight-pasta"',
        '"slug":"scrambled-eggs"',
        '"missingCount":5',
        '"missingCount":2',
        "Spaghetti",
      ],
    },
  ],
  [
    "pantry delete Eggs cleanup → redirect /feed",
    async () => {
      if (pantryEggsId == null) {
        return { status: 0, location: "", error: "pantry item id not found in feed for cleanup" };
      }
      return request("/api/pantry/delete", {
        method: "POST",
        form: { id: String(pantryEggsId) },
      });
    },
    { status: 302, location: "/feed" },
  ],
  [
    "feed after pantry clear has no match markers",
    () => request("/feed", { readBody: true }),
    {
      status: 200,
      bodyIncludes: ['href="/recipes/'],
      bodyExcludes: ['data-pantry-match="true"', "To buy", "Nothing to buy"],
    },
  ],
  [
    "signed weeknight-pasta detail 200 with graph + inventory markers",
    () => request("/recipes/weeknight-pasta", { readBody: true }),
    {
      status: 200,
      bodyIncludes: [
        "Cooked pasta",
        "Tomato sauce",
        "Plated pasta",
        "Drain and add pasta",
        "Toss with sauce",
        "data-parallel-join",
        "data-join-cue",
        "Spaghetti",
        "Olive oil",
        "Garlic",
        "Canned tomatoes",
        "Salt",
        "pot",
        "colander",
        "saucepan",
        "wooden spoon",
        "knife",
        "tongs",
        "boil",
        "mince",
        "simmer",
        "combine",
      ],
      bodyExcludes: ["This recipe has no cooking stages yet."],
    },
  ],
  [
    "signed sunday-roast-plate detail 200 with nested parallel-join markers",
    () => request("/recipes/sunday-roast-plate", { readBody: true }),
    {
      status: 200,
      bodyIncludes: [
        "Mashed potatoes",
        "Plated roast",
        "Roasted beef",
        "Garlic broccoli",
        "Pan gravy",
        "Mash with garlic butter",
        "Carve the roast",
        "Nap with gravy",
        "data-parallel-join",
        "data-join-cue",
        "data-parallel-branch",
      ],
      bodyExcludes: ["This recipe has no cooking stages yet."],
    },
  ],
  ["dashboard renders for signed-in user", () => request("/dashboard"), { status: 200 }],
  [
    "feed requires terms when profile stripped",
    stripProfileThenGetFeed,
    { status: 302, location: "/auth/signin?error=terms_required" },
  ],
  ["signout clears session", () => request("/api/auth/signout", { method: "POST" }), { status: 302, location: "/" }],
  ["dashboard redirects after signout", () => request("/dashboard"), { status: 302, location: "/auth/signin" }],
  ["feed redirects after signout", () => request("/feed"), { status: 302, location: "/auth/signin" }],
];

function bodyMatches(actual, expected) {
  if (expected.bodyIncludes) {
    if (typeof actual.body !== "string") return false;
    if (!expected.bodyIncludes.every((s) => actual.body.includes(s))) return false;
  }
  if (expected.bodyExcludes) {
    if (typeof actual.body !== "string") return false;
    if (!expected.bodyExcludes.every((s) => !actual.body.includes(s))) return false;
  }
  return true;
}

function bodyFailDetail(actual, expected) {
  if (typeof actual.body !== "string") return " (body not read)";
  const parts = [];
  if (expected.bodyIncludes) {
    const missing = expected.bodyIncludes.filter((s) => !actual.body.includes(s));
    if (missing.length) parts.push(`missing ${missing.map((s) => JSON.stringify(s)).join(", ")}`);
  }
  if (expected.bodyExcludes) {
    const present = expected.bodyExcludes.filter((s) => actual.body.includes(s));
    if (present.length) parts.push(`forbidden ${present.map((s) => JSON.stringify(s)).join(", ")}`);
  }
  return parts.length ? ` (${parts.join("; ")})` : "";
}

let failed = 0;
for (const [name, run, expected] of steps) {
  const actual = await run();
  if (actual.error) {
    console.log(`FAIL  ${name}  -> error: ${actual.error}`);
    failed++;
    continue;
  }
  const statusOk = actual.status === expected.status;
  const locationOk = expected.location === undefined || actual.location.startsWith(expected.location);
  const bodyOk = bodyMatches(actual, expected);
  const ok = statusOk && locationOk && bodyOk;
  const detail = `${actual.status} ${actual.location}${ok || bodyOk ? "" : bodyFailDetail(actual, expected)}`;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  -> ${detail}`);
  if (!ok) {
    failed++;
    console.log(`      expected ${expected.status} ${expected.location ?? ""}`);
  }
}

console.log(failed ? `\n${failed} step(s) failed` : "\nAll smoke steps passed");
process.exit(failed ? 1 : 0);
