import { getCollection } from "astro:content";

export const SITE = {
  title: "MultiAsian.Church",
  tagline: "A future for Asian Americans in a multiethnic world",
  author: "DJ Chuang",
  email: "djchuang@multiasian.church",
};

export const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export async function publishedPosts() {
  const posts = await getCollection("posts", (p) => !p.data.draft);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export const formatDate = (d: Date) =>
  d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
