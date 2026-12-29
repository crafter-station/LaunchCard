import react from "@astrojs/react";
import vercel from "@astrojs/vercel";
import { cacheVercel } from "@astrojs/vercel/cache";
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

// Public links are cached, so they must never depend on the request host.
function resolveSite() {
  const { VERCEL_ENV, VERCEL_URL } = process.env;
  if (VERCEL_ENV === "production") return "https://launchcard.muelle.run";
  return VERCEL_URL ? `https://${VERCEL_URL}` : "http://localhost:4330";
}

export default defineConfig({
  site: resolveSite(),
  output: "server",
  adapter: vercel({
    // Workspace code is already bundled; copying its symlink fails on Windows.
    excludeFiles: [
      "./node_modules/@launch-card/core",
      "./node_modules/@launch-card/widget",
    ],
  }),
  cache: { provider: cacheVercel() },
  integrations: [react()],
  vite: { plugins: [tailwindcss(), bundleServerDependencies] },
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
      GITHUB_CLIENT_ID: envField.string({
        context: "server",
        access: "secret",
      }),
      GITHUB_CLIENT_SECRET: envField.string({
        context: "server",
        access: "secret",
      }),
    },
  },
});
