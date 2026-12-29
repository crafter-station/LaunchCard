import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const source = ".vercel/output/functions/_render.func";
const config = await Bun.file(`${source}/.vc-config.json`).json();
if (!config.runtime.startsWith("bun")) {
  throw new Error(`Expected a Bun runtime, received ${config.runtime}`);
}

process.env.DATABASE_URL ??= "postgresql://user:password@localhost.invalid/db";

// Running outside the repository exposes modules missing from the bundle.
const directory = await mkdtemp(join(tmpdir(), "launch-card-smoke-"));
const failures: string[] = [];

try {
  await cp(source, directory, { recursive: true });
  const entry = await import(
    pathToFileURL(join(directory, config.handler)).href
  );

  const request = (path: string): Promise<Response> =>
    entry.default.fetch(new Request(`http://localhost${path}`));

  const checks = [
    { path: "/", type: "text/html" },
    { path: "/probe/cache", type: "application/json" },
    { path: "/probe/card.png", type: "image/png" },
  ];

  for (const { path, type } of checks) {
    const response = await request(path);
    const body = await response.arrayBuffer();
    const contentType = response.headers.get("content-type") ?? "";
    const passed =
      response.status === 200 &&
      contentType.startsWith(type) &&
      body.byteLength > 0;
    console.log(
      `${passed ? "ok  " : "FAIL"} ${path} ${response.status} ${contentType} ${body.byteLength} B`,
    );
    if (!passed) failures.push(path);
  }
} finally {
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}

process.exit(failures.length > 0 ? 1 : 0);
