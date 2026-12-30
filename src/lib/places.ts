// Works out where a typed city or ZIP code is, so /directory/ can sort churches by distance.
// The data is in public/geo/, one file per first letter or digit, so a search loads only one of them.
import extra from "../data/extra-places.json";
import { CANADA, US, cleanLocation, isRegion, stateName } from "./directory";
import { normalize } from "./normalize";

export type City = [name: string, state: string, lat: number, lon: number, population: number];
type Zip = [lat: number, lon: number, label: string];
export interface GeoFile { [key: string]: City[] | Zip }
export interface Place { lat: number; lon: number; label: string; }

/** Miles between two points. */
export function milesBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 7918 * Math.asin(Math.sqrt(h));
}

export const citiesNamed = (name: string, file: GeoFile): City[] => [
  ...(extra as City[]).filter((c) => normalize(c[0]) === name),
  ...(Object.hasOwn(file, name) ? (file[name] as City[]) : []),
];

/** Splits "irvine, ca", "irvine california" or "toronto, canada" into a city and a test for its state. */
function splitState(q: string): { city: string; fits: (state: string) => boolean; named: boolean } {
  for (const [code, name] of [...Object.entries(US), ...Object.entries(CANADA)]) {
    for (const end of [code.toLowerCase(), normalize(name)]) {
      const city = q.endsWith(` ${end}`) ? q.slice(0, -end.length - 1).replace(/,$/, "") : "";
      if (city) return { city, fits: (s) => s === code, named: true };
    }
  }
  const inCanada = q.match(/^(.+?),? canada$/);
  if (inCanada) return { city: inCanada[1], fits: (s) => s in CANADA, named: true };
  return { city: q, fits: () => true, named: false };
}

/**
 * Finds a city or ZIP code. Returns undefined for states and areas, and for text that isn't a known place;
 * those are matched by name instead (see locationTest).
 */
export async function findPlace(
  query: string,
  churches: { city: string; state: string }[],
  load: (first: string) => Promise<GeoFile>,
): Promise<Place | undefined> {
  const q = cleanLocation(query);
  if (!q || isRegion(q)) return undefined;

  const zip = q.match(/(?:^|[ ,])(\d{5})(?: \d{4})?$/)?.[1];
  if (zip) {
    const file = await load(zip[0]);
    if (!Object.hasOwn(file, zip)) return undefined;
    const [lat, lon, label] = file[zip] as Zip;
    return { lat, lon, label: `${zip} (${label})` };
  }

  const hasChurch = (c: City) => churches.some((x) => x.state === c[1] && normalize(x.city) === normalize(c[0]));
  const pick = async ({ city, fits, named }: ReturnType<typeof splitState>) => {
    if (!/^[a-z0-9]/.test(city)) return undefined;
    const options = citiesNamed(city, await load(city[0])).filter((c) => fits(c[1]));
    // Several places share a name: prefer one with a church in the list, then the largest
    const best = options.sort((a, b) => Number(hasChurch(b)) - Number(hasChurch(a)) || b[4] - a[4])[0];
    // "irvin" is more likely an unfinished "Irvine" than a hamlet of that name
    if (best && !named && !hasChurch(best) && best[4] < 10000 &&
      churches.some((c) => normalize(c.city).startsWith(city))) return undefined;
    return best;
  };
  const split = splitState(q);
  // "port washington" ends in a state's name but is a city
  const best = (await pick(split)) ?? (split.named ? await pick({ city: q, fits: () => true, named: false }) : undefined);
  return best && { lat: best[2], lon: best[3], label: `${best[0]}, ${best[1]}` };
}

/** Where a church's city is, from the same data. */
export function churchPlace(c: { city: string; state: string }, file: GeoFile): Place | undefined {
  const found = citiesNamed(normalize(c.city), file).find((x) => x[1] === c.state);
  return found && { lat: found[2], lon: found[3], label: `${c.city}, ${stateName(c.state)}` };
}
