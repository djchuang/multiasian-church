"""Convert a WordPress WXR export into Markdown files for the Astro site.

Usage: python3 scripts/wp2md.py path/to/export.xml
Writes src/content/posts/*.md, src/content/pages/**/*.md,
src/data/nav.json and scripts/image-urls.txt.
"""
import html, json, re, sys, xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import urlparse
from markdownify import markdownify

NS = {
    "wp": "http://wordpress.org/export/1.2/",
    "content": "http://purl.org/rss/1.0/modules/content/",
    "excerpt": "http://wordpress.org/export/1.2/excerpt/",
    "dc": "http://purl.org/dc/elements/1.1/",
}
SITE = re.compile(r"https?://(?:www\.)?multiasian\.church", re.I)
ROOT = Path(__file__).resolve().parent.parent
BLOCK_TAGS = r"(?:p|div|ul|ol|li|h[1-6]|blockquote|table|figure|iframe|pre|hr|form|script|section)"


def text(el, tag):
    found = el.find(tag, NS)
    return (found.text or "") if found is not None else ""


def meta(item):
    return {m.find("wp:meta_key", NS).text: m.find("wp:meta_value", NS).text
            for m in item.findall("wp:postmeta", NS)}


def autop(s):
    """Rough port of WordPress wpautop for classic-editor posts without <p> tags."""
    if "<!-- wp:" in s:
        return s
    s = re.sub(r'<p style="padding-left[^"]*">(.*?)</p>', r"<blockquote><p>\1</p></blockquote>", s, flags=re.S)
    s = re.sub(rf"(</{BLOCK_TAGS}>)", r"\1\n\n", s, flags=re.I)
    s = re.sub(rf"(<{BLOCK_TAGS}[\s>])", r"\n\n\1", s, flags=re.I)
    out = []
    for chunk in re.split(r"\n\s*\n", s.replace("\r\n", "\n")):
        chunk = chunk.strip()
        if not chunk:
            continue
        if re.match(rf"<{BLOCK_TAGS}[\s>/]", chunk, re.I) or chunk.startswith("<!--"):
            out.append(chunk)
        else:
            out.append("<p>" + chunk.replace("\n", "<br>\n") + "</p>")
    return "\n\n".join(out)


def video_iframe(url):
    m = re.search(r"(?:youtu\.be/|v=)([\w-]{11})", url)
    if m:
        lst = re.search(r"list=([\w-]+)", url)
        src = f"https://www.youtube-nocookie.com/embed/{m.group(1)}" + (f"?list={lst.group(1)}" if lst else "")
        return f'<div class="embed video"><iframe src="{src}" title="YouTube video" loading="lazy" allowfullscreen></iframe></div>'
    m = re.search(r"open\.spotify\.com/episode/(\w+)", url)
    if m:
        return f'<div class="embed audio"><iframe src="https://open.spotify.com/embed/episode/{m.group(1)}" title="Spotify episode" height="152" loading="lazy"></iframe></div>'
    if "soundcloud.com" in url:
        return f'<div class="embed audio"><iframe src="https://w.soundcloud.com/player/?url={url}" title="SoundCloud audio" height="166" loading="lazy"></iframe></div>'
    return f'<p><a href="{url}">{url}</a></p>'


def convert(body, title):
    s = autop(body)
    # Gutenberg embeds -> iframes or links (the inner figure markup is dropped)
    def embed(m):
        url = json.loads(m.group(1)).get("url", "")
        return video_iframe(html.unescape(url))
    s = re.sub(r"<!-- wp:(?:core-)?embed[^ ]* (\{.*?\}) -->.*?<!-- /wp:(?:core-)?embed[^ ]* -->", embed, s, flags=re.S)
    # Query loops are rebuilt by the site templates
    s = re.sub(r"<!-- wp:query .*?<!-- /wp:query -->", "", s, flags=re.S)
    s = re.sub(r"<!-- /?wp:.*?-->", "", s, flags=re.S)
    # Shortcodes
    s = re.sub(r"\[contact-form[^\]]*\].*?\[/contact-form\]|\[contact-form[^\]]*\]",
               '<p class="notice">Email <a href="mailto:djchuang@multiasian.church">djchuang@multiasian.church</a>.</p>', s, flags=re.S)
    s = re.sub(r"\[gumroad[^\]]*\]", '<p><a class="button" href="https://gumroad.com/l/multiasian-church">Buy the eBook on Gumroad</a></p>', s)
    s = re.sub(r"\[/?(?:lgc_column|show_testimonials|ebook_thank_you|caption)[^\]]*\]", "", s)
    s = SITE.sub("", s)  # internal links become root-relative
    # Keep embeds and scripts as raw HTML through markdownify
    keep = []
    def stash(m):
        keep.append(m.group(0))
        return f"\n\nKEEPHTML{len(keep) - 1}X\n\n"
    s = re.sub(r'<div class="embed.*?</iframe></div>|<iframe.*?</iframe>|<script.*?</script>|<blockquote class="twitter-tweet".*?</blockquote>',
               stash, s, flags=re.S | re.I)
    md = markdownify(s, heading_style="ATX", bullets="-", escape_misc=False, escape_underscores=False)
    for n, raw in enumerate(keep):
        md = md.replace(f"KEEPHTML{n}X", raw)
    md = re.sub(r"[ \t]+\n", "\n", md.replace("\u00a0", " ")).replace("****", "**")
    return re.sub(r"\n{3,}", "\n\n", md).strip() + "\n"


def yaml_str(v):
    return json.dumps(v, ensure_ascii=False)


def main(xml_path):
    channel = ET.parse(xml_path).getroot().find("channel")
    items = channel.findall("item")
    by_id = {text(i, "wp:post_id"): i for i in items}
    attachments = {text(i, "wp:post_id"): text(i, "wp:attachment_url") for i in items if text(i, "wp:post_type") == "attachment"}
    image_urls = set(u for u in attachments.values() if u)
    for d in ("posts", "pages"):
        for f in (ROOT / "src/content" / d).glob("**/*.md"):
            f.unlink()
    counts = {}
    for i in items:
        ptype, status = text(i, "wp:post_type"), text(i, "wp:status")
        if ptype not in ("post", "page") or status not in ("publish", "draft"):
            continue
        title = html.unescape(i.find("title").text or "Untitled")
        body = text(i, "content:encoded")
        image_urls.update(re.findall(r'https?://(?:www\.)?multiasian\.church/wp-content/uploads/[^\s"\'<>)]+', body))
        link = i.find("link").text or ""
        path = urlparse(link).path.strip("/")
        if not path or "?" in link or re.fullmatch(r"\d+", path):
            path = text(i, "wp:post_name") or re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-") or f"untitled-{text(i, 'wp:post_id')}"
        if link.rstrip("/") == "https://multiasian.church":
            path = "home"
        m = meta(i)
        fm = {
            "title": title,
            "date": text(i, "wp:post_date_gmt").replace(" ", "T") + "Z" if not text(i, "wp:post_date_gmt").startswith("0000") else text(i, "wp:post_date").replace(" ", "T"),
            "updated": text(i, "wp:post_modified").replace(" ", "T"),
            "permalink": "/" if path == "home" else f"/{path}/",
            "draft": status != "publish",
            "wpId": int(text(i, "wp:post_id")),
        }
        if ptype == "page":
            fm["order"] = int(text(i, "wp:menu_order") or 0)
        cats = [html.unescape(c.text) for c in i.findall("category") if c.get("domain") == "category" and c.text]
        tags = [html.unescape(c.text) for c in i.findall("category") if c.get("domain") == "post_tag" and c.text]
        if cats: fm["categories"] = cats
        if tags: fm["tags"] = tags
        excerpt = text(i, "excerpt:encoded").strip()
        if excerpt: fm["excerpt"] = html.unescape(re.sub(r"<[^>]+>", "", excerpt))
        thumb = attachments.get(m.get("_thumbnail_id", ""))
        if thumb: fm["image"] = SITE.sub("", thumb)
        front = "---\n" + "".join(f"{k}: {yaml_str(v)}\n" for k, v in fm.items()) + "---\n\n"
        out = ROOT / "src/content" / (ptype + "s") / f"{path}.md"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(front + convert(body, title), encoding="utf-8")
        counts[(ptype, status)] = counts.get((ptype, status), 0) + 1

    # Main menu
    nav_items = [i for i in items if text(i, "wp:post_type") == "nav_menu_item"
                 and any(c.text == "main1" for c in i.findall("category"))]
    def resolve(i):
        m = meta(i)
        if m.get("_menu_item_type") == "custom":
            return {"label": i.find("title").text, "href": SITE.sub("", m["_menu_item_url"])}
        target = by_id[m["_menu_item_object_id"]]
        return {"label": html.unescape(i.find("title").text or target.find("title").text),
                "href": SITE.sub("", target.find("link").text)}
    nav_items.sort(key=lambda i: int(text(i, "wp:menu_order")))
    top, children = [], {}
    for i in nav_items:
        entry, parent = resolve(i), meta(i).get("_menu_item_menu_item_parent", "0")
        entry["id"] = text(i, "wp:post_id")
        (top.append(entry) if parent == "0" else children.setdefault(parent, []).append(entry))
    for e in top:
        e["children"] = [{"label": c["label"], "href": c["href"]} for c in children.get(e.pop("id"), [])]
    (ROOT / "src/data").mkdir(parents=True, exist_ok=True)
    (ROOT / "src/data/nav.json").write_text(json.dumps({"items": top}, indent=2, ensure_ascii=False) + "\n")
    (ROOT / "scripts/image-urls.txt").write_text("\n".join(sorted(u.replace("http://", "https://") for u in image_urls)) + "\n")
    print(counts, f"{len(image_urls)} image URLs")


if __name__ == "__main__":
    main(sys.argv[1])
