// Writes public/geo/*.json: where US ZIP codes and US and Canadian cities are, for the Near box.
// Run it only to refresh that data, from the repository root with Node 22.18 or later:
//   npm install --no-save zipcodes-us@1.2.0 all-the-cities@3.1.0
//   node scripts/build-places.mjs
// Both packages repackage GeoNames data (geonames.org, CC BY 4.0), credited on /directory/.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { normalize } from "../src/lib/normalize.ts";

const OUT = "public/geo";
const PROVINCES = { "01": "AB", "02": "BC", "03": "MB", "04": "NB", "05": "NL", "07": "NS", "08": "ON", "09": "PE", 10: "QC", 11: "SK", 12: "YT", 13: "NT", 14: "NU" };
const round = (n) => Math.round(n * 1000) / 1000;

// One file per first character. Digits: { zip: [lat, lon, "City, ST"] }
// Letters: { normalized name: [[name, state, lat, lon, population], ...] }
const files = {};
const add = (key) => (files[key[0]] ??= {});

const cities = new Map(); // "name|ST" -> entry
for (const c of createRequire(import.meta.url)("all-the-cities")) {
  const state = c.country === "US" ? c.adminCode : c.country === "CA" ? PROVINCES[c.adminCode] : undefined;
  if (!state) continue;
  const name = c.name === "New York City" ? "New York" : c.name;
  const id = `${normalize(name)}|${state}`;
  const [lon, lat] = c.loc.coordinates;
  if ((cities.get(id)?.[4] ?? -1) < c.population) cities.set(id, [name, state, round(lat), round(lon), c.population]);
}

const byName = new Map(); // post office names, for places the city list lacks
for (const line of readFileSync("node_modules/zipcodes-us/data/US.txt", "utf8").split("\n")) {
  const [, zip, name, , state, , , , , lat, lon] = line.split("\t");
  if (!zip || !state || !Number(lat)) continue;
  add(zip)[zip] = [round(+lat), round(+lon), `${name}, ${state}`];
  const id = `${normalize(name)}|${state}`;
  if (!cities.has(id)) byName.set(id, [...(byName.get(id) ?? []), [name, state, +lat, +lon]]);
}
const mean = (list, i) => round(list.reduce((sum, z) => sum + z[i], 0) / list.length);
for (const [id, zips] of byName) cities.set(id, [zips[0][0], zips[0][1], mean(zips, 2), mean(zips, 3), 0]);

for (const [id, entry] of cities) {
  const key = id.split("|")[0];
  if (/^[a-z0-9]/.test(key)) (add(key)[key] ??= []).push(entry);
}
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const [name, data] of Object.entries(files)) {
  const sorted = Object.fromEntries(Object.entries(data).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(`${OUT}/${name}.json`, JSON.stringify(sorted) + "\n");
}
console.log(`${cities.size} cities in ${Object.keys(files).length} files`);
