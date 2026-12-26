/**
 * Where the sign-in entry points send people, and how the auth screen reads
 * which mode it should open in.
 *
 * Before this existed, "I already have an account" on the splash screen and
 * "Sign in instead" at the end of onboarding both linked to /auth, and /auth
 * always opened in signup mode. A returning user landed on "Let's set up your
 * space" and had to notice the small toggle at the bottom to get to sign-in.
 */

export const AUTH_PATH = "/auth";

/** Auth screen, opened straight in sign-in mode. */
export const SIGN_IN_PATH = "/auth?mode=login";

export type AuthMode = "signup" | "login";

/** Read the mode from a location search string, e.g. "?mode=login". */
export function authModeFromSearch(search: string): AuthMode {
  const params = new URLSearchParams(search.startsWith("?") ? search : `?${search}`);
  return params.get("mode") === "login" ? "login" : "signup";
}
