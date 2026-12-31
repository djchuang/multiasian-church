// Search rules for /directory/ and /immigrant/. Used at build time and in the browser.
import areas from "../data/areas.json";
import { normalize } from "./normalize";

export interface Church { name: string; city: string; state: string; url: string; year: string; region: string; pastor: string; languages?: string; }

export const US: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut",
  DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska",
  NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina",
  ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island",
  SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
  WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};
export const CANADA: Record<string, string> = {
  AB: "Alberta", BC: "British Columbia", MB: "Manitoba", NB: "New Brunswick", NL: "Newfoundland and Labrador",
  NS: "Nova Scotia", ON: "Ontario", PE: "Prince Edward Island", QC: "Quebec", SK: "Saskatchewan",
};
export const stateName = (code: string) => US[code] ?? CANADA[code] ?? code;
export const areaNames = areas.map((a) => a.name);

// Common short forms, rewritten to a city the list uses
const NICKNAMES: Record<string, string> = {
  la: "los angeles", sf: "san francisco", nyc: "new york, ny", "new york city": "new york, ny", manhattan: "new york, ny",
  dc: "washington, dc", "washington dc": "washington, dc", philly: "philadelphia",
};

const words = (s: string) => normalize(s).split(/[ ,]+/).filter(Boolean);
const startsAWord = (hay: string[], token: string) => hay.some((w) => w.startsWith(token));

const inArea = (area: (typeof areas)[number], c: Church) =>
  ((area.cities as Record<string, string[] | undefined>)[c.state] ?? []).includes(c.city);

const findArea = (q: string) => areas.find((a) => [a.name, ...a.aliases].some((n) => normalize(n) === q));

/** Trims a location down to what the rules below and places.ts compare. */
export function cleanLocation(query: string) {
  const q = normalize(query).replace(/,? (usa|us|united states)$/, "");
  return Object.hasOwn(NICKNAMES, q) ? NICKNAMES[q] : q;
}

/** True for a state, province, named area or Canada: these list everything inside instead of measuring distance. */
export const isRegion = (q: string) =>
  q === "canada" || !!findArea(q) || [...Object.entries(US), ...Object.entries(CANADA)]
    .some(([code, name]) => q === code.toLowerCase() || q === normalize(name));

/** Returns a test for the location box: a city, a state or province, "City, ST", an area, or Canada. */
export function locationTest(query: string): (c: Church) => boolean {
  const q = cleanLocation(query);
  if (!q) return () => true;
  if (q === "canada") return (c) => c.state in CANADA;
  const area = findArea(q);
  if (area) return (c) => inArea(area, c);

  const isState = (text: string, c: Church) => text === c.state.toLowerCase() || text === normalize(stateName(c.state));
  const isCode = (text: string) => text.toUpperCase() in US || text.toUpperCase() in CANADA;
  if (isCode(q)) return (c) => isState(q, c);

  const [cityPart, statePart] = q.split(", ");
  if (statePart) {
    return (c) => normalize(c.city).startsWith(cityPart) &&
      (isCode(statePart) ? isState(statePart, c)
        : normalize(stateName(c.state)).startsWith(statePart) || (c.state in CANADA && "canada".startsWith(statePart)));
  }
  // "irvine ca" typed without the comma
  const tail = q.match(/^(.+) ([a-z]{2})$/);
  if (tail && isCode(tail[2])) return (c) => normalize(c.city).startsWith(tail[1]) && isState(tail[2], c);
  const tokens = words(q);
  return (c) => {
    const hay = words(`${c.city} ${stateName(c.state)} ${c.state in CANADA ? "Canada" : ""}`);
    return tokens.every((t) => startsAWord(hay, t));
  };
}

// normalize() keeps only Latin letters, so names in Chinese, Korean and so on are matched as typed, anywhere in the name
const otherScripts = (s: string) => s.normalize("NFC").match(/(?:(?!\p{Script=Latin})\p{L})+/gu) ?? [];

/** 0 = no match; higher = better. Every word must start a word in the name, pastor, languages, region, place or web address. */
export function keywordScore(query: string, c: Church): number {
  const tokens = words(query);
  const other = otherScripts(query);
  if (!other.every((t) => c.name.normalize("NFC").includes(t))) return 0;
  if (!tokens.length) return other.length ? 2 : 1;
  const name = words(c.name);
  const all = [...name, ...words(`${c.pastor} ${c.languages ?? ""} ${c.region} ${c.city} ${stateName(c.state)} ${c.state}`), ...words(c.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\./g, " "))];
  // "new life" also finds "NewLife"
  if (tokens.length > 1 && startsAWord(name, tokens.join(""))) return 2;
  if (!tokens.every((t) => startsAWord(all, t))) return 0;
  if (name.join(" ").startsWith(tokens.join(" "))) return 3;
  return tokens.every((t) => startsAWord(name, t)) ? 2 : 1;
}

/** The smallest area that holds every one of these churches, for the "see the whole area" link. */
export function areaAround(found: Church[], all: Church[]) {
  if (!found.length) return undefined;
  return areas
    .filter((a) => found.every((c) => inArea(a, c)))
    .map((a) => ({ name: a.name, count: all.filter((c) => inArea(a, c)).length }))
    .filter((a) => a.count > found.length)
    .sort((a, b) => a.count - b.count)[0];
}
