import type { APIRoute } from "astro";
import { createClient } from "@/lib/supabase";
import { TERMS_VERSION } from "@/lib/terms";

export const prerender = false;

const PENDING_TERMS_COOKIE = "pending_terms_version";

export const GET: APIRoute = async (context) => {
  const code = context.url.searchParams.get("code");
  if (!code) {
    return context.redirect(`/auth/signin?error=${encodeURIComponent("Missing authentication code")}`);
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(`/auth/signin?error=${encodeURIComponent("Supabase is not configured")}`);
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    return context.redirect(`/auth/signin?error=${encodeURIComponent(error.message)}`);
  }

  const user = data.user;
  const pendingTerms = context.cookies.get(PENDING_TERMS_COOKIE)?.value;

  if (pendingTerms === TERMS_VERSION) {
    const now = new Date().toISOString();
    const { error: profileError } = await supabase.from("profiles").upsert(
      {
        user_id: user.id,
        terms_accepted_at: now,
        terms_version: TERMS_VERSION,
        updated_at: now,
      },
      { onConflict: "user_id" },
    );

    if (profileError) {
      return context.redirect(`/auth/signin?error=${encodeURIComponent(profileError.message)}`);
    }
  }

  // Consume pending-terms bridge cookie after a successful session exchange.
  context.cookies.delete(PENDING_TERMS_COOKIE, { path: "/" });

  return context.redirect("/");
};
