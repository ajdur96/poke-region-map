# Gym leader sprites handoff, 2026-12-30

## 1. What changed
- Patch set `gymLeaders`: a walking and a battle sprite for the 16 leaders of Johto and Sinnoh (ST-20), downloaded from Team Aqua's Asset Repo through `engine/teamAqua.py`. About 50 KB of ROM. `NOTICE` credits the artists.
- `tests/emu/gymLeaderTest.py` meets and challenges each of them in the emulator and compares both pictures with the art, pixel for pixel. It takes about a minute.
- No gym uses them yet: there is no gym building or leader battle in a generated region. Roark and Gardenia only stand, as Emerald's own leaders do; the others can walk.

## 2. For Hub
- **New decision (owner):** gym leaders come only from Gens 1 to 4 until later generations have sprites (story › Gym leaders by generation). It needs a register row and a note at ST-14 and ST-20.
- **To confirm:** Claude read "only use what is available" as covering the Elite Four, champion and professor too.
- The same repo has sprites for more of the cast: Will, Karen, Aaron, Bertha, Lucian, Acerola, Cynthia, Iris, Rocket's four executives, Galactic, Plasma's grunts, and Elm and Rowan walking. Nothing for Team Flare; Plasma's bosses have no battle sprite.
