export const TERMS_VERSION = "1";

export function hasAcceptedTerms(profile: { terms_version: string | null } | null | undefined): boolean {
  return profile?.terms_version === TERMS_VERSION;
}
