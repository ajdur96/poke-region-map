# Mechanics & Extra Features — Decisions Log

_Last updated: 2026-11-29_

A living record of mechanics and extra-feature decisions for this project (which pokeemerald-expansion features and community feature branches to include). "Why" lines record only reasons the project owner gave; decisions without a stated reason have no "Why" line. Items marked **Proposed** or listed under **Open** are not final.

---

## Guiding questions

- What helps deliver the game's message (teaching ecology)?
- What enhances the gameplay experience the most?

## Target age

- Aim toward middle school.
  - Note: the story decisions log's Audience section ("the owner's kids and other kids") was left as is (owner's choice, 2026-11-27).

## Time of day (decided 2026-11-29)

- **Time-based encounters: yes**, in four periods: **Morning, Day, Evening, Night** (expansion's native `OW_TIME_OF_DAY_ENCOUNTERS`). Details in the wild encounters log (Scope).
- Day/night lighting (merrp's branch, already in expansion): still to decide.

## Battle gimmicks

- Terastallization: include, as a mild gimmick.
- How Terastallization is framed: to be determined.

## Followers

- NPC followers: used for missions.
- Pokémon followers: a reward (e.g., beat a gym with that Pokémon, help restore the Pokémon's habitat).
  - Why: seems more fun.
  - Decided over the alternative of a single global unlock.
  - Note: expansion's follower on/off flag is global, so per-Pokémon rewards will need custom C (a stored "earned" bit per Pokémon).
  - The bit is built (2026-12-29, `engine/restorationTasks`, `MON_DATA_MAY_FOLLOW`): helping in a restoration task sets it. Gyms don't set it yet.

## Quest menu (decided 2026-11-27)

- **Custom "Field Notes" menu** (option C), built for this project rather than ported.
- Options considered and not chosen:
  - A: Port ghoulslash's Quest Menu (simple; reuses the PC item menu).
  - B: Port PSF's Unbound Quest Menu (states Locked/Active/Reward/Complete, subquests, filters, alphabetical sort, favorites).
- **Proposed:** use ghoulslash's Quest Menu code (and the decomp's existing list-menu code) as a reference/template.
- **Proposed:** store mission progress in flags and vars (no new save structure).

## Extra features (originally thought to be community branches)

| Feature | Status | Where it comes from (checked 2026-11-27) | Effort |
|---|---|---|---|
| Quest menu | Necessity — custom Field Notes (see above) | Community branches (PSF's Unbound Quest Menu, ghoulslash's Quest Menu) are vanilla-only. | Custom build |
| Sideways stairs | Necessity | Already in expansion (the 1.13.4 changelog fixes NPC followers on slow sideways stairs). | Low |
| Rock Climb | Necessity | Already in expansion: "Rock climb by ghoulslash" merged in 1.13.0. | Low |
| BetterBag | Might be nice | Community branch (AsparagusEduardo), built for vanilla pokeemerald; adds Medicine, Power-Up and Battle Items pockets. Expansion's bag (checked in the master branch's `include/constants/item.h`) still has only the 5 vanilla pockets: Items, Poké Balls, TMs & HMs, Berries, Key Items. A forum post says a pocket-adding branch submitted to expansion was closed as not suitable. | Medium–High (port, or add pockets by hand) |
| free_saveblock | Might be nice | Covered by expansion: ghoulslash's Saveblock Cleansing is built in as `FREE_*` toggles in `include/config/save.h` (all off by default; up to 3,790 bytes total). Note: `FREE_MATCH_CALL` also removes the data the VS Seeker uses. | Low (config) |

- Note: Rock Climb being in expansion resolved the story log's Rock Climb implementation item (story log updated 2026-11-27).

---

## Reference: what's already in expansion master

Turning these on is a config change, not a branch merge (per the RHH changelogs):

- 1.11.0: Pokémon followers (including a flag to disable followers on the fly); DexNav.
- 1.12.0: Day/night system (merrp's lighting branch); Follower NPCs (follow-me); time-based encounters.
- 1.13.0: Rock Climb (ghoulslash); bag refactor.
- Sideways stairs (present by 1.13.4).
- Saveblock Cleansing (`include/config/save.h`).
- Engine pinned to **1.17.2** (see the wild encounters log; updated 2026-11-29 — this line said 1.16.3). 1.16 lists a `B_WILD_NATURAL_ENEMIES` config among the double-wild settings (behavior not yet checked).

---

## Engine settings (C1, 2026-12-24)

Set by `engine/projectConfig/config.json`; list `projectConfig` in every package the game is built from.

- **Rock Climb:** `OW_ROCK_CLIMB_FIELD_MOVE` on. The engine never locks it behind a badge; the gym unlock is C3's.
- **Repeat pop-up:** `OW_HIDE_REPEAT_MAP_POPUP` on (overworld log).
- **HM moves can be forgotten (decided 2027-01-01, owner):** "with our system they don't need to know the actual move". `P_CAN_FORGET_HIDDEN_MOVE` on.
- **No Move Deleter, Move Relearner or Name Rater** (Claude's suggestion after the owner asked what replaces them; agreed by the owner 2027-01-01): the summary screen already renames a Pokémon of the player's own and teaches level-up moves again.
- **Mud:** `MB_NO_RUNNING` on the mud metatiles, no setting and no C change. The tiles themselves are still to be drawn (OW-12).
- **Mega Evolutions, Gigantamax forms and Primal Groudon and Kyogre (decided 2026-12-27, owner):** left out of version 1. `P_MEGA_EVOLUTIONS`, `P_GIGANTAMAX_FORMS` and `P_PRIMAL_REVERSIONS` off. Groudon and Kyogre themselves stay (ST-13). It frees 1.7 MiB (ROM size budget, below).
- **`FREE_*` (decided 2026-12-24, owner):** free the Pokédex filler, Trainer Hill, Trainer Tower, Mystery Event, Mystery Gift, Enigma Berry, Battle Tower e-Reader and Frontier record mixing data. Keep Match Call (ST-05), link battle records, Union Room chat and Pokémon Jump. The owner's card named Mystery Gift, the e-Reader, Trainer Hill and Frontier record mixing. Claude added Trainer Tower, Mystery Event, the Enigma Berry and the Pokédex filler without saying so; the owner agreed to them on 2027-01-01.

| Measured with the engine's compiler (bytes) | SaveBlock1 (limit 15,872) | SaveBlock2 (limit 3,968) |
|---|---|---|
| As the engine ships | 15,568 | 3,884 |
| Decided | 13,556 | 2,560 |
| Everything but Match Call | 13,256 | 2,544 |

- Any later change to a `FREE_*` line moves the save layout and breaks existing saves (save-carryover spec, section 3).

---

## ROM size budget (measured 2026-12-27)

A `.gba` is always padded to 32 MiB, the most a GBA cartridge holds. The real use is the linker's `ROM:` line.

| Engine with every patch set | Bytes used | Free (MiB) |
|---|---|---|
| All forms in (without `peakSnow`) | 32,323,472 | 1.2 |
| Megas, Primals and Gigantamax left out, as decided | 30,488,884 | 2.9 |

Surf sprites are the stand-ins here; the drawn art takes about 0.2 MiB more.

- **Largest parts before the cut (MiB):** cries 9.0, Pokémon pictures 5.0, the region block 4.0 (reserved, nearly empty), code 2.2, Hoenn's maps and scripts 1.7, music 1.6, surf sprites 1.2.
- **Still to come (Claude's estimates):** in the engine about 0.8 (cast sprites 0.4, tilesets 0.15, code 0.25); in the region block about 1.8 for Arlington and 2.8 for a full 28×15 region. New music isn't counted.
- **If space runs short:** the region block can go from 4 to 3 MiB (`REGION_BLOCK_SIZE`); after that, leave out the cries of Pokémon a region doesn't have, which needs new code.

---

# Open

- How Terastallization is framed (e.g., as adaptation)
- Pokémon followers: exact reward triggers
- Field Notes design: what each page shows, how it opens (start menu? key item?), how "tell me more" works there
- BetterBag: is it still wanted, given expansion has no extra pockets?
- ~~Which `FREE_*` save configs to turn on (keep `FREE_MATCH_CALL` off if the VS Seeker is wanted)~~ Decided 2026-12-24: Engine settings (C1)
- Not yet decided: day/night lighting, DexNav, HGSS-style Pokédex, level caps, double wild battles / natural enemies, berry mutations and pests, Gen 4 fog, faster battles, type indicators, move relearner, B2W2 Repel, Z-Moves / Dynamax / Sky Battles (Mega, Primal and Gigantamax: decided 2026-12-27, not in version 1)
