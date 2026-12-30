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

// Public links are cached, so they must never depend on the request host.
function resolveSite() {
  const { VERCEL_ENV, VERCEL_URL, BETTER_AUTH_URL } = process.env;
  if (VERCEL_ENV === "production") {
    if (!BETTER_AUTH_URL) throw new Error("BETTER_AUTH_URL is required");
    return new URL(BETTER_AUTH_URL).origin;
  }
  return VERCEL_URL ? `https://${VERCEL_URL}` : "http://localhost:4330";
}

// Until both keys exist, the panel keeps its previous sign-in.
const hasClerkKeys = Boolean(
  process.env.PUBLIC_CLERK_PUBLISHABLE_KEY && process.env.CLERK_SECRET_KEY,
);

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
      BETTER_AUTH_SECRET: envField.string({
        context: "server",
        access: "secret",
      }),
      BETTER_AUTH_URL: envField.string({ context: "server", access: "secret" }),
      GOOGLE_CLIENT_ID: envField.string({
        context: "server",
        access: "secret",
      }),
      GOOGLE_CLIENT_SECRET: envField.string({
        context: "server",
        access: "secret",
      }),
      GEMINI_API_KEY: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      LAUNCHCARD_PURGE_SECRET: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      GITHUB_CLIENT_ID: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
      GITHUB_CLIENT_SECRET: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
    },
  },
});
