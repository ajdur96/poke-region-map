"""Build data/tags.json from the trophic tags review workbook.

Reads data/source/trophic-tags-review.xlsx (sheet "Tags"). Where a reviewer
filled in a "Your role", "Your eats" or "Your day/night" cell, that value
replaces the original tag. Run from the repo root:

    python scripts/build_tags.py           # skips if data/tags.json exists
    python scripts/build_tags.py --force   # rebuilds anyway
"""
import json
import os
import re
import sys
from pathlib import Path

import openpyxl

repoRoot = Path(__file__).resolve().parent.parent
workbookPath = repoRoot / "data" / "source" / "trophic-tags-review.xlsx"
outputPath = repoRoot / "data" / "tags.json"

roleLevels = {
    "producer": 0, "herbivore": 0, "detritivore": 0, "energy": 0,
    "parasite": 0.5, "omnivore": 0.5,
    "mesopredator": 1, "predator": 2, "apex": 3,
}
habitatPattern = re.compile(r"([A-Za-z' -]+?) (\d+)%")



# Types: the review sheet leaves placeholders (e.g. "Ralts_Family_Type2") or blanks where a family's type changed with the
# Fairy type. Those fall back to the Forge's own profiles (encounters/profilesData.js), which carry the modern types that
# pokeemerald-expansion uses.
_profileTypes = None
def typesFor(dex, sheetTypes):
    global _profileTypes
    if sheetTypes and "_" not in str(sheetTypes):
        return sheetTypes
    if _profileTypes is None:
        import json as _json, re as _re
        here = os.path.dirname(os.path.abspath(__file__))
        src = open(os.path.join(here, "..", "..", "encounters", "profilesData.js"), encoding="utf-8").read()
        _profileTypes = {}
        for m in _re.finditer(r'"dex":(\d+),[^{}]*?"types":(\[[^\]]*\])', src):
            _profileTypes[int(m.group(1))] = "/".join(_json.loads(m.group(2)))
    return _profileTypes.get(int(dex), sheetTypes)

def cleanText(value):
    return None if value is None or str(value).strip() == "" else str(value).strip()


def splitEats(value):
    text = cleanText(value)
    if text is None or text == "-":
        return []
    return [part.strip() for part in text.split(",") if part.strip()]


def buildTags():
    if outputPath.exists() and "--force" not in sys.argv:
        print(f"{outputPath} already exists; pass --force to rebuild.")
        return

    sheet = openpyxl.load_workbook(workbookPath, data_only=True)["Tags"]
    header = [cell.value for cell in next(sheet.iter_rows(min_row=1, max_row=1))]
    col = {name: index for index, name in enumerate(header)}

    tags = []
    overrideCount = 0
    for row in sheet.iter_rows(min_row=2, values_only=True):
        if row[col["Dex"]] is None:
            continue
        role = cleanText(row[col["Your role"]]) or row[col["Role"]]
        eatsCell = row[col["Your eats"]] if cleanText(row[col["Your eats"]]) else row[col["Eats"]]
        dayNight = cleanText(row[col["Your day/night"]]) or row[col["Day/night"]]
        if any(cleanText(row[col[name]]) for name in ("Your role", "Your eats", "Your day/night")):
            overrideCount += 1
        if role not in roleLevels:
            print(f"Unknown role '{role}' for {row[col['Pokémon']]}; skipped.")
            continue
        labels = [[match[0].strip(), int(match[1]) / 100]
                  for match in habitatPattern.findall(row[col["Top habitat labels"]] or "")]
        tags.append({
            "d": row[col["Dex"]],
            "n": row[col["Pokémon"]],
            "t": typesFor(row[col["Dex"]], row[col["Types"]]),
            "role": role,
            "k": roleLevels[role],
            "as": row[col["Eaten as"]],
            "eats": splitEats(eatsCell),
            "dn": dayNight,
            "conf": row[col["Confidence"]],
            "labs": labels,
        })

    outputPath.write_text(json.dumps(tags, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(tags)} Pokémon to {outputPath} ({overrideCount} with reviewer overrides).")


if __name__ == "__main__":
    buildTags()
