---
name: dev-flow
description: >
  Coordinate development work: features, bugs, refactors, project Issues, Proposal approval, implementation setup, review, acceptance, integration, and closeout.
---

# dev-flow — Development Workflow

Keep three facts separate — never duplicate one in another:
- **Proposal**: **what** to build (goal, design, acceptance criteria).
- **Plan**: **how** to split it (task order, parallel scopes).
- **Delivery record (Flow Graph)**: **how far** it has gone (`pending` → `implementing` → `validating` → `done`).

Scripts verify records; they never decide for the user.

## Key terms

| Term | Meaning |
|---|---|
| `direct` | No Plan split; work in batches from the Proposal or Issue. **Controls Plan splitting only — never when to start.** |
| `plan` | Write and approve a task Plan before starting. |
| `pending` | Approved and queued; no worktree or coding started yet. |
| `Review` | Pre-work review (optional; user decides whether and who; omit if skipped). |
| `Verification` | Post-work independent review (required for formal deliveries). |

## 1. Classify the work

Read applicable DESIGNs and rules, then inspect how code actually runs. Accidental existing behavior is not a design decision.

| Situation | Action |
|---|---|
| Ordinary project, within settled design (bug fix, small tweak) | Proceed once authorized. Reuse a real Issue if present; never invent one. Viewing/creating/editing an Issue does not authorize coding. |
| Adding, changing, or overturning a design decision | Write a Proposal with `df-proposal`. Issues record problems; they never authorize design changes. |
| Ontology (`.wopal/`) change | Same design-change test; follow `ontology-evolution`; no Issues. |
| Goal, owner, or design basis unclear | Investigate first; ask the user to decide before starting. |

**Formal delivery registration**: work from an approved Proposal or an explicitly authorized ordinary-project Issue (whether `direct` or `plan`) requires a Flow Graph node, independent post-work review (`Verification`), and verification. Authorized changes within settled design with no Proposal or Issue source are done and verified directly with no registration (independent review only if requested).

## Formal delivery check

Before reporting approval/authorization, a delivery-record change, handoff, or stage completion on a formal delivery, run from the space root:

```bash
python3 .wopal/skills/dev-flow/scripts/verify-flow.py <target>
```

Pass flags per [command reference](references/commands.md#formal-delivery-check). Read-only: grants no authority, replaces neither tests nor review, and never runs suggestions. On failure, preserve state, fix only missing facts, and never replay succeeded steps. Source-free small fixes skip this check. Verify the saved `done` snapshot before deleting a node, and verify source plus saved Graph after.

## 2. Settle design and queue

- **Mode**: recommend `direct` first. Suggest `plan` only for complex coordination, parallel write sets, or long-running dependencies — not difficulty, project count, or staged verification. User picks.
- **Conversation rule**: ask delivery mode (`direct`/`plan`) and start timing (`pending` queue vs start now) separately.
- **Write-back**: before any formal review/re-review, confirm workspace, branch, and file path per [Review record location](references/delivery.md#review-record-location).

1. **Proposal**: use `df-proposal` to settle goal, scope, design, and verification criteria. Pre-work review (`df-proposal-review`) is optional and never triggered automatically. User approves and picks `direct` or `plan`. Settled-design Issues skip Proposals — confirm auth, verification, and `direct`/`plan`.
2. **Plan (`plan` only)**: write from an approved `plan` Proposal or an ordinary-project Issue where the user asked for a Plan. Run `verify-plan.py <path> [--project <id>] --require-review-fields`. Pre-work Plan review is optional; approval covers execution order, not re-approving design.
3. **Queue (`pending`)**: register approved `direct` Proposals, approved Plans, or authorized `direct` Issues as `pending` by default (unless deferred); never register drafts or unauthorized Issues. **Stay at `pending` — no worktree or coding — until the user explicitly says to start.** Commit approved docs and Graph in their owning repos.

**Ownership and dependencies**:
- Proposal owns design/`Status`; Plan owns task checkboxes; header `Review` (optional; later edits never downgrade `PASS`) and `Verification` (starts `PENDING`, closes at `PASS — YYYY-MM-DD`; remove detail on Proposal closeout, keep final `## Review and Verification` on Plan closeout) never substitute for user approval or acceptance.
- Approved Plans may share one node only when they share project, source, workspace, review, acceptance, and delivery; different sources stay separate.
- Edges denote real prerequisites only — groups and checkboxes do not satisfy them. Follow acyclic cross-project order; undelivered candidates are not satisfied prerequisites, and independent nodes never wait on each other.

## 3. Implement

- **Start**: once prerequisites hold, verify branch and baseline, create an isolated workspace (`git-worktrees` / `ontology-evolution`), then set `implementing`. Editing the registered checkout requires explicit user authorization.
- **Execute**: follow `df-implement` to build, test, and sync affected present-state DESIGNs and rules. Verify delegated evidence before ticking tasks. Auto-commit verified milestones locally (local commit ≠ merge or release). Never hand over unfinished or unverified work.
- **Mid-flight design change**: ask the user first, then update Proposal before code, tests, Plans, and DESIGNs. User-directed edits to an approved Proposal/Plan never revoke approval or downgrade `Review: PASS`; user decides whether to re-review or withdraw. Re-verify affected evidence only.

## 4. Review, integrate, and close

1. **Post-work review (`validating`)**: record candidate commit, set `validating`, confirm reviewer with user, and hand over. Reuse trustworthy results for unchanged content/env (commit alone does not require reruns); rerun only missing, invalidated, or clean-candidate-required checks. Fix and verify Blockers; fix or get user acceptance on Warnings. See [code delivery guide](references/delivery.md).
2. **Acceptance and merge**: default is accept before merge (small agreed human checks only). If user asks for trunk acceptance, pass review → merge → trunk verify → accept. Fix acceptance bugs, UX issues, scaffolding, or broken dev scripts **in place in the active worktree** in separate commits (no second worktree); scale re-review to impact (tooling-only fixes keep prior review valid).
3. **Verify landed commit**: integrating agent runs full local verification on the actual landed commit (projects → mainline; ontology → registered space branch). Unmerged PR ≠ delivery. On failure, keep state and report progress — do not mark `done` or merge twice.
4. **Close after user approval**: once verified and user confirms acceptance and closeout, check Proposal supersession and finalize docs per [code delivery guide](references/delivery.md#5-integrate-verify-and-close). Commit full Graph snapshot with `done`, safely clean up worktree, branch, and temp files, then remove the node and commit Graph. Partial delivery never moves the whole Proposal; blocked cleanup keeps `done` and evidence.

Ends at merge, verification, and closeout. Release/deploy follow project rules; post-release issues restart at Step 1.

## References

| Task | Guide |
|---|---|
| Write a Plan, parallel work, review, or archive | [Plan guide](references/plan-guide.md) |
| Workspace, verify, merge, or resume closeout | [Code delivery guide](references/delivery.md) |
| Issue ownership, query, or updates | [Issue guide](references/issue-guide.md) |
| Commands and error recovery | [Commands](references/commands.md), [Troubleshooting](references/troubleshooting.md) |
