import react from "@astrojs/react";
import vercel from "@astrojs/vercel";
import { cacheVercel } from "@astrojs/vercel/cache";
import clerk from "@clerk/astro";
import { esES } from "@clerk/localizations";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, envField } from "astro/config";

// The adapter traces "node" exports, but Bun resolves "bun" ones at runtime.
// Bundling every non-native dependency avoids missing modules in production.
const bundleServerDependencies = {
  name: "bundle-server-dependencies",
  apply: "build" as const,
  config: () => ({
    ssr: { noExternal: true as const, external: ["@takumi-rs/core", "sharp"] },
  }),
};

// The panel preview reuses the widget, which imports its CSS as plain text.
const widgetCssAsText = {
  name: "widget-css-as-text",
  enforce: "pre" as const,
  transform(code: string, id: string) {
    if (!id.replaceAll("\\", "/").includes("packages/widget/src/styles.ts")) {
      return null;
    }
    return code.replace(
      /"\.\/styles\.css" with \{ type: "text" \}/,
      '"./styles.css?raw"',
    );
  },
};

const { VERCEL_ENV, VERCEL_URL } = process.env;

const hasClerkKeys = Boolean(
  process.env.PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);
if (VERCEL_ENV === "production" && !hasClerkKeys) {
  throw new Error("Without both Clerk keys nobody could open the panel");
}

// Public links are cached, so they must never depend on the request host.
function resolveSite() {
  if (VERCEL_ENV === "production") return "https://launchcard.crafter.run";
  return VERCEL_URL ? `https://${VERCEL_URL}` : "http://localhost:4330";
}

export default defineConfig({
  site: resolveSite(),
  output: "server",
  adapter: vercel({
    includeFiles: [
      "./public/fonts/crafter-sans-500.woff2",
      "./public/fonts/crafter-sans-text-400.woff2",
      "./public/fonts/crafter-sans-text-600.woff2",
      "./public/fonts/geist.woff2",
      "./public/fonts/geist-mono.woff2",
      "./public/art/marble.webp",
      "./public/brand/icon-dark.svg",
      "./public/brand/icon-light.svg",
    ],
    // Workspace code is already bundled; copying its symlink fails on Windows.
    excludeFiles: [
      "./node_modules/@launch-card/core",
      "./node_modules/@launch-card/widget",
    ],
  }),
  cache: { provider: cacheVercel() },
  integrations: [
    react(),
    ...(hasClerkKeys ? [clerk({ localization: esES })] : []),
  ],
  vite: { plugins: [widgetCssAsText, tailwindcss(), bundleServerDependencies] },
  env: {
    schema: {
      DATABASE_URL: envField.string({ context: "server", access: "secret" }),
      LAUNCHCARD_PURGE_SECRET: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
    },
  },
});
