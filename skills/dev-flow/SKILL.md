---
name: dev-flow
description: >
  Coordinate development work: feature requests, bugs, refactors, project Issues, Proposal approval, implementation arrangements, review, user acceptance, integration, and closeout.
---

# dev-flow — Development Workflow

Use this skill to coordinate implementation, integration and closeout. **The proposal says what to build, the Plan says how to organize the work, and the delivery record shows how far it has actually gone.** Each keeps its own facts. Scripts do not make decisions for the user.

## Identify the work first

Read the applicable design and engineering rules, then check how the system actually behaves. Proceed under the settled design only when it covers the whole request. An accident of the current implementation is not a design decision.

| Situation | What to do |
|---|---|
| Bug fix or internal change within a project's settled design | Proceed directly once authorized. Use a real Issue if there is one; do not invent one. Viewing, creating, or maintaining an Issue does not authorize implementation. |
| A design decision must be added, changed, or overturned | Use `df-proposal` to discuss and write the proposal. An Issue can record the problem, but it cannot authorize a design change. |
| Ontology bug or capability improvement | Apply the same design-change test: proceed directly within settled design under explicit authorization; use an ontology Proposal for design changes. Consult `ontology-evolution`; do not use Issues. |
| The goal, owner, or design basis is unclear | Investigate first. If a decision belongs to the user, state what needs deciding and wait before starting work. |

## Identify the delivery path first

Work started from an approved Proposal or an explicitly authorized ordinary-project Issue, Direct or Plan, is a formal delivery: register it and require independent implementation review and verification. The user decides whether to arrange pre-work Proposal or Plan review and who reviews. Direct delivery omits the Plan.

Explicitly authorized optimizations, fixes, or maintenance within settled design in ordinary projects or the ontology without a Proposal or Issue source proceed directly with verification, without a new Proposal, Plan, or Flow Graph entry; independent review is required only when separately arranged by the user.

## Formal delivery check

For formal deliveries, before reporting approval/authorization, a delivery-record change, implementation handoff or stage completion, run `python3 .wopal/skills/dev-flow/scripts/verify-flow.py <target>` from the space root. Supply necessary authorization, deferral or dependency context under the [command reference](references/commands.md#formal-delivery-check). Resolve omissions in this delivery and recheck; report normal waiting as such. The check is read-only: it neither authorizes actions nor replaces technical verification or independent review, and never executes suggestions. Preserve actual records on failure, correct only missing facts, and do not replay successful operations. Source-free temporary fixes do not need the check. Check the saved done snapshot before node removal and the actual source and saved Graph after removal.

## Formal delivery: agree on the goal, then the arrangement

Recommend `direct` first: no Plan split; once started, implement and verify the Proposal in batches. Recommend `plan` only when execution genuinely needs separate task organization (such as complex coordination, parallel write sets, or long-running dependencies); technical difficulty, project count, or staged verification alone is not a reason. The user chooses the delivery mode. In conversation, keep delivery mode (`direct` = no Plan vs `plan`) separate from start timing (queue as `pending` vs start immediately); never translate `direct` in a way that implies immediate execution.

For every formal review or re-review, resolve the write-back workspace, branch and file path under [Review record location](references/delivery.md#review-record-location).

1. **Settle the proposal.** Use `df-proposal` to record the goal, scope, decisions, and verification. For each important change, say what to check, how, who runs it, and what counts as passing. Pre-implementation review (`df-proposal-review`) is optional and decided by the user: the coordinator may ask whether to review and who should review, or the user may approve directly without adding a `Review` line (never send for review automatically). The user approves the proposal and chooses `direct` (no Plan) or `plan` (organize the work with a Plan). An Issue within settled design needs no invented proposal; confirm implementation authorization and verification, and the user's Direct or Plan choice.
2. **Organize tasks when using a Plan.** Write a Plan from an approved proposal with `Delivery: plan`, or a settled-design project Issue for which the user explicitly asked to use a Plan. Describe the tasks, their order, who may change what in parallel, and how each result will be checked. Run the read-only Python validation (`verify-plan.py <Plan path> [--project <id>] --require-review-fields`). Pre-implementation Plan review (`df-proposal-review`) is optional and decided by the user; omit `- **Review**` if not reviewed. The user approves the Plan (approving how to carry out the work, not re-approving the design). Direct work has no Plan or Tasks.
3. **Record the delivery when it is queued.** Register an approved Direct Proposal, approved Plan or explicitly authorized Issue Direct as a `pending` Flow Graph node by default, without separate queueing approval; wait if the user explicitly defers. Do not register drafts or Issues without implementation authorization. Approving a Proposal (including with `Delivery: direct`) queues it as `pending` only — do not create a worktree or move to `implementing` until the user explicitly asks to start. Commit approved documents and Graph records in their owning repositories under the [Git checkpoint rules](references/delivery.md#git-checkpoints-for-delivery-records).

| Where to look | What it tells you |
|---|---|
| Proposal | The goal, design decisions, verification approach, and proposal status. |
| Plan | The tasks and checkboxes. `Status` is `proposed / approved / done`; check the linked delivery record to see whether implementation or validation is underway. |
| Proposal or Plan header | `Review` (optional) records pre-implementation review only when performed — omit it otherwise, and never downgrade a passed `Review` on later edits. `Verification` (required for Proposal/Plan deliveries) starts as `PENDING`, records independent implementation review, and finalizes to `PASS — YYYY-MM-DD` at closeout (removing temporary detail sections). Passing review never substitutes for user approval or acceptance. |
| Flow Graph | One node per independent delivery: `pending` (waiting to start), `implementing` (in progress), `validating` (validation and integration), `done` (closed). Proposals and Plans are sources or linked documents, not nodes. |

Multiple approved Plans can share a node when they have the same project, source, workspace, implementation review, acceptance, and delivery. Keep different sources separate. Edges between nodes represent real delivery prerequisites; group membership and task checkboxes do not satisfy them. Follow the Proposal's acyclic cross-project delivery order and acceptance boundaries; do not count an undelivered candidate as a satisfied delivery prerequisite or make independent nodes wait on one another's acceptance. This applies to all formal deliveries. Direct assignments within settled design without a Proposal or Issue source use existing authorization and verification without a Flow Graph entry.

## Implementation: check the result before ticking the box

- Once prerequisites are met, verify the target branch and baseline, prepare the workspace, and record `implementing`. Isolate by default: use `git-worktrees` for regular projects and the Git guidance in `ontology-evolution` for the ontology. Work in the registered checkout only with explicit authorization. For issues blocking acceptance in an active worktree, reuse that worktree (see [Code delivery guide](references/delivery.md#4-fixing-issues-found-during-acceptance)).
- Use `df-implement` to implement the change, run the agreed automated checks, and update affected present-state designs and engineering rules. When work is delegated, the implementer returns changes and evidence; the coordinator verifies them before ticking tasks. For direct work, Plan work, and authorized small fixes, the coordinator commits each verified milestone locally without asking again. A local commit is not integration or release. Do not submit unfinished work or work missing required checks as ready for implementation review.
- Ask the user before changing the design, scope, or acceptance criteria. Update the proposal first, then the implementation, tests, affected Plans, and present-state design. An approved proposal or Plan can change at the user's direction without revoking approval or downgrading a passed `Review`; the user decides whether to re-review or explicitly return it to an earlier state. Recheck affected implementation evidence as needed.

## Review, integrate, and close

1. **Hand over implementation review.** Once formal delivery implementation and its agreed checks are complete, record the actual candidate commit and enter `validating`. Report the candidate and evidence, confirm the reviewer with the user, and hand over. Reuse trustworthy results for the same content and applicable environment. Run only missing or invalidated checks and checks the project explicitly requires on a clean candidate; a commit alone does not require a rerun. Resolve and verify Blockers; correct and verify Warnings or obtain explicit user acceptance. The review stage can then pass. See the [code delivery guide](references/delivery.md) for review applicability and closeout records.
2. **Get user acceptance and authorization to integrate.** By default, the user accepts the change before authorized integration. Ask the user to perform only the small checks agreed in advance that need human judgment. If the user explicitly wants to accept on the target branch, pass implementation review first, then integrate, run verification on that branch, and ask for acceptance. If acceptance turns up bugs, UX issues, missing scaffolding, or broken dev scripts, fix them **in place in the active worktree** in their own commits rather than opening a second worktree; scale re-review to actual impact (non-product tooling fixes keep the prior review valid).
3. **Verify the commit that actually landed.** The agent responsible for integration runs the project's full local verification on that commit. Regular projects integrate into their target mainline; ontology work integrates into the registered space branch. An unmerged PR is not delivery. If a step fails, preserve the actual state and say how far the work got; do not mark it done or merge twice.
4. **Close only after the user says so.** Once all applicable checks pass and the user explicitly confirms acceptance and authorizes closeout, check Proposal supersession and finalize the documents under the [code delivery guide](references/delivery.md#5-integrate-verify-and-close). Commit the full Flow Graph snapshot containing `done`, then safely clean up the worktree, branch and temporary files, and finally remove the completed node and commit the updated Graph. Partial delivery does not move the whole proposal. If cleanup is blocked, retain the `done` node and the actual workspace evidence.

This workflow ends at integration, verification, and closeout. Releases and deployments follow each project's design and engineering rules. For a problem found after release, start at the development entry point again: decide whether it is a fix within the settled design or needs a new proposal.

## Read these when you need the details

| Task | Reference |
|---|---|
| Write a Plan, organize parallel work, or handle review, approval, and archiving | [Plan guide](references/plan-guide.md) |
| Prepare a workspace, verify, integrate, or resume unfinished closeout | [Code delivery guide](references/delivery.md) |
| Resolve Issue ownership, query, or update an Issue | [Issue guide](references/issue-guide.md) |
| Look up commands or recover from errors | [Commands](references/commands.md) and [Troubleshooting](references/troubleshooting.md) |
