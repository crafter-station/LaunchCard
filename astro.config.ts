import react from "@astrojs/react";
import vercel from "@astrojs/vercel";
import { cacheVercel } from "@astrojs/vercel/cache";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, envField } from "astro/config";

export default defineConfig({
  site: "https://launchcard.muelle.run",
  output: "server",
  adapter: vercel(),
  cache: { provider: cacheVercel() },
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    // The adapter traces "node" exports, but Bun resolves "bun" ones at runtime.
    // Bundling every non-native dependency avoids missing modules in production.
    ssr: { noExternal: true, external: ["@takumi-rs/core", "sharp"] },
  },
  env: {
    schema: {
      DATABASE_URL: envField.string({ context: "server", access: "secret" }),
    },
  },
});
