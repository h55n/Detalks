import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AUTH_PATH, SIGN_IN_PATH, authModeFromSearch } from "./auth-entry.ts";

const here = dirname(fileURLToPath(import.meta.url));
const pages = join(here, "..", "pages");

test("/auth opens in signup mode with no query", () => {
  assert.equal(authModeFromSearch(""), "signup");
});

test("?mode=login opens the auth screen in sign-in mode", () => {
  assert.equal(authModeFromSearch("?mode=login"), "login");
  assert.equal(authModeFromSearch("mode=login"), "login");
});

test("an unknown mode falls back to signup rather than failing", () => {
  assert.equal(authModeFromSearch("?mode=nonsense"), "signup");
});

test("the sign-in path is the auth path in login mode", () => {
  assert.equal(SIGN_IN_PATH.startsWith(AUTH_PATH), true);
  assert.equal(authModeFromSearch(SIGN_IN_PATH.slice(AUTH_PATH.length)), "login");
});

test("every 'I already have an account' / 'Sign in instead' entry point uses the sign-in path", () => {
  for (const page of ["Splash.tsx", "Onboarding3.tsx"]) {
    const source = readFileSync(join(pages, page), "utf8");
    assert.match(source, /SIGN_IN_PATH/, `${page} must link to SIGN_IN_PATH`);
  }
});

test("the auth screen reads its opening mode from the URL", () => {
  const source = readFileSync(join(pages, "Auth.tsx"), "utf8");
  assert.match(source, /authModeFromSearch/, "Auth.tsx must derive its mode from the URL");
});
