import type { APIRoute } from "astro";

export const prerender = false;

/** Legacy password-signup URL — send visitors to magic-link sign-in. */
export const GET: APIRoute = () =>
  new Response(null, {
    status: 302,
    headers: { Location: "/auth/signin" },
  });
