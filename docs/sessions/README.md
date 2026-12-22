# Sessions

How poke-region-map is split across Claude sessions. Each numbered file is the prompt for one session; every session also follows [RULES.md](RULES.md).

## The eight sessions

| # | Session | Mode | Owns | Prompt |
|---|---|---|---|---|
| 1 | Hub | Project chat | the plan, the register, milestone gates, owner check-ins | [1-hub.md](1-hub.md) |
| 2 | Build and Export | code | F1, X1, X2, X3, X5, X6 | [2-build-export.md](2-build-export.md) |
| 3 | Overworld | code | O4 to O9, O5x, O8c, X4 | [3-overworld.md](3-overworld.md) |
| 4 | Encounters and Data | code | E1 to E4, P1 to P3, A1 | [4-encounters-data.md](4-encounters-data.md) |
| 5 | Dungeons and Safari | code | D1 to D6, S1 to S3 | [5-dungeons-safari.md](5-dungeons-safari.md) |
| 6 | Story and Progression | Project chat for design, code for building | N1 to N7 | [6-story-progression.md](6-story-progression.md) |
| 7 | Engine C | code | C1 to C5, X7, X8 | [7-engine-c.md](7-engine-c.md) |
| 8 | Forge and Release | code | R1 to R3, F2 to F5, A2 to A4 | [8-forge-release.md](8-forge-release.md) |

## Set up once

- **Code sessions** start on the repo `ajdur96/poke-region-map`.
- **Project chats** (Hub, Story design) read the repo through the Project: add the repo's `docs/` folder to project knowledge with the GitHub integration, and resync after each merge to `main`.

## Start a session

Paste the launcher at the top of its file and fill in the focus. If a session can't see the repo, paste the whole file instead. If a design chat gave you an Update block, paste it first in the next code session.

## How work moves

```mermaid
flowchart LR
    hub[Hub chat] -->|Update block| code[Next code session]
    story[Story design chat] -->|Update block| code
    code -->|branch, merged when tests pass| main[(main)]
    main -->|GitHub sync| hub
    main -->|GitHub sync| story
    code -->|handoff: For Hub, questions| hub
```

## When to use each session

The bars are phases, scheduled with three sessions running at once and critical work first. The diamonds are Hub visits. Sizes are the plan's T-shirt sizes, so read the chart for order, not dates. ([picture](sessions-timeline.png))

```mermaid
gantt
    title When each session runs (three at once; work sessions on the axis)
    dateFormat YYYY-MM-DD
    axisFormat %j
    %% Dummy start: 2000-01-01 is session 1. Bars are phases; diamonds are Hub visits.
    section Hub (chat)
    Kickoff                           :milestone, h0, 2000-01-01, 0d
    M1 and M2, Atlas check-in         :milestone, h1, 2000-01-18, 0d
    M0                                :milestone, h2, 2000-01-25, 0d
    Solver check-in                   :milestone, h3, 2000-01-28, 0d
    PL-08 decision                    :milestone, h4, 2000-02-06, 0d
    In-game check-in                  :milestone, h5, 2000-02-12, 0d
    M3                                :milestone, h6, 2000-02-17, 0d
    M5                                :milestone, h7, 2000-02-26, 0d
    M4                                :milestone, h8, 2000-03-22, 0d
    M6 v1a, PL-10                     :milestone, h9, 2000-03-28, 0d
    M7 v1b                            :milestone, h10, 2000-05-03, 0d
    section Build and Export
    F1 CI and licence                 :sf1, 2000-01-01, 2d
    X1 Build harness                  :sx1, 2000-01-03, 5d
    X2 Prove map export               :sx2, 2000-01-08, 5d
    X3 Encounter slice                :sx3, 2000-01-16, 2d
    X5 Region package                 :sx5, 2000-03-11, 10d
    X6 Public package                 :sx6, 2000-04-02, 5d
    section Overworld
    O4 Knowledge base                 :so4, 2000-01-13, 5d
    O5 Feature Atlas                  :so5, 2000-01-18, 10d
    O6 Solver                         :so6, 2000-01-28, 10d
    X4 Connected maps                 :sx4, 2000-02-07, 5d
    O7 In-game test                   :so7, 2000-02-12, 5d
    O8a Expand for v1a                :so8a, 2000-02-17, 20d
    O8c Re-solve edits                :so8c, 2000-03-21, 5d
    O8b Expand for v1b                :so8b, 2000-03-29, 20d
    O9 Scoring and scale              :so9, 2000-04-18, 10d
    section Engine C
    C1 Config pass                    :sc1, 2000-01-08, 2d
    C4 Missions engine                :sc4, 2000-01-10, 10d
    C3 Gyms and HMs                   :sc3, 2000-01-25, 10d
    X7 Delivery spike                 :sx7, 2000-02-04, 2d
    C5 Rewards and guards             :sc5, 2000-02-06, 5d
    C2 Levels and unlocks             :sc2, 2000-02-16, 10d
    section Story and Progression
    N1 Design decisions (chat)        :sn1, 2000-01-01, 5d
    N3 Mission sheets (chat)          :sn3, 2000-01-18, 10d
    N7 Progression graph              :sn7, 2000-01-30, 5d
    N2 Story locations                :sn2, 2000-02-06, 5d
    N6 Sign text                      :sn6, 2000-02-11, 5d
    N4 Tutorial and first mission     :sn4, 2000-03-08, 10d
    N5 Other missions                 :sn5, 2000-03-18, 10d
    section Encounters and Data
    E1 Harness                        :se1, 2000-01-01, 5d
    E2 Calibration                    :se2, 2000-01-06, 10d
    P2 Review sheets                  :sp2, 2000-02-25, 5d
    E3 Extra layers if needed         :se3, 2000-03-01, 5d
    P1 Rebuild and provenance         :sp1, 2000-03-06, 5d
    E4 Encounter rate                 :se4, 2000-04-07, 2d
    A1 Starter questions              :sa1, 2000-04-09, 2d
    P3 Form spawns                    :sp3, 2000-04-11, 2d
    section Dungeons and Safari
    D2 Reviews                        :sd2, 2000-02-04, 2d
    S1 Safari questions               :ss1, 2000-02-11, 2d
    D1 Cave looks                     :sd1, 2000-02-13, 2d
    S2 Safari tables                  :ss2, 2000-02-26, 5d
    D3 Calibration                    :sd3, 2000-03-07, 5d
    D4 Dungeon floors                 :sd4, 2000-03-12, 10d
    S3 Safari maps                    :ss3, 2000-03-22, 5d
    D6 Puzzle rooms                   :sd6, 2000-03-28, 5d
    D5 Plan C                         :sd5, 2000-04-07, 5d
    section Forge and Release
    R1 Slot budgets                   :sr1, 2000-01-06, 2d
    F2 ES modules                     :sf2, 2000-01-20, 5d
    R2 Layout inputs                  :sr2, 2000-01-28, 2d
    F3 Split the Forge                :sf3, 2000-02-15, 10d
    A3 Methodology                    :sa3, 2000-03-02, 5d
    A2 Pyramid and Safari             :sa2, 2000-03-26, 2d
    F4 Lazy data                      :sf4, 2000-03-28, 5d
    R3 Input hardening                :sr3, 2000-04-02, 5d
    F5 Demo entry point               :sf5, 2000-04-12, 2d
    A4 Release checks                 :sa4, 2000-04-28, 5d
```

| Session | Start | Come back when |
|---|---|---|
| Hub | now, for the kickoff | every milestone; before O5, O6 and O7 (check-ins); when a handoff lists items for Hub; when PL-08 and PL-10 fall due |
| Build and Export | now: F1, then X1 | X2 and X3 next; X5 once Arlington's overworld is done (O8a); X6 in v1b; whenever the harness or CI breaks |
| Overworld | after X2 | it runs straight through to O8a; then O8c; O8b and O9 in v1b |
| Engine C | after X1 | C4 first; X7 after X2; X8 after X7, alongside Overworld; support while Story builds N4 and N5 |
| Story and Progression | now: N1 in a design chat | N3 sheets after N1; build mode for N7 after R2; N4 and N5 once C4 and O8a are done |
| Encounters and Data | now: E1 | E2 right after; P2 review sheets when Hub schedules them; E3 only if E2 shows a need; E4 in v1b |
| Dungeons and Safari | after E1 | D2 and D3 after E1; S2 after E2; D4 and S3 after O8a; D5 and D6 in v1b |
| Forge and Release | R1, once Hub settles conflicts 1 and 2 | F2 early; R2 after N1; F3 as other sessions extract code; v1b release work |

## How many at once

Measured by scheduling the plan's phases with each session doing one phase at a time. Numbers are work sessions from the start.

| Running at once | M1 first boot | M6 v1a | M7 v1b |
|---|---|---|---|
| 2 | 14 | 103 | 153 |
| 3 | 17 | 87 | 123 |
| 4 | 17 | 87 | 122 |

Three at once is the sweet spot. v1a then waits only on the critical path, not on sessions. A fourth brings side milestones (M0, M5) earlier but not v1a.

## If only two run at once

1. **Critical path slot:** Build and Export until X2, then Overworld until O8a, then Story build (N4, N5).
2. **Side slot,** in this order: Forge and Release (R1 only), Encounters and Data (E1, E2), Engine C (X8, then C4), Story design (N1, N3), Forge and Release (F2), Dungeons and Safari.

With two accounts, each account owns one slot (RULES.md › Two accounts).

Hub chats don't take a slot: they're short visits.

## Keeping usage down

The rules are in [RULES.md](RULES.md) › Read only what you need. The two that save the most: **one phase per chat**, and **read only the files your session file names**.
