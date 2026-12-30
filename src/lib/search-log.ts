// Records what people search for on /directory/ in the "search log" tab of the church spreadsheet.
// Only the search, the number of results and where it was made are sent; the script adds the time.
import { normalize } from "./directory";

// Web app address of scripts/search-log.gs, ending in /exec. Empty it to stop logging.
const ENDPOINT = "https://script.google.com/macros/s/AKfycbxZpD8yguJSNTtP7Sj7nd0MdYu1KNmQqKeyTjrnGlfr18MwZ2UAclxeMdE5fkwc5SbKpw/exec";

export type SearchSource = "home page" | "directory" | "link";
interface Search { find: string; near: string; results: number; from: SearchSource; }

const isPrivate = (text: string) => /\S@\S/.test(text) || text.replace(/\D/g, "").length >= 7;

// Each search counts once per visit, so reloads and the Back button don't add to it
function isRepeat(key: string) {
  try {
    const seen: string[] = JSON.parse(sessionStorage.getItem("searches") ?? "[]");
    if (seen.includes(key)) return true;
    sessionStorage.setItem("searches", JSON.stringify([...seen, key]));
  } catch { /* storage is blocked: count it */ }
  return false;
}

export function logSearch({ find, near, results, from }: Search) {
  if (!ENDPOINT || location.hostname !== new URL(import.meta.env.SITE).hostname) return; // live site only
  if (navigator.webdriver || /bot|crawl|spider/i.test(navigator.userAgent)) return;
  if (find.length + near.length < 2 || isPrivate(find) || isPrivate(near)) return;
  if (isRepeat(`${normalize(find)}|${normalize(near)}`)) return;
  // A plain-text body needs no CORS preflight; keepalive lets it finish after the page closes
  fetch(ENDPOINT, { method: "POST", mode: "no-cors", keepalive: true, body: JSON.stringify({ find, near, results, from }) }).catch(() => {});
}

/** Where a search that came in the page address started. */
export function sourceOfVisit(): SearchSource {
  try {
    const from = new URL(document.referrer);
    if (from.origin === location.origin && from.pathname === "/") return "home page";
  } catch { /* no referrer */ }
  return "link";
}
