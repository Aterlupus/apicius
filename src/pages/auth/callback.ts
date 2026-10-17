import type { APIRoute } from "astro";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase";
import { hasAcceptedTerms, TERMS_VERSION } from "@/lib/terms";

export const prerender = false;

const PENDING_TERMS_COOKIE = "pending_terms_version";

async function persistTermsAndRedirect(
  context: Parameters<APIRoute>[0],
  supabase: SupabaseClient,
  userId: string,
): Promise<Response> {
  const pendingTerms = context.cookies.get(PENDING_TERMS_COOKIE)?.value;
  if (pendingTerms === TERMS_VERSION) {
    const now = new Date().toISOString();
    const { error: profileError } = await supabase.from("profiles").upsert(
      {
        user_id: userId,
        terms_accepted_at: now,
        terms_version: TERMS_VERSION,
        updated_at: now,
      },
      { onConflict: "user_id" },
    );

    if (profileError) {
      return context.redirect(`/auth/signin?error=${encodeURIComponent(profileError.message)}`);
    }

    context.cookies.delete(PENDING_TERMS_COOKIE, { path: "/" });
    return context.redirect("/feed");
  }

  // No pending acceptance from this request — avoid signed-in limbo without terms.
  context.cookies.delete(PENDING_TERMS_COOKIE, { path: "/" });

  const { data: profile } = await supabase.from("profiles").select("terms_version").eq("user_id", userId).maybeSingle();

  if (hasAcceptedTerms(profile)) {
    return context.redirect("/feed");
  }

  await supabase.auth.signOut();
  return context.redirect("/auth/signin?error=terms_required");
}

/** PKCE / Auth error redirects (legacy verify URL or OAuth-style errors). */
export const GET: APIRoute = async (context) => {
  const authError = context.url.searchParams.get("error_description") ?? context.url.searchParams.get("error");
  if (authError) {
    return context.redirect(`/auth/signin?error=${encodeURIComponent(authError.replace(/\+/g, " "))}`);
  }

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

  return persistTermsAndRedirect(context, supabase, data.user.id);
};

/** Confirm-page Continue button: consume token_hash only on intentional POST. */
export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();
  const tokenHash = form.get("token_hash");
  const token_hash = typeof tokenHash === "string" ? tokenHash : "";

  if (!token_hash) {
    return context.redirect(
      `/auth/signin?error=${encodeURIComponent("Missing sign-in token. Request a new magic link.")}`,
    );
  }

  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(`/auth/signin?error=${encodeURIComponent("Supabase is not configured")}`);
  }

  const { data, error } = await supabase.auth.verifyOtp({ token_hash, type: "magiclink" });
  if (error) {
    return context.redirect(`/auth/signin?error=${encodeURIComponent(error.message)}`);
  }

  const userId = data.user?.id;
  if (!userId) {
    return context.redirect(`/auth/signin?error=${encodeURIComponent("Sign-in failed")}`);
  }

  return persistTermsAndRedirect(context, supabase, userId);
};
