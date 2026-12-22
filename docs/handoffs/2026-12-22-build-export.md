# Build and Export handoff, 2026-12-22 (hung ROM builds in CI)

## 1. Phase, branch, PR, account
X1 upkeep (owner: "Start both please", 2026-12-22). Branch `claude/project-thread-ihhhfv`, PR 32, Account A.
- **Cause:** GitHub's Ubuntu mirror (azure) slowed to a trickle while apt fetched the toolchain. On Dec 22 three runs were cancelled at the 45 minute job limit and three more spent 16 to 27 minutes downloading.
- **Fix, all in `.github/workflows/export.yml`:** no recommended packages (463 of the toolchain's 574 MB was the C++ library for ARM); a 3 minute limit on downloads, then a second try without azure; job limits of 10 minutes (round trip) and 30 (ROM build); pushes build on `main` only, so a branch builds once, through its PR.

## 2. Decisions logged
None.

## 3. For Hub
- A branch with no PR no longer builds a ROM. RULES already asks for a draft PR on the first push.

## 4. Questions for the owner
- None open.

## 5. Next step
X5, as the plan orders it.

## 6. Sessions spent
1.
