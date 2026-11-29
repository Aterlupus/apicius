import type { APIRoute } from "astro";
import { z } from "zod";
import { createClient } from "@/lib/supabase";
import { TERMS_VERSION } from "@/lib/terms";

export const prerender = false;

const PENDING_TERMS_COOKIE = "pending_terms_version";
const PENDING_TERMS_MAX_AGE_SEC = 60 * 60; // 1 hour — short-lived bridge to callback

const signInSchema = z.object({
  email: z.email().trim(),
  // HTML checkbox posts "on" when checked; accept a few common truthy form values.
  terms: z.enum(["on", "true", "1"]),
});

function formString(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

function signInErrorRedirect(email: string, message: string) {
  const params = new URLSearchParams({ error: message });
  if (email) params.set("email", email);
  return `/auth/signin?${params.toString()}`;
}

export const POST: APIRoute = async (context) => {
  const form = await context.request.formData();
  const rawEmail = formString(form, "email");
  const parsed = signInSchema.safeParse({
    email: rawEmail,
    terms: formString(form, "terms"),
  });

  if (!parsed.success) {
    const emailRejected = parsed.error.issues.some((issue) => issue.path[0] === "email");
    const message = emailRejected
      ? (parsed.error.issues.find((issue) => issue.path[0] === "email")?.message ?? "Invalid email")
      : "You must accept the terms of service";
    return context.redirect(signInErrorRedirect(rawEmail, message));
  }

  const { email } = parsed.data;
  const supabase = createClient(context.request.headers, context.cookies);
  if (!supabase) {
    return context.redirect(signInErrorRedirect(email, "Supabase is not configured"));
  }

  // Confirm page (not /auth/v1/verify): token is consumed only after the user clicks Continue.
  // Hosted default templates still hit /auth/v1/verify first, then redirect here with ?code=
  // (PKCE) — confirm.astro forwards that to /auth/callback.
  const emailRedirectTo = new URL("/auth/confirm", context.url.origin).href;
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo,
      shouldCreateUser: true,
    },
  });

  if (error) {
    return context.redirect(signInErrorRedirect(email, error.message));
  }

  context.cookies.set(PENDING_TERMS_COOKIE, TERMS_VERSION, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: PENDING_TERMS_MAX_AGE_SEC,
    secure: context.url.protocol === "https:",
  });

  return context.redirect("/auth/check-email");
};
