# Save Carryover: reader, stamp, blob and registries

_Design spec, 2026-12-21. No code yet. Decisions are in [decisions/carryover.md](../decisions/carryover.md); this file cites them and does not restate the reasons._

Engine facts below were checked in pokeemerald-expansion 1.17.2 at `79dd436` (EN-01): `include/save.h`, `src/save.c`, `include/global.h`, `include/hall_of_fame.h`, `src/hall_of_fame.c`, `include/constants/flags.h`, `include/constants/pokedex.h`, `include/config/save.h`.

## 1. The flow in one picture

```
Region N ROM ──play──▶ region N .sav ──▶ [Forge: save reader] ──▶ carryover record (JSON)
                                                                      │
              region N+1 settings (frame, seed, gens) ───────────────▶ [Forge: bake]
                                                                      │
                                     region N+1 ROM with the new blob as const data
                                                                      │
                                   New Game copies the blob into SaveBlock3
```

The game never reads an old save. The Forge reads it once, read only, and bakes everything into the next ROM (carryover › Proposed).

## 2. Where the stamp lives: SaveBlock3

The expansion adds **SaveBlock3**: each 4 KiB flash sector holds 3968 bytes of normal data, then a 116 byte SaveBlock3 chunk, then the 12 byte footer. Fourteen sectors per slot give **1624 bytes**. With the current engine config only `dexNavChain` (1 byte) uses it; `USE_DEXNAV_SEARCH_LEVELS`, fake RTC, NPC followers and item description flags are all off.

- The stamp and blob go in one struct, `struct CarryoverSave`, added to SaveBlock3. It is 472 bytes (§4), well inside the budget.
- **SaveBlock3 chunks are not covered by the sector checksum** (`src/save.c` sums only `data`). The blob carries its own checksum (§4).
- SaveBlock1 and SaveBlock2 are not changed, so this costs none of the `FREE_*` space that C1 is still choosing.

## 3. Save-format version and the layout manifest

Decided 2026-12-21: compatibility is a **save-format version**, a u16 in the stamp.

- The Forge keeps one **layout manifest** per version: `tools/carryover/layouts/v<N>.json`. It holds every offset and size the reader uses: SaveBlock1, SaveBlock2 and SaveBlock3 chunk sizes per sector id; offsets of `flags`, `dexSeen`, `dexCaught`; `sizeof(struct HallofFameMon)`; `FLAG_SYS_GAME_CLEAR` and `FLAG_BADGE01_GET` to `FLAG_BADGE08_GET`; `NATIONAL_DEX_COUNT`; the species to national dex table; the offset of `CarryoverSave` in SaveBlock3.
- The manifest is **generated, never typed**: a small probe C file compiled against the pinned engine with the project's config prints `offsetof` and `sizeof` values. Several offsets in `global.h` are only commented as `0x3???`, so hand counting is not safe.
- **Bump the version** when the generated manifest changes, or when `CarryoverSave` changes. A CI check regenerates the manifest on every build and fails if it differs from the committed one without a bump. Changing the engine pin, the `FREE_*` configs or the generation toggles that set `NATIONAL_DEX_COUNT` will usually trigger it.
- The reader accepts only a save whose version equals the Forge's current version (decided). A migration path can be added later without changing this rule's default.

## 4. Blob layout (`struct CarryoverSave`)

Little endian, 4 byte aligned. Offsets are hex. Sizes assume `NATIONAL_DEX_COUNT` = 1025 (Gen 9 on); the real value comes from the manifest.

| Off | Size | Field | Notes |
|---|---|---|---|
| 00 | 4 | `magic` | `"PRMC"` |
| 04 | 2 | `formatVersion` | §3 |
| 06 | 1 | `regionNumber` | 1 to 3 |
| 07 | 1 | `priorCount` | regionNumber − 1 |
| 08 | 4 | `regionSeed` | Forge `state.seed` |
| 0C | 2 | `regionVariant` | Forge `state.variant` |
| 0E | 2 | `genMaskRegion` | bit g = generation g+1; region 1's value, copied forward |
| 10 | 2 | `genMaskStarter` | region 1's starter generation selection, copied forward |
| 12 | 2 | `dexBits` | bits in each Dex set (`NATIONAL_DEX_COUNT` + 1) |
| 14 | 4 | `buildId` | hash of the build manifest; provenance only, never used for compatibility |
| 18 | 2 | `blobSize` | 472 |
| 1A | 2 | `checksum` | engine `CalculateChecksum` fold over the blob with this field zeroed |
| 1C | 4 | reserved | zero |
| 20 | 16 | `frame` | this region's frame record (below) |
| 30 | 64 | `prior[2]` | prior region records (below), oldest first |
| 70 | 32 | `missionsDone` | bitset by mission registry ID (256 IDs) |
| 90 | 32 | `fieldNotes` | bitset by Field Notes registry ID (256 IDs) |
| B0 | 132 | `lifetimeSeen` | prior regions only; padded to 4 |
| 134 | 132 | `lifetimeCaught` | prior regions only; padded to 4 |
| 1B8 | 32 | reserved | for items once the owner decides (carryover › Open) |

**Frame record, 16 bytes.** No polygons (carryover › Proposed). The Forge frame is a rotated rectangle, so these values rebuild it exactly.

| Off | Size | Field |
|---|---|---|
| 0 | 4 | `centerLatE6` (s32, degrees × 10⁶) |
| 4 | 4 | `centerLngE6` (s32) |
| 8 | 4 | `kmPerSquareMm` (u32; the Forge rounds `kmPerSquare` to 6 decimals, which is millimetres) |
| C | 2 | `rotDeg` (s16) |
| E | 1 | `gridW` |
| F | 1 | `gridH` |

**Prior region record, 32 bytes:** `seed` u32, `variant` u16, `regionNumber` u8, `badges` u8 (bit b = badge b+1, trophy only), `frame` 16, `professorId` u8, `teamIds[2]` u8, reserved u8, reserved u32.

**Who writes what:**
- The Forge writes every field when it bakes the ROM. New Game copies it into SaveBlock3.
- The game sets bits in `missionsDone` and `fieldNotes` as the player finishes them, and recomputes `checksum` in the save path before SaveBlock3 chunks are copied out.
- `lifetimeSeen` and `lifetimeCaught` hold earlier regions only and never change in game. The lifetime Dex the player sees is those bits OR the engine's own `dexSeen` and `dexCaught`. No runtime writes are needed for the Dex.

Region 1 ROMs carry the same struct with `priorCount` 0 and empty bitsets, so a region 1 save is readable. A save with no valid stamp is refused.

## 5. The reader

JavaScript in the Forge (decided 2026-12-21), with tests under the Forge's Node test runner. Read only. It never decodes the encrypted Pokémon substructures (carryover › Proposed).

1. **Load.** Take the first 131072 bytes (32 sectors × 4096). Some emulators append extra bytes such as RTC data; they are ignored. _Which emulators do this, and how much: to be confirmed with real files._
2. **Pick the slot.** Sectors 0 to 13 are slot 1, 14 to 27 slot 2. Footer at 0xFF4: `id` u16, `checksum` u16, `signature` u32, `counter` u32. A sector is valid when `signature` is `0x08012025` and `checksum` equals the fold of the u32 sum of `data[0:size(id)]`. A slot is valid when all 14 ids appear and are valid. Choose between slots with the engine's own rule in `GetSaveValidStatus`, counter wrap included.
3. **Reassemble.** SaveBlock2 is sector id 0's `data`; SaveBlock1 is ids 1 to 4 in order; SaveBlock3 is the 116 byte chunks of ids 0 to 13 in id order.
4. **Check the stamp.** Magic, `formatVersion` equal to the Forge's, `checksum`. Refuse `regionNumber` 3: the trilogy is complete.
5. **Check Champion.** `FLAG_SYS_GAME_CLEAR` set in `SaveBlock1.flags` (bit `flag & 7` of byte `flag >> 3`). Refuse if not set.
6. **Read badges** `FLAG_BADGE01_GET` to `FLAG_BADGE08_GET` into an 8 bit mask.
7. **Read the Dex.** `dexSeen` and `dexCaught` from SaveBlock1, indexed by national dex number.
8. **Read the Hall of Fame.** Sectors 28 and 29. Here the engine stores the checksum in the `id` field (`TryLoadSaveSector`), so check `signature` and `id == fold(sum)`. Teams are `struct HallofFameMon[6]`; `species` is 15 bits after the `isShiny` bit. Teams are kept oldest first and the newest is the last team whose first species is not `SPECIES_NONE` (checked in `Task_Hof_InitTeamSaveData`). Map species IDs to national dex numbers with the manifest's table, since species IDs move between engine versions.
9. **Write the carryover record**, a JSON file with: the stamp fields, this region's badges, the union Dex sets, `missionsDone`, `fieldNotes`, prior records and the most recent Hall of Fame team. It is the only input the bake step needs, so it can be tested without a save.

Every refusal names its reason in plain words, such as "This save is from format version 3; this Forge reads version 4."

## 6. Baking the next region

The Forge takes the carryover record plus the new region's settings.

- **Frame overlap.** Rebuild each prior frame and this new one as rectangles with the Forge's own frame math, and refuse any intersection (carryover › Decided: no reuse, no overlap). Today that math lives in `frameBounds()` and depends on the Leaflet view, so it has to be pulled out into a pure function first (extract rule, plan §3), tested against corners the Forge already produces.
- **Generations.** The new region may use only generations in region 1's `genMaskRegion` or `genMaskStarter`. The UI locks the rest.
- **Soft bias** toward species not in `lifetimeSeen`, only where the habitat fits. Strength is Open.
- **Missions.** Every registry mission not in `missionsDone` is included. Each goes through the real-data check (ST-07). One the region can't host moves to the **Safari Zone**, or to an **indoor dungeon** when its habitat is a cave or indoors (decided 2026-12-21).
- **Egg** (decided 2026-12-21, systematic and seeded):
  1. Families of the most recent Hall of Fame team (decided 2026-12-21).
  2. Keep families that can make an egg under the engine's breeding rules. A family whose members are all in the Undiscovered egg group drops out; a baby's family stays when its evolved form can breed.
  3. Drop families found in the new region.
  4. Pick the family whose type is least common in the new region, measured as the starter rule measures it (EN-12).
  5. Break ties with an RNG seeded from the new region's seed.
  6. If nothing is left, use the normal starter rule (EN-12).
  The egg species is the one the engine hatches for that family. This runs in the Forge before the tutorial is scripted, so the tutorial script only reads a baked constant.
- **Professor and teams.** Pick from their registries, excluding IDs in prior records.
- **Write the new blob.** `regionNumber` + 1; the old region's stamp plus its badges become a new prior record; Dex sets become the union; mission and note bitsets carry over as they are.

## 7. Registries

Stable IDs the Forge owns (carryover › Proposed). Raw flag numbers move whenever the engine adds flags; these never do.

- **Files:** `data/registry/missions.json`, `fieldNotes.json`, `professors.json`, `teams.json`. Each entry: `id` (1 to 255; 0 means none), `key` (a slug such as `what-is-ecology`), `name`, `status` (`active` or `retired`).
- **Rules:** an ID is never reused or renumbered. Removing an entry means marking it `retired`. Adding entries needs no format bump; the bitsets already hold 256.
- **Missions** start with the 17 in story › Missions, IDs 1 to 17 in that table's order.
- **Field Notes:** what one entry is (a page per mission, or per objective) is not designed yet (ME-02, C4). _Count: blank._
- **Engine side:** the Forge emits `carryover_ids.h` with `CARRYOVER_MISSION_<KEY>` constants. A mission's final script step calls a native helper that sets its bit. Flags for in-region progress stay whatever C4 allocates; only the registry ID crosses regions.

## 8. Engine work this needs (small)

All in section C; none of it reads an old save.

- Add `struct CarryoverSave` to SaveBlock3, with a size assert.
- New Game: copy the baked const blob into SaveBlock3.
- Native helpers: set a mission bit, set a Field Notes bit, read lifetime Dex bits.
- Save path: recompute the blob checksum.
- Badge trophy case and lifetime Dex screen: UI, later.

## 9. Tests

- **Synthetic saves:** a fixture writer builds valid 128 KiB saves (both slots, counter wrap, a corrupt sector, Hall of Fame with 1 and 30 teams) and the reader must round trip them.
- **Bake step:** carryover record in, blob bytes out, compared to golden files; egg rule cases (all Undiscovered, ties, nothing left).
- **Real save:** a CI-built region 1 ROM run in headless mGBA (X1 harness), with a debug script that sets `FLAG_SYS_GAME_CLEAR`, a badge and a Hall of Fame entry and saves. The reader must accept it.
- **Manifest guard:** §3's CI check.

## 10. Corrections to the 2026-12-20 numbers

- The lifetime Dex is about **129 bytes per set**, not about 50: the engine has 1025 national dex slots with Gen 9 on. Seen plus caught is 264 bytes with padding. It still fits easily in SaveBlock3.
- Earlier regions' species lists never need regenerating: the lifetime Dex bits are stored. So the stamp does not need data versions, only the seed and frame for provenance and the overlap check.
