#!/usr/bin/env python3
"""Turn the church spreadsheet into src/data/churches.json for /directory/.

.github/workflows/import-churches.yml runs this every day on the sheet's published tab.
To run it by hand, download the tab as CSV, then:
    python3 scripts/import-churches.py path/to/churches.csv

This repo is public, so only the columns in COLUMNS are read. Pastor (found), Phone, Email,
Flag and Source / Notes are ignored even if the CSV has them.
"""
import csv
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "src/data/churches.json"
COLUMNS = ["Church Name", "City", "State", "Website URL", "Year Started", "Region", "Pastor"]
CITY = {"New York City": "New York"}
PROVINCE = {"QB": "QC", "Ontario": "ON", "Quebec": "QC", "British Columbia": "BC", "Alberta": "AB"}


def clean(value):
    return re.sub(r"\s+", " ", value or "").strip()


def convert(row):
    city, state = clean(row["City"]), clean(row["State"])
    if state.startswith("Canada"):  # the sheet puts "Burnaby, BC" in City
        city, _, province = city.partition(",")
        province = province.strip()
        state = PROVINCE.get(province, province)
    url = clean(row["Website URL"])
    if url and not re.match(r"https?://", url):
        url = "http://" + url
    year = re.match(r"(\d{4})(?:\.0)?(\??)$", clean(row["Year Started"]))
    return {
        "name": clean(row["Church Name"]),
        "city": CITY.get(city, city),
        "state": state,
        "url": url,
        "year": year[1] + year[2] if year else "",
        "region": clean(row["Region"]),
        "pastor": re.sub(r"^Pastor ", "", clean(row["Pastor"])),
    }


def main(path, force=False):
    with open(path, encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        missing = [c for c in COLUMNS if c not in (reader.fieldnames or [])]
        if missing:
            sys.exit(f"Not imported: the CSV has no column named {', '.join(missing)}.")
        rows = [convert(r) for r in reader if clean(r["Church Name"])]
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
    before = len(json.loads(OUT.read_text(encoding="utf-8"))) if OUT.exists() else 0
    if len(churches) < before * 0.8 and not force:
        sys.exit(f"Not imported: the list would drop from {before} to {len(churches)} churches. "
                 "If that is right, run again with --force.")
    OUT.write_text("[\n" + ",\n".join("  " + json.dumps(c, ensure_ascii=False) for c in churches) + "\n]\n", encoding="utf-8")
    print(f"{len(rows)} rows -> {len(churches)} churches in {OUT}")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--force"]
    if len(args) != 1:
        sys.exit(__doc__)
    main(args[0], force="--force" in sys.argv)
