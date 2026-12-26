# surfMons: the Pokémon you surf on, drawn as itself

Status: tried in a private build, **not wired into `enginePatches.py` or `buildRom.py` yet**. No package can turn it on.

- `files/`, `hooks.patch`: the engine code. The ride is the party member that used Surf, shiny or not. It is remembered by personality, so it survives a reordered party; after loading a save made on the water it is the first party member that knows Surf.
- `buildSurfSheets.py ENGINE [--art FOLDER]`: writes the sheets and `src/data/surf_mons.h` into the engine. `--art` is an unpacked copy of Shiny-Miner/dynamic_surf_ows_masters-expansion, which this repo does not hold: it names its artists but states no licence. Every other Surf learner gets a sheet made from the engine's follower sprite.

By hand, on a clean engine: copy `files/`, `git apply hooks.patch`, run the script, `make`.

Checked in the emulator: 250 species, each surfed out, west, east, north and back ashore, with no sprite or palette left behind; the party menu opened and closed on the water. Not checked: battles, saving, diving and flying from the water, the edge between two maps, a partner surfing behind.

Costs about 1.5 MB of ROM (art 0.8 MB, stand-ins 0.7 MB).
