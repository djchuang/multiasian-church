import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

export default defineConfig({
  site: "https://multiasian.church",
  trailingSlash: "always",
  build: { format: "directory" },
  integrations: [sitemap()],
});
