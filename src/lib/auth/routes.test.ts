import { expect, test } from "bun:test";
import { isPublicPath } from "./routes";

test.each([
  "/login",
  "/api/health",
  "/api/internal/purge",
  "/api/v1/placements/key",
  "/go/key",
  "/card/key.png",
  "/agents/key/web.md",
])("%s is public", (path) => {
  expect(isPublicPath(path)).toBe(true);
});

test.each([
  "/",
  "/dashboard",
  "/launches",
  "/_actions/placements.remove",
  "/api/auth/callback/github",
  "/login/other",
  "/api/private",
  "/api/internal/other",
  "/gone",
])("%s requires a session", (path) => {
  expect(isPublicPath(path)).toBe(false);
});
