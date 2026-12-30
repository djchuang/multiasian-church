// A YouTube, Spotify, SoundCloud, Facebook video or Airtable address alone on its own line
// becomes a player or table. Everything else in the Markdown is left as it is.
const attr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const box = (kind, src, title, extra = "") =>
  `<div class="embed ${kind}"><iframe src="${attr(src)}" title="${title}"${extra} loading="lazy" allowfullscreen></iframe></div>`;

export function embedFor(address) {
  let url;
  try { url = new URL(address); } catch { return; }
  if (!/^https?:$/.test(url.protocol)) return;
  const host = url.hostname.replace(/^(www|m)\./, "");
  const path = url.pathname;

  if (host === "youtube.com" || host === "youtu.be") {
    const id = (host === "youtu.be" ? path.slice(1) : url.searchParams.get("v") ?? path.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1]) ?? "";
    if (!/^[\w-]{11}$/.test(id)) return;
    const list = url.searchParams.get("list");
    return box("video", `https://www.youtube-nocookie.com/embed/${id}${list ? `?list=${encodeURIComponent(list)}` : ""}`, "YouTube video");
  }
  if (host === "open.spotify.com") {
    const m = path.match(/^\/(episode|show|track|album|playlist)\/(\w+)/);
    return m && box("audio", `https://open.spotify.com/embed/${m[1]}/${m[2]}`, `Spotify ${m[1]}`, ' height="152"');
  }
  if (host === "soundcloud.com" && path.split("/").filter(Boolean).length > 1) {
    return box("audio", `https://w.soundcloud.com/player/?url=https://soundcloud.com${path}`, "SoundCloud audio", ' height="166"');
  }
  if (host === "facebook.com" && /\/videos\/(?:[^/]+\/)?\d+\/?$/.test(path)) {
    return box("video", `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(`https://www.facebook.com${path}`)}&show_text=false`, "Facebook video");
  }
  if (host === "airtable.com" && path.startsWith("/embed/")) {
    return box("table", url.href, "Airtable list", ' height="533"');
  }
}

export default function remarkEmbeds() {
  return (tree) => {
    for (const node of tree.children) {
      const link = node.type === "paragraph" && node.children.length === 1 && node.children[0];
      if (!link || link.type !== "link") continue;
      // Only a bare address counts; a link with its own words stays a link
      if (link.children.length !== 1 || link.children[0].value !== link.url) continue;
      const value = embedFor(link.url);
      if (value) Object.assign(node, { type: "html", value, children: undefined });
    }
  };
}
