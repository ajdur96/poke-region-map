"""Fetch the "Origin" section of each Gen 1–3 Pokémon's Bulbapedia page (profiles v1: real-animal crosswalk, step 1).

Run on your own computer (Bulbapedia can't be reached from Claude's workspace), the same way as pokeBiomeScraper.py:
    pip install requests
    python pokeOriginScraper.py
It writes one text file per species to originWikitext/ (e.g. 016_Pidgey.txt), skips files that already exist
(so you can stop and rerun it), and waits between requests to be polite to Bulbapedia. About 386 pages at two requests
each, roughly 25–30 minutes. When it finishes, zip the originWikitext folder and upload it to the chat.

Each file holds the wikitext of the page's "Origin" section (including "Name origin"). Claude reads these and picks
the real organisms; a later script looks them up in GBIF.
Bulbapedia content is CC BY-NC-SA 2.5 — credit Bulbapedia.
"""
import json, re, sys, time
from pathlib import Path
import requests

API = "https://bulbapedia.bulbagarden.net/w/api.php"
HEADERS = {"User-Agent": "PokeRegionForge-origin-crosswalk/1.0 (personal fan project; github.com/ajdur96/poke-region-map)"}
DELAY = 2.0          # seconds between requests
OUT = Path("originWikitext")

NAMES = ["Bulbasaur", "Ivysaur", "Venusaur", "Charmander", "Charmeleon", "Charizard", "Squirtle", "Wartortle", "Blastoise", "Caterpie", "Metapod", "Butterfree", "Weedle", "Kakuna", "Beedrill", "Pidgey", "Pidgeotto", "Pidgeot", "Rattata", "Raticate", "Spearow", "Fearow", "Ekans", "Arbok", "Pikachu", "Raichu", "Sandshrew", "Sandslash", "Nidoran♀", "Nidorina", "Nidoqueen", "Nidoran♂", "Nidorino", "Nidoking", "Clefairy", "Clefable", "Vulpix", "Ninetales", "Jigglypuff", "Wigglytuff", "Zubat", "Golbat", "Oddish", "Gloom", "Vileplume", "Paras", "Parasect", "Venonat", "Venomoth", "Diglett", "Dugtrio", "Meowth", "Persian", "Psyduck", "Golduck", "Mankey", "Primeape", "Growlithe", "Arcanine", "Poliwag", "Poliwhirl", "Poliwrath", "Abra", "Kadabra", "Alakazam", "Machop", "Machoke", "Machamp", "Bellsprout", "Weepinbell", "Victreebel", "Tentacool", "Tentacruel", "Geodude", "Graveler", "Golem", "Ponyta", "Rapidash", "Slowpoke", "Slowbro", "Magnemite", "Magneton", "Farfetch'd", "Doduo", "Dodrio", "Seel", "Dewgong", "Grimer", "Muk", "Shellder", "Cloyster", "Gastly", "Haunter", "Gengar", "Onix", "Drowzee", "Hypno", "Krabby", "Kingler", "Voltorb", "Electrode", "Exeggcute", "Exeggutor", "Cubone", "Marowak", "Hitmonlee", "Hitmonchan", "Lickitung", "Koffing", "Weezing", "Rhyhorn", "Rhydon", "Chansey", "Tangela", "Kangaskhan", "Horsea", "Seadra", "Goldeen", "Seaking", "Staryu", "Starmie", "Mr. Mime", "Scyther", "Jynx", "Electabuzz", "Magmar", "Pinsir", "Tauros", "Magikarp", "Gyarados", "Lapras", "Ditto", "Eevee", "Vaporeon", "Jolteon", "Flareon", "Porygon", "Omanyte", "Omastar", "Kabuto", "Kabutops", "Aerodactyl", "Snorlax", "Articuno", "Zapdos", "Moltres", "Dratini", "Dragonair", "Dragonite", "Mewtwo", "Mew", "Chikorita", "Bayleef", "Meganium", "Cyndaquil", "Quilava", "Typhlosion", "Totodile", "Croconaw", "Feraligatr", "Sentret", "Furret", "Hoothoot", "Noctowl", "Ledyba", "Ledian", "Spinarak", "Ariados", "Crobat", "Chinchou", "Lanturn", "Pichu", "Cleffa", "Igglybuff", "Togepi", "Togetic", "Natu", "Xatu", "Mareep", "Flaaffy", "Ampharos", "Bellossom", "Marill", "Azumarill", "Sudowoodo", "Politoed", "Hoppip", "Skiploom", "Jumpluff", "Aipom", "Sunkern", "Sunflora", "Yanma", "Wooper", "Quagsire", "Espeon", "Umbreon", "Murkrow", "Slowking", "Misdreavus", "Unown", "Wobbuffet", "Girafarig", "Pineco", "Forretress", "Dunsparce", "Gligar", "Steelix", "Snubbull", "Granbull", "Qwilfish", "Scizor", "Shuckle", "Heracross", "Sneasel", "Teddiursa", "Ursaring", "Slugma", "Magcargo", "Swinub", "Piloswine", "Corsola", "Remoraid", "Octillery", "Delibird", "Mantine", "Skarmory", "Houndour", "Houndoom", "Kingdra", "Phanpy", "Donphan", "Porygon2", "Stantler", "Smeargle", "Tyrogue", "Hitmontop", "Smoochum", "Elekid", "Magby", "Miltank", "Blissey", "Raikou", "Entei", "Suicune", "Larvitar", "Pupitar", "Tyranitar", "Lugia", "Ho-Oh", "Celebi", "Treecko", "Grovyle", "Sceptile", "Torchic", "Combusken", "Blaziken", "Mudkip", "Marshtomp", "Swampert", "Poochyena", "Mightyena", "Zigzagoon", "Linoone", "Wurmple", "Silcoon", "Beautifly", "Cascoon", "Dustox", "Lotad", "Lombre", "Ludicolo", "Seedot", "Nuzleaf", "Shiftry", "Taillow", "Swellow", "Wingull", "Pelipper", "Ralts", "Kirlia", "Gardevoir", "Surskit", "Masquerain", "Shroomish", "Breloom", "Slakoth", "Vigoroth", "Slaking", "Nincada", "Ninjask", "Shedinja", "Whismur", "Loudred", "Exploud", "Makuhita", "Hariyama", "Azurill", "Nosepass", "Skitty", "Delcatty", "Sableye", "Mawile", "Aron", "Lairon", "Aggron", "Meditite", "Medicham", "Electrike", "Manectric", "Plusle", "Minun", "Volbeat", "Illumise", "Roselia", "Gulpin", "Swalot", "Carvanha", "Sharpedo", "Wailmer", "Wailord", "Numel", "Camerupt", "Torkoal", "Spoink", "Grumpig", "Spinda", "Trapinch", "Vibrava", "Flygon", "Cacnea", "Cacturne", "Swablu", "Altaria", "Zangoose", "Seviper", "Lunatone", "Solrock", "Barboach", "Whiscash", "Corphish", "Crawdaunt", "Baltoy", "Claydol", "Lileep", "Cradily", "Anorith", "Armaldo", "Feebas", "Milotic", "Castform", "Kecleon", "Shuppet", "Banette", "Duskull", "Dusclops", "Tropius", "Chimecho", "Absol", "Wynaut", "Snorunt", "Glalie", "Spheal", "Sealeo", "Walrein", "Clamperl", "Huntail", "Gorebyss", "Relicanth", "Luvdisc", "Bagon", "Shelgon", "Salamence", "Beldum", "Metang", "Metagross", "Regirock", "Regice", "Registeel", "Latias", "Latios", "Kyogre", "Groudon", "Rayquaza", "Jirachi", "Deoxys"]


def api(params):
    for attempt in range(4):
        try:
            r = requests.get(API, params={**params, "format": "json", "formatversion": 2}, headers=HEADERS, timeout=30)
            if r.status_code == 429 or r.status_code >= 500:
                time.sleep(10 * (attempt + 1)); continue
            r.raise_for_status()
            return r.json()
        except requests.RequestException as e:
            print("   retrying after error:", e); time.sleep(10 * (attempt + 1))
    return None


def main():
    OUT.mkdir(exist_ok=True)
    missing = []
    for dex, name in enumerate(NAMES, start=1):
        safe = re.sub(r"[^A-Za-z0-9]+", "_", name).strip("_")
        path = OUT / f"{dex:03d}_{safe}.txt"
        if path.exists():
            continue
        title = f"{name} (Pokémon)"
        sec = api({"action": "parse", "page": title, "prop": "sections", "redirects": 1})
        time.sleep(DELAY)
        if not sec or "parse" not in sec:
            print(f"{dex:03d} {name}: page not found"); missing.append(name); continue
        idx = next((s["index"] for s in sec["parse"]["sections"] if s["line"].strip().lower() == "origin"), None)
        if idx is None:
            print(f"{dex:03d} {name}: no Origin section"); missing.append(name); continue
        txt = api({"action": "parse", "page": title, "prop": "wikitext", "section": idx, "redirects": 1})
        time.sleep(DELAY)
        if not txt or "parse" not in txt:
            print(f"{dex:03d} {name}: could not read the Origin section"); missing.append(name); continue
        path.write_text(txt["parse"]["wikitext"], encoding="utf-8")
        print(f"{dex:03d} {name}: ok")
    print(f"\nDone. {len(list(OUT.glob('*.txt')))} files in {OUT}/." + (f" Missing: {', '.join(missing)}" if missing else ""))


if __name__ == "__main__":
    sys.exit(main())
