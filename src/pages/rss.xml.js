import rss from "@astrojs/rss";
import { publishedPosts, SITE } from "../lib/site";

export async function GET(context) {
  const posts = await publishedPosts();
  return rss({
    title: SITE.title,
    description: SITE.tagline,
    site: context.site,
    items: posts.map((p) => ({
      title: p.data.title,
      pubDate: p.data.date,
      description: p.data.excerpt,
      link: p.data.permalink,
    })),
  });
}
