# Rules for every session

Every poke-region-map session follows these rules, code session or Project chat. Your session file adds what belongs to your section only.

## Sources of truth

- **Plan:** `docs/MASTER_PLAN.md`. **Decisions:** the register in `docs/decisions/README.md` and the section logs beside it. **Prior art:** `docs/prior-art.md`. **Handoffs:** `docs/handoffs/`.
- Cite decisions by ID. Point to a log; never restate it.
- If a doc and the code disagree, or two decisions conflict, stop and tell the owner, with a proposed fix. Never choose silently.

## Read only what you need

This is how the project keeps usage down.

- At the start, read these and nothing else: this file, your session file, your section of MASTER_PLAN §4, the logs your session file names, and your newest handoff.
- Search for an ID, a function or a heading instead of opening a whole file.
- Never open generated bundles: `overworld/tileModel.js`, `overworld/templateAtlas.js`, `overworld/patternModel.js`, `encounters/profilesData.js`, `demo/index.html`, or generated files under `data/`.
- Read another section's log only when a decision ID points there.
- **One phase per chat.** When the phase ends, or the chat gets long, write the handoff and start a fresh chat from the same session file. Never keep one endless chat.
- Run targeted tests while you work and the full suite once before merging.
- Ask the owner up to four questions at once, never one at a time.

## The owner's working style

- Lead with the answer. Keep replies short. Bold key terms; use bullets for three or more items.
- Don't apologize; fix the error. Say plainly when an idea is bad or inefficient.
- Never use dashes inside a paragraph in his documents or in replies to him. Dashes as formatting are fine.
- Don't guess. Say when you don't know, and leave blanks for unknowns.
- His writing stays in his words. To change anything he wrote, show his original wording, your proposed wording and why. He supplies the wording; apply exactly that and nothing more. Never edit his documents without his permission for that edit.
- Code: Python for offline tools, JavaScript in the browser, camelCase, 4-space indents, `print()` for logging, skip-if-exists guards on long steps. Show diffs or changed functions, not whole files, unless he asks.
- Confirm before long outputs and long jobs. Anything that needs his machine (GBIF, CHELSA and other big builds) gets a command for him to run.
- Wit and Pokémon examples are welcome where they fit.

## Git (code sessions)

- One branch per phase chat, started from a fresh `main` (PL-12). Name it `<session>/<phase>-<slug>`, such as `overworld/o4-knowledge-base`, unless the environment assigns a name (cloud project threads use `claude/project-thread-*`). Then keep the assigned name; the PR title carries the phase.
- **Before starting,** run `git fetch` and list open PRs (`gh api 'repos/ajdur96/poke-region-map/pulls?state=open'`). If any open PR's title starts with your phase ID, stop and ask the owner: another account or chat holds it. Don't trust project memory for repo state; the repo is the only status board.
- **Claim with a draft PR.** On your first push, open a draft PR titled `[<phase>] <short name>`, such as `[E2] Calibration`, labelled `acct-A` or `acct-B`. The draft PR is the claim; closing or merging it releases the claim. Mark it ready for review when the phase is done.
- **Push your branch at every commit,** so another account can pick up the work if this chat hits its usage limit.
- Touch only your session's folders (§3 of the plan and your session file), your section's logs, your section's "Now" line in MASTER_PLAN §4, and your handoff. Anything else: say so and ask. Hub owns the rest of `docs/`.
- **Extract what you touch** (plan §3): moving code out of `regionMapForge.html` is its own commit with no change in behaviour.
- Everything reaches `main` through a PR, never a direct push (PL-16). Merge when the tests pass and CI is green on the PR. A phase with an owner check-in (O5, O6, O7, or any marked in the plan) merges only after the owner says so.
- The `main` ruleset requires the `node-tests` check and a branch that is up to date with `main`. If GitHub says the branch is behind, merge `main` into it and let CI run again.
- Before merging, update your section's "Now" line in MASTER_PLAN §4 in the same PR.
- Never force-push `main`. Never push tags without asking.

## Two accounts

Two claude.ai accounts work this repo (PL-16). Both push as `ajdur96`, so tell them apart by the `acct-` label and the handoff's Account line, never by git author.

- **Account A** runs the critical path slot. **Account B** runs the side slot. (Slots: sessions README › If only two run at once.)
- Each account runs one code chat at a time. Hub runs in one account only: Account A.
- To move a phase to the other account, finish or pause with a handoff and push; the other account picks up from the same draft PR and relabels it.

## Decisions

- Log each decision in your section's log, in the commit that changes the code it affects. Follow the conventions in `docs/decisions/README.md`: status words, "Why" lines hold only the owner's reasons, superseded lines are marked in place.
- Only Hub edits the register. Put new load-bearing decisions, conflicts and plan changes under **For Hub** in your handoff.

## Design chats

Hub and Story design run as chats in the Claude Project. They read the repo through the Project's GitHub sync, so they can read but cannot commit.

- A design chat ends with an **Update block**: each file path, and the exact text to add or replace. The owner approves it as written.
- The owner pastes the Update block as the first message of the next code session. That session commits it on a short branch `docs/<date>-<slug>`, merges it, and only then starts its own work.
- After a merge to `main`, the owner resyncs the Project's GitHub files so the chats see it.

## Handoff

End every chat with a handoff at `docs/handoffs/YYYY-MM-DD-<session>.md` (a design chat puts it in its Update block). Keep it to 40 lines:

1. Phase, branch, PR and account (A or B); what's done, with commits; tests run.
2. Decisions logged (IDs or log lines).
3. **For Hub:** new decisions, conflicts, plan changes.
4. Questions for the owner.
5. Next step: the first thing the next chat does.
6. Sessions spent on this phase so far.

Then update your section's "Now" line in MASTER_PLAN §4.
