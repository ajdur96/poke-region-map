# Forge: slope per square (2026-12-25)

1. **Branch** `claude/project-thread-akz0pr`, Account A, asked for by the owner outside a plan phase. The ENCOUNTER ZONES export now gives each square's slope (`src/forge/squareSlope.js`, `tests/forge/testSquareSlope.js`): mean degrees, and the share at least 25°, 30°, 35°, 40° and 45° steep. Checked in a browser on Cascade against a separate Python measurement: every share within 0.013.
2. **Decisions logged:** none. The cutoff that makes a square Rocky is the owner's call and is not in the code.
3. **For Hub:** habitats for the restoration tasks are still a trial outside the repo.
    - Slope depends on pixel size, so it is measured at about 30 m and the size is saved (`slopePixelM`). Wide regions fall back to coarser pixels, and their shares can't be compared with finer ones.
    - Known, not fixed here: the saved Cascade and Wasatch zone files label Lake Washington, Lake Sammamish, Great Salt Lake and Utah Lake as sea. A fresh forge of Cascade still does it for Lake Washington (checked without OpenStreetMap tiles, which this machine cannot reach); Utah was not re-forged.
    - `demo/index.html` was not rebuilt: the demo hides this button.
4. **Questions for the owner:** the Rocky cutoff.
5. **Next step:** log the cutoff, then use it where squares get their habitat.
6. **Sessions:** 1.
