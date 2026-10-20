import { defineMiddleware } from "astro:middleware";
import { createClient } from "@/lib/supabase";
import { hasAcceptedTerms } from "@/lib/terms";

const PROTECTED_ROUTES = ["/dashboard", "/feed", "/recipes"];

export const onRequest = defineMiddleware(async (context, next) => {
  const supabase = createClient(context.request.headers, context.cookies);

  if (supabase) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    context.locals.user = user ?? null;
  } else {
    context.locals.user = null;
  }

  if (PROTECTED_ROUTES.some((route) => context.url.pathname.startsWith(route))) {
    if (!context.locals.user) {
      return context.redirect("/auth/signin");
    }

    if (!supabase) {
      return context.redirect("/auth/signin");
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("terms_version")
      .eq("user_id", context.locals.user.id)
      .maybeSingle();

    if (profileError) {
      return context.redirect("/auth/signin?error=profile_unavailable");
    }

    if (!hasAcceptedTerms(profile)) {
      return context.redirect("/auth/signin?error=terms_required");
    }
  }

  return next();
});
