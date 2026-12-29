import { expect, test } from "bun:test";
import { isPublicPath } from "./routes";

test.each([
  "/login",
  "/api/health",
  "/api/auth/callback/github",
  "/api/v1/placements/key",
  "/go/key",
  "/card/key.png",
])("%s is public", (path) => {
  expect(isPublicPath(path)).toBe(true);
});

test.each([
  "/",
  "/dashboard",
  "/team",
  "/_actions/team.add",
  "/login/other",
  "/api/private",
  "/gone",
])("%s requires a session", (path) => {
  expect(isPublicPath(path)).toBe(false);
});
