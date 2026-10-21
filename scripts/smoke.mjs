// Smoke test: proves the built app, the Cloudflare adapter, and the Supabase
// magic-link + terms auth flow still work together (callback lands on /feed).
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

async function request(path, { method = "GET", form } = {}) {
  const response = await fetch(BASE_URL + path, {
    method,
    redirect: "manual",
    headers: {
      Cookie: cookieHeader(),
      Origin: BASE_URL,
      ...(form ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
    },
    body: form ? new URLSearchParams(form).toString() : undefined,
  });
  storeCookies(response);
  return {
    status: response.status,
    location: locationPath(response.headers.get("location") ?? ""),
  };
}

async function requestMagicLink() {
  return request("/api/auth/signin", {
    method: "POST",
    form: { email, terms: "on" },
  });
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

  return request("/auth/callback", {
    method: "POST",
    form: { token_hash: hashedToken, type: "magiclink" },
  });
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
    "magic-link request with terms → check-email",
    async () => {
      const actual = await requestMagicLink();
      if (!jar.has("pending_terms_version")) {
        return { ...actual, location: `${actual.location} (missing pending_terms_version cookie)` };
      }
      return actual;
    },
    { status: 302, location: "/auth/check-email" },
  ],
  ["admin generateLink + callback completes session", completeMagicLinkViaAdmin, { status: 302, location: "/feed" }],
  ["feed renders for signed-in user", () => request("/feed"), { status: 200 }],
  ["recipe detail renders for signed-in user", () => request("/recipes/scrambled-eggs"), { status: 200 }],
  ["dashboard renders for signed-in user", () => request("/dashboard"), { status: 200 }],
  ["signout clears session", () => request("/api/auth/signout", { method: "POST" }), { status: 302, location: "/" }],
  ["dashboard redirects after signout", () => request("/dashboard"), { status: 302, location: "/auth/signin" }],
  ["feed redirects after signout", () => request("/feed"), { status: 302, location: "/auth/signin" }],
];

let failed = 0;
for (const [name, run, expected] of steps) {
  const actual = await run();
  if (actual.error) {
    console.log(`FAIL  ${name}  -> generateLink/callback error: ${actual.error}`);
    failed++;
    continue;
  }
  const ok =
    actual.status === expected.status &&
    (expected.location === undefined || actual.location.startsWith(expected.location));
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}  -> ${actual.status} ${actual.location}`);
  if (!ok) {
    failed++;
    console.log(`      expected ${expected.status} ${expected.location ?? ""}`);
  }
}

console.log(failed ? `\n${failed} step(s) failed` : "\nAll smoke steps passed");
process.exit(failed ? 1 : 0);
