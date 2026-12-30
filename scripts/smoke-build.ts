import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const source = ".vercel/output/functions/_render.func";
const config = await Bun.file(`${source}/.vc-config.json`).json();
if (!config.runtime.startsWith("bun")) {
  throw new Error(`Expected a Bun runtime, received ${config.runtime}`);
}

// Fixed values keep real credentials from a local .env out of this check.
Object.assign(process.env, {
  DATABASE_URL: "postgresql://user:password@localhost.invalid/db",
  BETTER_AUTH_SECRET: "smoke-test-only-0123456789-abcdefghij",
  BETTER_AUTH_URL: "http://localhost",
  GOOGLE_CLIENT_ID: "smoke",
  GOOGLE_CLIENT_SECRET: "smoke",
  LAUNCHCARD_PURGE_SECRET: "smoke",
});

// Optional variables must stay optional in production.
delete process.env.GITHUB_CLIENT_ID;
delete process.env.GITHUB_CLIENT_SECRET;
delete process.env.GEMINI_API_KEY;
delete process.env.PUBLIC_CLERK_PUBLISHABLE_KEY;
delete process.env.CLERK_SECRET_KEY;

// Running outside the repository exposes modules missing from the bundle.
const directory = await mkdtemp(join(tmpdir(), "launch-card-smoke-"));
const failures: string[] = [];

for (const path of [
  "fonts/crafter-sans-500.woff2",
  "fonts/crafter-sans-text-400.woff2",
  "fonts/crafter-sans-text-600.woff2",
  "fonts/geist.woff2",
  "fonts/geist-mono.woff2",
  "brand/icon-dark.svg",
  "brand/icon-light.svg",
  "art/marble.webp",
]) {
  if (!(await Bun.file(`${source}/public/${path}`).exists())) {
    failures.push(path);
  }
}

try {
  await cp(source, directory, { recursive: true });
  const entry = await import(
    pathToFileURL(join(directory, config.handler)).href
  );

  const checks = [
    { path: "/login", status: 200, type: "text/html" },
    { path: "/", status: 302, location: "/login" },
    { path: "/team", status: 302, location: "/login" },
    { path: "/_actions/any", method: "POST", status: 401 },
    { path: "/api/internal/purge", method: "POST", status: 401 },
    { path: "/api/auth/ok", status: 200, type: "application/json" },
    { path: "/api/v1/placements/invalid", status: 404 },
    { path: "/card/invalid.png", status: 404 },
    { path: "/go/invalid", status: 404 },
    { path: "/probe/card.png", status: 200, type: "image/png" },
  ];

  for (const { path, method = "GET", status, type, location } of checks) {
    const response: Response = await entry.default.fetch(
      new Request(`http://localhost${path}`, {
        method,
        headers: { origin: "http://localhost" },
      }),
    );
    const contentType = response.headers.get("content-type") ?? "";
    const passed =
      response.status === status &&
      (!type || contentType.startsWith(type)) &&
      (!location || response.headers.get("location") === location);
    console.log(
      `${passed ? "ok  " : "FAIL"} ${method} ${path} ${response.status} ${contentType}`,
    );
    if (!passed) failures.push(path);
  }
} finally {
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}

process.exit(failures.length > 0 ? 1 : 0);
