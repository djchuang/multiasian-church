import { getCollection, type CollectionEntry } from "astro:content";
import site from "../data/site.json";

export const SITE = {
  title: "MultiAsian.Church",
  tagline: site.tagline,
  author: "DJ Chuang",
  email: "djchuang@multiasian.church",
};

export const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// A new entry made in the editor may have no permalink; its file name is its address then
export const urlOf = (e: CollectionEntry<"posts"> | CollectionEntry<"pages">) => e.data.permalink || `/${e.id}/`;

export async function publishedPosts() {
  const posts = await getCollection("posts", (p) => !p.data.draft);
  return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export const formatDate = (d: Date) =>
  d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
