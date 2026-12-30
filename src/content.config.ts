import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const shared = {
  title: z.string(),
  date: z.coerce.date(),
  updated: z.string().optional(),
  permalink: z.string().optional(),
  draft: z.boolean().default(false),
  wpId: z.number().optional(),
  excerpt: z.string().optional(),
  image: z.string().optional(),
};

const posts = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/posts" }),
  schema: z.object({
    ...shared,
    categories: z.array(z.string()).default([]),
    tags: z.array(z.string()).default([]),
  }),
});

const pages = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/pages" }),
  schema: z.object({ ...shared, order: z.number().default(0) }),
});

export const collections = { posts, pages };
