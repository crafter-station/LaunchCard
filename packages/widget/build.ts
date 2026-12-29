import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const BUDGET_GZIP_BYTES = 20 * 1024;

function minifyCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{}:;,>~])\s*/g, "$1")
    .replace(/;}/g, "}")
    .trim();
}

const packageDir = import.meta.dir;
const repoRoot = resolve(packageDir, "../..");
const entryPoint = resolve(packageDir, "src/index.ts");
const outputFile = resolve(repoRoot, "public/v1.js");

await mkdir(dirname(outputFile), { recursive: true });

const result = await Bun.build({
  entrypoints: [entryPoint],
  outdir: dirname(outputFile),
  naming: "v1.js",
  target: "browser",
  format: "esm",
  minify: true,
  sourcemap: "none",
  plugins: [
    {
      name: "minify-css-text",
      setup(build) {
        build.onLoad({ filter: /\.css$/ }, async (args) => {
          const raw = await Bun.file(args.path).text();
          return {
            contents: minifyCss(raw),
            loader: "text",
          };
        });
      },
    },
  ],
});

if (!result.success) {
  for (const log of result.logs) {
    console.error(log);
  }
  process.exit(1);
}

const bytes = await Bun.file(outputFile).bytes();
const gzipped = Bun.gzipSync(bytes, { level: 9 });
const rawKb = (bytes.byteLength / 1024).toFixed(2);
const gzipKb = (gzipped.byteLength / 1024).toFixed(2);
const budgetPct = ((gzipped.byteLength / BUDGET_GZIP_BYTES) * 100).toFixed(1);

console.log(
  `Built public/v1.js: ${bytes.byteLength} B raw (${rawKb} KB) | ${gzipped.byteLength} B gzip (${gzipKb} KB, ${budgetPct}% of 20 KB budget)`,
);

if (gzipped.byteLength > BUDGET_GZIP_BYTES) {
  console.error(
    `Budget exceeded: ${gzipped.byteLength} B gzip > ${BUDGET_GZIP_BYTES} B limit.`,
  );
  process.exit(1);
}
