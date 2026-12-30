import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { readFileSync } from "node:fs";
import remarkEmbeds from "./src/plugins/remark-embeds.mjs";

// Redirects live in public/_redirects (one rule per line: source destination status).
// Cloudflare Pages reads that file directly. For hosts that can't (GitHub Pages),
// Astro turns each rule into a small HTML page that forwards the visitor.
const redirects = {};
for (const line of readFileSync("./public/_redirects", "utf8").split("\n")) {
  const [from, to] = line.trim().split(/\s+/);
  if (!from || from.startsWith("#") || !to) continue;
  const path = from.replace(/\/$/, "") || "/";
  redirects[path] = { status: 301, destination: to };
}

export default defineConfig({
  site: "https://multiasian.church",
  trailingSlash: "always",
  build: { format: "directory" },
  redirects,
  markdown: { remarkPlugins: [remarkEmbeds] },
  integrations: [sitemap({ filter: (page) => !Object.keys(redirects).some((r) => page === `https://multiasian.church${r}/`) })],
});
