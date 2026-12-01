"""Parse Scarlet/Violet spawn tables from Bulbapedia wikitext.

Input: a folder of raw wikitext, one .txt file per area page that uses Template:Catch/div/9
(made by the owner's pokeBiomeScraper.py, which reads Bulbapedia through the MediaWiki API).
The template-walking code is adapted from the owner's svBiomeCalibration.py.

Bulbapedia content is licensed CC BY-NC-SA 2.5. Anything derived from it (the spawn rows, the
habitat profiles) carries that licence and credit to Bulbapedia.

Entry format: {{Catch/entry9|dex|Name|type1=..|type2=..|Scarlet|Violet|land=yes|levels|weight|all=..|...}}
  positional: 1 dex (may carry a regional suffix, e.g. 0194-Paldea), 2 name, 3 Scarlet yes/no,
              4 Violet yes/no, 5 level range, 6 probability weight
  named:      form, terrain flags (land, overland, sky, watersurface, underwater),
              time weights (all, morning, day, evening, night; 0 = can't spawn then)

Probability weights are only comparable within one biome table in one area, so each row also
gets shareOfBiomePool = weight / sum of weights in that area's biome table.
"""
import re
from collections import Counter
from pathlib import Path

BIOMES = ["Prairie", "Forest", "Town", "Lake", "Riverside", "Ocean", "Beach", "Flower", "Ruins",
          "Rocky", "Cave", "Desert", "Mountain", "Mine", "Snowfield", "Swamp", "Underground",
          "Bamboo", "Olive", "Volcano", "Wasteland", "Chargestone", "Cave Water"]
CODE_OVERRIDES = {"Ca": "Cave", "Cs": "Chargestone", "Cw": "Cave Water"}
REGIONAL_TAGS = ["alola", "galar", "hisui", "paldea"]
TERRAIN_FLAGS = ["land", "overland", "sky", "watersurface", "underwater"]
TIMES = ["morning", "day", "evening", "night"]


def region_of(header):
    return {"kitakami": "Kitakami", "blueberry": "Terarium"}.get(header.strip().lower(), "Paldea")


def biome_from_code(code):
    if code in CODE_OVERRIDES:
        return CODE_OVERRIDES[code]
    hits = [b for b in BIOMES if b.lower().startswith(code.lower())]
    return hits[0] if len(hits) == 1 else None


def find_templates(text):
    pos = 0
    while (start := text.find("{{Catch/", pos)) >= 0:
        depth, j = 0, start
        while j < len(text):
            if text.startswith("{{", j):
                depth, j = depth + 1, j + 2
            elif text.startswith("}}", j):
                depth, j = depth - 1, j + 2
                if depth == 0:
                    break
            else:
                j += 1
        yield text[start + 2:j - 2]
        pos = j


def split_top_level(body):
    parts, depth, start, k = [], 0, 0, 0
    while k < len(body):
        pair = body[k:k + 2]
        if pair in ("{{", "[["):
            depth, k = depth + 1, k + 2
        elif pair in ("}}", "]]"):
            depth, k = depth - 1, k + 2
        else:
            if body[k] == "|" and depth == 0:
                parts.append(body[start:k])
                start = k + 1
            k += 1
    parts.append(body[start:])
    return parts


def _int(s):
    m = re.search(r"\d+", s or "")
    return int(m.group()) if m else None


def parse_folder(folder):
    """Return (rows, skipped Counter). One row per entry with a biome, dex and weight."""
    rows, skipped = [], Counter()
    for path in sorted(Path(folder).glob("*.txt")):
        area, code, header = path.stem, None, ""
        for body in find_templates(path.read_text(encoding="utf-8")):
            parts = split_top_level(body)
            kind, params = parts[0].strip(), parts[1:]
            if kind == "Catch/header/9":
                header = params[0].strip() if params else ""
            elif kind == "Catch/div/9":
                code = params[0].strip() if params else None
            elif kind == "Catch/entry9":
                named, positional = {}, []
                for p in params:
                    m = re.match(r"\s*([\w ]+?)\s*=(.*)", p, re.S)
                    if m:
                        named[m.group(1).strip()] = m.group(2).strip()
                    else:
                        positional.append(p.strip())
                weight = _int(positional[5]) if len(positional) > 5 else None
                dex_m = re.match(r"\d+", positional[0]) if positional else None
                biome = biome_from_code(code) if code else None
                if code is None or weight is None or not dex_m:
                    skipped["entries missing biome, dex or weight"] += 1
                    continue
                if biome is None:
                    skipped[f"unknown biome code {code}"] += 1
                    continue
                form_text = (positional[0] + " " + named.get("form", "")).lower()
                base = _int(named.get("all")) if named.get("all") else weight
                times = {t: (_int(named[t]) if t in named else base) for t in TIMES}
                rows.append(dict(
                    region=region_of(header), area=area, biome=biome,
                    dex=int(dex_m.group()), species=positional[1], form=named.get("form", ""),
                    regional=any(t in form_text for t in REGIONAL_TAGS),
                    scarlet=positional[2].lower() == "yes" if len(positional) > 2 else True,
                    violet=positional[3].lower() == "yes" if len(positional) > 3 else True,
                    levels=positional[4] if len(positional) > 4 else "",
                    weight=weight,
                    timeRestricted=any(t in named for t in TIMES),
                    **{f"w_{t}": times[t] or 0 for t in TIMES},
                    **{f"t_{f}": named.get(f, "").lower() == "yes" for f in TERRAIN_FLAGS},
                ))
    pools = Counter()
    for r in rows:
        pools[(r["area"], r["biome"])] += r["weight"]
    for r in rows:
        r["shareOfBiomePool"] = r["weight"] / pools[(r["area"], r["biome"])]
    return rows, skipped


if __name__ == "__main__":
    import sys, csv
    rows, skipped = parse_folder(sys.argv[1])
    print(f"{len(rows)} rows, {len({r['dex'] for r in rows})} species; skipped: {dict(skipped)}")
    if len(sys.argv) > 2:
        with open(sys.argv[2], "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0]))
            w.writeheader()
            w.writerows(rows)
