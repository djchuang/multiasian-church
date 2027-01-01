#!/usr/bin/env python3
"""Turn the church spreadsheet into src/data/churches.json for /directory/,
or with --immigrant, its "Asian-public" tab into src/data/immigrant-churches.json for /immigrant/.

.github/workflows/import-churches.yml runs both every day on the sheet's published tabs.
To run it by hand, download the tab as CSV, then:
    python3 scripts/import-churches.py [--immigrant] path/to/churches.csv

This repo is public, so only the columns in COLUMNS and IMMIGRANT_COLUMNS are read. Pastor (found), Phone, Email,
Flag and Notes are ignored even if the CSV has them.
"""
import csv
import json
import re
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "src/data"
COLUMNS = ["Church Name", "City", "State", "Website URL", "Year Started", "Region", "Pastor"]
IMMIGRANT_COLUMNS = ["Church Name", "City", "State", "Website URL", "Year Started", "Language", "Pastor"]
CITY = {"New York City": "New York"}
# The site stores two-letter codes, so states and provinces written out in the sheet are shortened
CODES = {name.lower(): code for code, name in re.findall(
    r'\b([A-Z]{2}): "([^"]+)"', (DATA.parent / "lib/directory.ts").read_text(encoding="utf-8"))} | {"qb": "QC"}


def clean(value):
    return re.sub(r"\s+", " ", value or "").strip()


def convert(row, immigrant=False):
    city, state = clean(row["City"]), clean(row["State"])
    if state.startswith("Canada"):  # the sheet puts "Burnaby, BC" in City
        city, _, province = city.partition(",")
        state = province.strip()
    state = CODES.get(state.lower(), state)
    url = clean(row["Website URL"])
    if url and not re.match(r"https?://", url):
        url = "http://" + url
    year = re.match(r"(\d{4})(?:\.0)?(\??)$", clean(row["Year Started"]))
    church = {
        "name": clean(row["Church Name"]),
        "city": CITY.get(city, city),
        "state": state,
        "url": url,
        "year": year[1] + year[2] if year else "",
        "region": "" if immigrant else clean(row["Region"]),
        "pastor": re.sub(r"(^|, )Pastor ", r"\1", clean(row["Pastor"])),
    }
    if immigrant:
        church["languages"] = ", ".join(filter(None, map(clean, row["Language"].split(","))))
    return church


def main(path, force=False, immigrant=False):
    out = DATA / ("immigrant-churches.json" if immigrant else "churches.json")
    columns = IMMIGRANT_COLUMNS if immigrant else COLUMNS
    with open(path, encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        missing = [c for c in columns if c not in (reader.fieldnames or [])]
        if missing:
            sys.exit(f"Not imported: the CSV has no column named {', '.join(missing)}.")
        rows = [convert(r, immigrant) for r in reader if clean(r["Church Name"])]
    if immigrant:  # a row with no place is a note or a link, not a church
        for row in rows:
            if not row["city"]:
                print(f"Skipped, no city: {row['name']}")
        rows = [r for r in rows if r["city"]]
    merged = {}
    for row in rows:  # the sheet lists some churches twice; fill blanks from the second copy
        key = (row["name"].lower(), row["city"].lower(), row["state"])
        kept = merged.setdefault(key, row)
        for field, value in row.items():
            if not kept[field]:
                kept[field] = value
            elif value and value != kept[field]:
                print(f"Differs, kept first: {row['name']} {field}: {kept[field]!r} / {value!r}")
    churches = sorted(merged.values(), key=lambda c: (c["name"].lower(), c["state"], c["city"]))
    before = len(json.loads(out.read_text(encoding="utf-8"))) if out.exists() else 0
    if len(churches) < before * 0.8 and not force:
        sys.exit(f"Not imported: the list would drop from {before} to {len(churches)} churches. "
                 "If that is right, run again with --force.")
    out.write_text("[\n" + ",\n".join("  " + json.dumps(c, ensure_ascii=False) for c in churches) + "\n]\n", encoding="utf-8")
    print(f"{len(rows)} rows -> {len(churches)} churches in {out}")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a not in ("--force", "--immigrant")]
    if len(args) != 1:
        sys.exit(__doc__)
    main(args[0], force="--force" in sys.argv, immigrant="--immigrant" in sys.argv)
