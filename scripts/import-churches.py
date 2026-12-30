#!/usr/bin/env python3
"""Turn the church spreadsheet into src/data/churches.json for /directory/.

In Google Sheets: File > Download > Comma-separated values. Then:
    python3 scripts/import-churches.py path/to/church-data.csv

This repo is public, so only the columns in the output below are kept. Phone, Email,
Flag, Source / Notes, "Pastor (found)" and Region (mostly working notes) stay in the sheet.
"""
import csv
import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "src/data/churches.json"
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
        "pastor": re.sub(r"^Pastor ", "", clean(row["Pastor"])),
    }


def main(path):
    with open(path, encoding="utf-8-sig", newline="") as f:
        rows = [convert(r) for r in csv.DictReader(f) if clean(r["Church Name"])]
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
    OUT.write_text("[\n" + ",\n".join("  " + json.dumps(c, ensure_ascii=False) for c in churches) + "\n]\n", encoding="utf-8")
    print(f"{len(rows)} rows -> {len(churches)} churches in {OUT}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
