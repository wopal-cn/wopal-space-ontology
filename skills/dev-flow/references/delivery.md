# Code Delivery Guide

This guide explains how to take work from start to merge and closeout. Keep it simple: **avoid unnecessary branches and busywork, respect safety boundaries, and stop to ask when a decision belongs to the user.**

## Pick the right path first

| Situation | What to do |
| --- | --- |
| Small fix, optimization, or maintenance within settled design without a Proposal or Issue source | Proceed directly once authorized: edit, verify, commit. No mandatory independent review, Proposal, Plan, or Flow Graph node. |
| Approved Proposal or explicitly authorized ordinary-project Issue (`direct` or `plan`) | Follow the 5 steps below with independent implementation review and a Flow Graph node. |
| **Blocking issue found during acceptance** (bug, UX flaw, missing scaffolding, broken dev script) | **Fix it in place in the current worktree** — do not spin up a second worktree (see [Fixing issues found during acceptance](#4-fixing-issues-found-during-acceptance)). |

> Governed docs always follow format and sync gates regardless of review. Releases and deployments follow each project's own rules.

## Main flow (formal delivery)

### 1. Register and prepare a worktree

- Verify actual authorization and prerequisites (a Plan must be approved by the user; pre-implementation Plan review is optional). Direct delivery has no Plan; an Issue cannot authorize a design change.
- Create a `pending` node by default after Direct Proposal approval, Plan approval or explicit Issue Direct authorization; wait if the user explicitly defers. Never register drafts or unapproved Issues; reconcile and reuse an existing node. Apply the [formal delivery check](../SKILL.md#formal-delivery-check) to delivery records. Use the real Proposal or Issue locator as `source` (Plans use their `Source`), immutable once set. `direct` has no `planIds`; Plans on one node must be approved, same project, same source, sharing workspace, review, acceptance, and delivery. One node represents one independent delivery; groups do not satisfy prerequisites.
- Prepare the workspace after prerequisite deliveries are satisfied. Isolate by default (`git-worktrees` for regular projects; `ontology-evolution` Git guidance for the ontology from the registered space branch). Edit the main checkout directly only when explicitly authorized. Keep the approved project Proposal in the worktree baseline.
- Record `targetBranch` and the actual `worktree`, then set `implementing`. See [Commands](commands.md) for syntax; `--confirm` is a write flag, not user authorization.

### 2. Implement and verify

- Implement, verify, and sync affected present-state docs and rules via `df-implement`. The coordinator checks edits and evidence before ticking tasks; check all linked Plans, agreed automated checks, present-state docs and applicable rules before handover.
- Commit what will be reviewed. Reuse passing results when content and environment still match; run only missing, affected, untrusted, or clean-candidate-required checks. Report actual commands and results — do not invent extra gates.
- Record `reviewCommit` and set `validating` (use a null commit only when there is genuinely no change).

### 3. Independent implementation review

- Hand over the full delivery baseline, exact `reviewCommit`, authorization source, and per-check evidence after the user confirms the reviewer. Do not merge or close before independent implementation review completes (pre-implementation Proposal/Plan review is optional, but formal delivery implementation review is required).
- The reviewer writes the verdict and latest round directly into the Proposal or Plan under [Review record location](#review-record-location). For Issue Direct, the reviewer returns the actual independent report; the coordinator records the disposed outcome and retrievable evidence in Graph `reviewResult` (reference in `note`), without inventing a Proposal, Plan or review field. Shared deliveries get one review and acceptance; staged deliveries follow partial-scope rules.
- Resolve findings:
  - **Blocker**: fix and verify;
  - **Warning**: fix and verify, or obtain explicit user acceptance.
- Once findings are resolved and necessary checks pass, record `reviewResult.status=passed` in Graph. Finalize the corresponding document field as `PASS` at approval or closeout.

### 4. Fixing issues found during acceptance

Passing review does not mean the user accepts the change or that manual verification will be smooth. Finding problems during acceptance is normal. **Rule of thumb: never make the user juggle two worktrees.**

- **Fix in place in the active worktree by default**: whether it is a product bug, UX problem, missing scaffolding, or a broken dev script (like `dev.sh`), fix it right where acceptance is happening in its own atomic commit (e.g. `fix(dev): ...`). Only **completely unrelated new work** gets a separate worktree.
- **Scale re-review to actual impact — a new commit does not automatically void review**:
  - **Dev script / scaffolding / tooling fix** (does not change reviewed product behavior, interfaces, or contracts): separate commit, verify only the fix itself; **prior review remains valid, no re-review and no need to alter `reviewCommit`**.
  - **Bounded functional fix or small gap** (no design, key contract, or security boundary change): commit in the current worktree, rerun affected checks, explain the scope to the user; no automatic re-review if prior review still applies.
  - **Design, key contract, or security boundary change**: stop and ask the user whether to update the Proposal and arrange targeted re-review.
- Clear old `reviewResult` and `userAcceptance` in the same atomic Graph patch only when `reviewCommit`, `targetBranch`, the `planIds` set, or `worktree` path/branch/base actually changes, then restore what still applies after verification. Record the original review version and supplemental evidence. Documentation-only closeout within accepted scope needs no automatic re-review; this does not waive the required formal review or unresolved findings.
- **Decide trunk history at merge time**: a standalone `fix(dev)` commit can either squash in with the branch or be cherry-picked onto trunk separately at the user's choice — during acceptance, there is always just one worktree.

### 5. Integrate, verify, and close

- **Default order**: review passes → user accepts (tracked separately from technical verification) → user authorizes merge → **squash merge by default** onto the target trunk (`main`, etc., or the registered ontology space branch). Preserving history, editing trunk directly, reusing a worktree, or using a PR requires an explicit choice; do not push by default.
- **Verify what landed**: inspect the landed commit and content, then run the project's full local verification there. On failure, report that it landed but verification failed; do not close out, auto-revert, or merge again.
- **Merge before acceptance** (only if explicitly requested): review passes → merge → full trunk verification → user acceptance. Do not mark `done` beforehand; because a merge produces a normal commit, ordinary sync does not distinguish accepted vs unaccepted commits, so ask before syncing. On rejection, preserve state and follow the user's call; after acceptance, land only closeout docs (never re-merge code).
- **Closeout** (**only when the user explicitly confirms acceptance and closeout and all required checks pass**; review pass, merge consent, or a working app alone does not authorize closeout):
  - Record `delivery` (`merged` with real `landedCommit`; `pr` with `prUrl`; `no-change` with no manufactured commit).
  - Finalize docs: keep `Verification: PASS — YYYY-MM-DD` (and `Review: PASS — YYYY-MM-DD` if pre-implementation review ran). Mark Plans `done` and move to `done/` while keeping their final `## Review and Verification` section; move a Proposal to `implemented/` only when its entire approved scope has landed, removing its detailed review rounds so the archived design record stays lean. Verify any follow-up doc commit carries no unreviewed code.
  - When closing a fully delivered Proposal, before recording `done`, use the [`df-proposal` supersession guide](../../df-proposal/references/supersession.md) to check the new Proposal’s stated replacement relationships against what landed. Keep and cross-link partial supersessions. For an archive candidate, tell the user which older Proposal qualifies and why; archive only with explicit authorization. Otherwise retain it, mark the supersession, and report that it was not archived. Moving a Plan into `done/` or closing a Proposal does not authorize archiving an older Proposal.
  - While the worktree still exists, record `done` and verify the doc and Graph snapshot are committed. After confirming the landed commit matches the branch content (zero unlanded code diff) and full verification passed, closeout authorization covers removing temporary files, the worktree, and the local branch — including squash-merged branches (use `git branch -D` / `--delete-branch` when ancestors differ; do not leave completed proposal branches behind). Finally remove the completed node and commit the updated Graph. If cleanup fails, keep the `done` node and evidence and retry only the failed step.
  - Abandon an unfinished node only on explicit user request: commit its last real state and abandonment basis before removal, then commit the Graph. Never infer rejection or bypass unmet prerequisites.

## Review record location

| Review object and stage | Sole write-back location |
| --- | --- |
| Proposal design review before a delivery workspace is assigned | That Proposal on its owning repository's integration branch |
| Project or ontology Proposal with an assigned delivery workspace (including design re-review, Direct implementation review, and re-review during acceptance) | The same Proposal in the actual delivery worktree and branch; for authorized non-isolated work, use the actual implementation branch |
| Plan pre-implementation or implementation review | The corresponding Plan for this delivery in the space-root repository; a shared delivery still has one review |
| Issue Direct implementation review | Actual independent report, with conclusion and evidence reference recorded by the coordinator in Graph; no invented document |

During implementation, the coordinator and reviewer maintain the Proposal and its review record at the location above and integrate it with the delivery; do not write back early to the same-named Proposal in the main checkout. A product umbrella Proposal does not carry implementation reviews in place of its project child Proposals. Do not duplicate Plan implementation review in its source Proposal. Flow Graph remains in the space-root repository.

Locate registered deliveries using Graph `source` / `planIds` and `worktree`. The coordinator supplies the reviewed version, review workspace, branch and record file. The reviewer checks the target and writes the latest result directly; the coordinator commits at normal delivery milestones. Report mismatched targets, conflicting edits or missing write access rather than editing another checkout.

## Git checkpoints for delivery records

The coordinator commits each verified milestone locally without asking each time (a local commit saves progress; it does not authorize starting work, merging, pushing, installing, restarting, or releasing). Commit candidates before review handover. Proposals belong to their owning repo; Plans and `.wopal-space/flow-graph.json` belong to the space root. CLI/SDK read and write Graph data, not Git.

| Milestone | What to commit |
| --- | --- |
| Proposal / Plan approval | Approved document |
| Queue, start, rework | Approved source, Graph status, branch/worktree identity |
| Implementation, handover, review | Code/doc changes, `validating` + `reviewCommit`, review and fix evidence |
| Acceptance, landed verification | Actual outcomes, evidence, and versions (failures included) |
| Closeout or abandonment | Final docs and Graph; commit again after removing the node |

- **Review records**: keep only the latest verdict and details per stage. Re-review updates them directly, without a separate commit or waiting for the coordinator to save the previous round. Verify the approved source is committed before queueing.
- **Keep commits clean**: do not commit on every tool call or create empty commits. The Graph is a single file — check `revision`, disk, diff, and staged content before committing, and check `HEAD` afterward. Coordinate concurrent edits or conflicts; never overwrite.
- **Multi-repo failure recovery**: repos commit separately. If one fails, preserve state, report what committed vs what did not, pause dependent steps, and reconcile Git/docs/Graph before repairing; never replay succeeded steps or overwrite from old snapshots.

## Git safety

1. **Check before writing**: confirm the target branch, workspace state, and no overlapping uncommitted edits. Stop and report if unsure — do not `stash`, `reset`, or overwrite.
2. **Prohibited commands**: `git reset --hard`, `git clean -fd`, `git checkout -- .`, unauthorized `git stash`, `git push --force`, and history rewriting (ontology sparse-checkout rules live in `ontology-evolution`'s `references/ontology-git.md`).
3. **Only stage owned files**: exclude unrelated cleanup, temp files, build output, and credentials (commit acceptance-blocking fixes separately as described above).
4. **Verify after acting**: exit code 0 is not enough — inspect the ref, `git status`, and file contents after commits, merges, or switches.
5. **Stop and ask the user**: merge conflicts, unexpected branch advances, discarding unmerged commits, deleting branches/worktrees, touching shared repos, or pushing. Never auto-pick a conflict side.

Before ontology Git work, read `ontology-evolution`'s `references/ontology-git.md` for sparse scope, assembly references, and cleanup. Verify squash merges by landed content rather than ancestry, and do not delete the source branch just because a merge succeeded.
