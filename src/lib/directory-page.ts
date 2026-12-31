// Runs the search on a page built with src/components/Directory.astro.
import { areaAround, keywordScore, locationTest, type Church } from "./directory";
import { findPlace, milesBetween, type GeoFile, type Place } from "./places";
import { logSearch, sourceOfVisit, type SearchSource } from "./search-log";

/** `data` must be the list the page was built from. `record` sends searches to the "search log" tab. */
export function startDirectory(data: Church[], { record = false } = {}) {
  const PAGE = 30;
  const RADII = [25, 50, 100]; // miles: look wider while fewer than 5 churches turn up
  const CLOSEST = 10; // how many to list when none are within the widest
  const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
  const form = $<HTMLFormElement>(".finder-bar");
  const find = form.elements.namedItem("find") as HTMLInputElement;
  const near = form.elements.namedItem("near") as HTMLInputElement;
  const list = $("#churches"), count = $("#count"), more = $("#more"), none = $("#none");
  const widen = $<HTMLAnchorElement>("#widen"), clear = $("#clear");
  // The list is built from the same file in the same order, so positions line up
  const rows = [...list.children] as HTMLElement[];
  const spots = rows.map((row) => {
    const [lat, lon] = (row.dataset.at ?? "").split(",").map(Number);
    return row.dataset.at ? { lat, lon } : undefined;
  });
  let found: number[] = [];
  let total = 0; // for the search log: matches, or with a place, matches nearby
  let shown = PAGE;

  const link = (f: string, n: string) => {
    const params = new URLSearchParams();
    if (f) params.set("find", f);
    if (n) params.set("near", n);
    return params.size ? `${location.pathname}?${params}` : location.pathname;
  };

  function draw() {
    list.replaceChildren(...found.slice(0, shown).map((i) => rows[i]));
    more.hidden = found.length <= shown;
  }

  const files: Record<string, Promise<GeoFile>> = {};
  const load = (first: string) => (files[first] ??= fetch(`/geo/${first}.json`).then((r) => {
    if (!r.ok) throw new Error(`${r.status}`);
    return r.json();
  }).catch((e) => {
    delete files[first]; // try again next time
    throw e;
  }));

  let latest = 0;
  async function search() {
    const turn = ++latest;
    const f = find.value.trim(), n = near.value.trim();
    // Without the location data, fall back to matching the city's name
    const place = n ? await findPlace(n, data, load).catch(() => undefined) : undefined;
    if (turn !== latest) return; // a newer search has started
    rows.forEach((row) => { row.querySelector(".miles")!.textContent = ""; });
    if (place) showNearest(f, place);
    else showMatches(f, n);
    shown = PAGE;
    draw();
    none.hidden = found.length > 0;
    clear.hidden = !f && !n;
  }

  const churches = (n: number) => `${n} ${n === 1 ? "church" : "churches"}`;

  function showNearest(f: string, place: Place) {
    const ranked = data
      .map((c, i) => ({ i, score: spots[i] ? keywordScore(f, c) : 0, miles: spots[i] ? milesBetween(place, spots[i]) : 0 }))
      .filter((r) => r.score)
      .sort((a, b) => a.miles - b.miles || b.score - a.score || a.i - b.i);
    const within = (radius: number) => ranked.filter((r) => r.miles <= radius);
    // A name search is happy with one match nearby
    const enough = RADII.find((r) => within(r).length >= (f ? 1 : 5));
    const widest = within(RADII.at(-1)!).length;
    const radius = enough ?? RADII.find((r) => within(r).length === widest)!;
    const listed = widest ? within(radius) : ranked.slice(0, CLOSEST);
    found = listed.map((r) => r.i);
    total = within(RADII[0]).length;
    for (const { i, miles } of listed) {
      if (miles >= 1) rows[i].querySelector(".miles")!.textContent = ` · about ${Math.round(miles).toLocaleString("en-US")} mi`;
    }
    const words = f ? ` for “${f}”` : "";
    count.textContent = widest || !found.length
      ? `${churches(found.length)}${words} within ${radius} miles of ${place.label}`
      : `${found.length === 1 ? "The closest church" : `The ${found.length} closest churches`}${words} to ${place.label}`;
    widen.hidden = true;
  }

  function showMatches(f: string, n: string) {
    const isNear = locationTest(n);
    const scored = data.map((c, i) => ({ i, score: isNear(c) ? keywordScore(f, c) : 0 })).filter((r) => r.score);
    found = scored.sort((a, b) => b.score - a.score || a.i - b.i).map((r) => r.i);
    total = found.length;
    count.textContent = `${churches(found.length)}${f ? ` for “${f}”` : ""}${n ? ` in “${n}”` : ""}`;
    const area = n ? areaAround(data.filter(isNear), data) : undefined;
    widen.hidden = !area;
    if (area) {
      widen.textContent = `Search all of ${area.name}`;
      widen.href = link(f, area.name);
    }
  }

  async function readUrl() {
    const params = new URLSearchParams(location.search);
    find.value = params.get("find") ?? "";
    near.value = params.get("near") ?? "";
    await search();
  }

  // Results update while typing, so a search is logged once typing stops, on submit, or on leaving the page
  let settle: number | undefined;
  function log(from: SearchSource) {
    if (!record) return;
    clearTimeout(settle);
    settle = undefined;
    logSearch({ find: find.value.trim(), near: near.value.trim(), results: total, from });
  }

  let timer: number | undefined;
  form.addEventListener("input", () => {
    clearTimeout(timer);
    timer = window.setTimeout(search, 150);
    clearTimeout(settle);
    settle = window.setTimeout(() => log("directory"), 3000);
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearTimeout(timer);
    clearTimeout(settle);
    settle = undefined;
    const url = link(find.value.trim(), near.value.trim());
    if (url !== location.pathname + location.search) history.pushState(null, "", url);
    (document.activeElement as HTMLElement | null)?.blur(); // closes the phone keyboard
    await search();
    log("directory");
  });
  more.addEventListener("click", () => {
    const next = shown;
    shown += PAGE;
    draw();
    list.children[next]?.querySelector("a")?.focus();
  });
  window.addEventListener("popstate", readUrl);
  window.addEventListener("pagehide", () => {
    if (settle) log("directory");
  });
  readUrl().then(() => log(sourceOfVisit()));
}
