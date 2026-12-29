# Plan Authoring Guide

A Plan organizes one delivery in one project. Reviewers and implementers use it to understand the authorized goal, the work, and how to check the result. Say what the tasks must achieve and which boundaries they must respect. Leave the details of the implementation to the implementer.

## Create, optionally review, and approve

1. **Start from an authorized source.** Write a Plan from an approved proposal with `Delivery: plan`, or a settled-design project Issue for which the user explicitly asked to use a Plan. An ontology Plan comes only from an ontology proposal. Use the approved goal and verification approach; add the tasks, their order, and who does what without rewriting the design. New Plans start with `- **Status**: proposed` and `- **Verification**: PENDING`; omit `- **Review**` unless a pre-implementation review runs.
2. **Check the format; pre-work review is optional.** Run `verify-plan.py <Plan path> [--project <id>] --require-review-fields`. The user decides whether to run pre-implementation Plan review and who reviews (never send automatically). When arranged, `df-proposal-review` checks task coverage, ordering, and verification, and writes `- **Review**: PASS | REVISE | BLOCK — YYYY-MM-DD` and `## Review`; they do not approve the Plan for the user. If the user approves directly without review, leave `- **Review**` omitted.
3. **Queue the Plan after user approval.** After user approval: if a pre-implementation review ran, resolve findings, remove `## Review`, and keep `Review: PASS — YYYY-MM-DD`. Set `Status: approved`, commit the approved Plan, and register it in Flow Graph (and commit the Graph). Subsequent user-directed edits never downgrade a passed `Review` or auto-return `Status` to `proposed`; only an explicit user return pauses work relying on that approval.
   Apply the [dev-flow formal delivery check](../SKILL.md#formal-delivery-check) before reporting approval and registration complete.
4. **Review the result and close.** Verify each task and report the actual candidate and evidence when the delivery is ready. Follow the [code delivery guide](delivery.md) for independent implementation review, disposition of findings, acceptance and integration. Work started from a Proposal or a Plan requires this review, even when it only makes small edits to skill guidance, docs or tests. Direct assignments within settled design without a Proposal or Issue source follow implementation and verification under `dev-flow` without a Plan or mandatory independent review. Issue Direct has no Plan but requires formal delivery review. Editing existing documentation incidentally does not put that work on a Proposal or Plan path. The reviewer writes `Verification` and the current detail; a Plan shares its delivery review, and partial scope belongs in the staged proposal detail. After all conditions pass and the user authorizes closeout, record Plan `Status: done`, move it to the project’s `done/`, finalize `Verification: PASS` (retaining the final `## Review and Verification`), and complete the Graph record and cleanup.

The Plan keeps its own approval and tasks. It does not duplicate the implementation, validation, or Git fields. A Flow Graph node can link multiple approved Plans from the same project, source, and workspace, with one acceptance and one delivery. Use the Graph for prerequisites across deliveries and task order for work within a node.

Store Plans under `.wopal-space/plans/<project-name>/`, or `.wopal-space/plans/.wopal/` for ontology. Keep the same name when moving a Plan to `done/`. Do not bulk-migrate historical Plans.

## `wopal-plan/v1` document format

The CLI query parser and the Python validator use the same conventions for shared fields; pseudo-markers inside fenced code blocks (```` ``` ```` / `~~~`) are ignored.

```markdown
# <plan-name>

- **Format**: wopal-plan/v1
- **Project ID**: <projectId>
- **Source**: <locator>
- **Design Source**: <ref>
- **Status**: proposed
- **Verification**: PENDING

## Goal
...
```

Header rules:

- The first level-1 heading `# <title>` is the Plan `title`; missing or empty is invalid.
- Metadata must be top-level list lines `- **<Key>**: <value>` immediately after `# <title>` and before the first level-2 heading `## `.
- The four known keys `Format`, `Project ID`, `Source`, `Design Source` may appear at most once each; duplicates report `PLAN_FORMAT_INVALID` and the parser must not choose one value.
- `- **Format**: wopal-plan/v1` is required. Historical files missing `Format` are silently skipped by `plan list` and report `PLAN_LEGACY_FORMAT_UNSUPPORTED` when viewed directly; unknown `Format` values report `PLAN_FORMAT_UNSUPPORTED`.
- `- **Project ID**: <projectId>` is required and must equal the project derived from the file directory (`projects/<name>` for ordinary projects, `.wopal` for the ontology); mismatch reports `PLAN_FORMAT_INVALID`.
- `- **Source**: <locator>` is required and allows only:
  - `proposal:<projectId>:<yyyy-mm-dd-slug>`, where `<projectId>` must equal this file's `Project ID`; cross-project sources report `PLAN_FORMAT_INVALID`;
  - `issue:<host>/<owner>/<repo>#<number>`, ordinary projects only; `Project ID` `.wopal` forbids Issue sources.
  - `proposal:product:...` and `request:...` are forbidden as Plan sources.
- `- **Design Source**: <ref>` is optional; it may be omitted or carry a design-basis note, and the parser does not require the disk target to exist.

Additional header fields checked by `verify-plan.py`:

- `Status` is required on newly written Plans (`proposed`, `approved`, or `done`).
- `Review` is **optional**: omit it completely when no pre-implementation review occurred (do not write `PENDING` or `SKIPPED`). When reviewed, the reviewer writes `PASS / REVISE / BLOCK — YYYY-MM-DD` and `## Review`; approval removes `## Review` and retains `PASS — YYYY-MM-DD`. Subsequent edits never overwrite or downgrade a passed `Review`.
- `Verification` is **required** on newly written Plans: starts as `PENDING`, updated by the reviewer to `PASS / REVISE / BLOCK — YYYY-MM-DD` with `## Review and Verification`, and finalized to `PASS — YYYY-MM-DD` on `done` (keeping the final `## Review and Verification` section in the archived Plan). Cannot be skipped; `Verification` is not user acceptance.
- Keep only the latest detail section per stage, starting with a single `- **Verdict**: PASS|REVISE|BLOCK` line. Unresolved `REVISE`/`BLOCK` on `proposed`/`approved` requires its retained detail and cannot stand on `done`. A Plan is one delivery; partial-scope records (`- **Scope**: partial — <covered range>`) belong in a staged Proposal's `## Review and Verification`, not in a Plan.
- Run `--require-review-fields` on new or updated Plans to validate `Status`, `Verification`, optional `Review`, and detail consistency (legacy documents remain compatible under default scans without backfilling). A passing script proves format only, never approval or design correctness.

Task and checkbox rules:

- Task headings match exactly `### Task <id>: <title>`; `<id>` matches `^[A-Za-z0-9][A-Za-z0-9_-]*$`, is case-sensitive, and must be unique within the Plan; duplicates report `PLAN_FORMAT_INVALID`.
- Zero Tasks (for example a newly created Plan skeleton) are allowed. Each Task block runs from its heading to the next heading of the same or higher level.
- Progress markers must match the whole line `- [ ] Done` or `- [x] Done` (`x`/`X` both complete; default incomplete); more than one Done marker in one Task block reports `PLAN_FORMAT_INVALID`.
- Parsing outputs `tasks: [{id, title, completed}]` and `taskSummary: {total, completed}`. Use the same accepted and rejected examples to check agreement on the fields shared by `wopal space plan list/view` and the Plan validator.
- planName is the file basename without `.md` and must match `^[a-z0-9][a-z0-9._-]*$`; it is preserved when moved into `done/`. Names must be lean and understandable, and stay stable after submission because they are the Flow Node `planIds` link key.

## Writing style

Start from the [Plan template](../templates/plan.md).

Write Plan content in the user's preferred language while keeping required headings, field names, and `wopal-plan/v1` syntax unchanged. Prefer plain, direct language a human reviewer can understand without implementation detail. Use exact technical terms only where precision requires them — especially `Design Source`, `Interface`, `Constraints`, commands, identifiers, types, and protocol names. Do not repeat the same fact in several places.

## Deriving a Plan from an authorized target

Choose the right basis for each Plan:

- Proposal-derived Plan: `Source` points to the current approved Proposal; `Design Source` and Tasks cite the Proposal's target clauses and unchanged governing DESIGN/contracts.
- Issue-derived Plan: `Source` points to the Issue inside settled design; Tasks cite the authorized Issue scope and applicable settled DESIGN.
- Unapproved proposals and Draft/Proposed DESIGNs are research references, not target authority; PRDs and Phases supply context and traceability, not direct implementation authorization.
- Do not reopen approved design decisions; route design changes to `df-proposal`. Approving the Plan is about the implementation arrangement, not approving a settled design again.

Derive Tasks against real code and entry points: every material changed contract has an implementation owner and falsifiable verification; affected existing invariants are verified too. A document gate does not prove runtime behavior.

## How to define contracts: Key Interfaces

`Interfaces` is the external-contract section. **Entry is a red line.**

- **What belongs**: interfaces that cross modules, cross projects, or face outward — CLI commands, API endpoints, events, schemas, exported types. **What does not**: module-private functions and internal helper types.
- **How precise**: signature + error codes + key semantics (idempotency, versioning, failure behavior). Write them in the project's own language — TS interface, Python type, JSON Schema — in code blocks.
- **Criterion**: a downstream consumer can write calling code and compatibility tests from this section alone.
- **Binding force**: when implementation reveals a signature, error code, or key semantic must change, stop and return to the controller; continue only if the issue resolves inside the authorized target, unchanged design constraints, and current Plan; otherwise return to the Proposal or user authorization.
- Keep top-level `Interfaces` for cross-Task or cross-module contracts; a Task-local contract goes in that Task's `Interface`, and Tasks reference top-level interfaces instead of copying them.

## How to write verification

A Plan does not own user-acceptance lifecycle; it writes verification clearly enough for implementation and independent review to prove results.

- Each Task has an independently runnable `Verify`: a real command or clear pass standard. Before implementation write behavioral criterion + pass standard ("what observable behavior the system shows, and what you see when it passes"); during implementation determine the real command and report it to the controller.
- A criterion must be able to catch a bad implementation. Entries that pass no matter what ("feature works", "build passes") are decoration.
- Automatable tests, lint, typecheck, static checks, and script assertions belong to verification; user-observed acceptance happens at the delivery node, not as a per-Plan acceptance gate.
- Put overall cross-Task gates under `## Verification`; Task-level verification goes in `Verify`, without repeating it in every Task.
- The Plan keeps task progress, `Verification`, and optional `Review` (present only when pre-implementation review ran). Flow Graph is the record for user acceptance and delivery-node status.

## How to split Tasks

One Task is one cohesive outcome or behavior group with an independent `Verify`. Start from implementation outcomes, not a preliminary "write DESIGN" Task, and do not split documentation consistency checks into a pseudo-delivery.

Check three things when splitting:

1. Is this one coherent outcome rather than a file list?
2. Does one implementation context hold it?
3. Can its result be verified independently?

`Pre-read` passes on investigation the Plan author already did: which key files/docs the implementer should read first, not a predicted edit list. Actual touched files are backfilled into `Done` after controller acceptance.

### Task-local Interface and Constraints

- `Interface` is optional: write it only for a contract this Task adds, changes, removes, or must preserve. Shared contracts go in top-level `Interfaces`; Tasks reference them.
- `Constraints` is optional: write only hard limits not already covered by `Design Source`, `Behavior`, or `Interface`.

### TDD decision rule

Set `TDD: true` only when all three hold:

1. the Task adds, fixes, or intentionally changes observable behavior;
2. the behavior can be stated as an automated assertion before implementation;
3. the test retains lasting regression value after the Task is done.

Typical `TDD: true`: business rules, validation/parsing/data transforms, state machines, API/CLI behavior, reproducible bug fixes.

`TDD: false` covers pure behavior-preserving refactors, obsolete-code deletion, move/rename/import cleanup, config/build/CI/metadata/dependency changes, UI layout/style changes, exploratory work, or wiring better checked by integration/smoke validation. `false` still requires real verification.

Deletion rule: when removing obsolete behavior, remove tests that only protected it; keep or update tests that still protect surviving contracts. New observable behavior created by deletion (for example an old command now rejected) may get TDD for that new behavior — never for "source code was deleted." Refactor rule: pure refactoring keeps behavior and tests green; when legacy code lacks a safety net, add characterization/regression tests first and do not manufacture a fake RED.

### Task example

```markdown
### Task T1: Email validation

**Design Source**: `projects/example/docs/DESIGN.md#validation-contract`

**Behavior**:
- Valid email is accepted.
- Empty or malformed email is rejected without throwing.

**Pre-read**: `src/validators/pattern.py`

**Interface**: `valid_email(value: str) -> bool`

**Constraints**: Reuse the existing validation style; do not change caller error handling.

**TDD**: true

**Verify**: `python -m pytest tests/validators -v`

**Done**:
Actually touched files: <backfilled by the controller after acceptance>
- [ ] Done
```

## Task field quick reference

| Field | Required | Meaning |
|------|------|------|
| **Design Source** | yes | Approved Proposal clause, Issue scope, or applicable settled DESIGN `path#heading` this Task implements; simple no-design work may use N/A |
| **Behavior** | yes | Observable outcome and important failure boundaries in plain language |
| **Pre-read** | yes | Files/docs the author confirmed worth reading first; N/A if none |
| **Interface** | optional | Task-local contract added/changed/removed or explicitly preserved |
| **Constraints** | optional | Hard implementation limits not already stated elsewhere |
| **TDD** | yes | true only under the rule above; false states a short reason |
| **Verify** | yes | Real command(s) or pass standard that verify this Task |
| **Done** | yes | `Actually touched files` + the single `- [ ] Done` / `- [x] Done` checkbox line |

## Ordering, dependencies, and parallel write sets

- Organize order through Task dependencies and write sets: parallel Tasks must have non-conflicting write sets; shared documents or shared interfaces are coordinated by the controller, never placed in the same wave with conflicting write sets.
- When delegation is needed, the `## Order and Parallel Write Sets` table assigns each Task to a currently available Agent with prerequisites and write set; the Agent column contains only a specific agent name.
- Multiple Plans in one Node share workspace, review, acceptance, and formal delivery; cross-Node dependencies record only real prerequisite deliveries, never Plan prose.

## Implementation handoff

The controller may implement directly or delegate; whoever implements loads `df-implement` first; do not copy the implementation skill into the handoff prompt.

Pass only the context needed for a delegated Task:

```
## Plan
Read the Plan and execute Task <id>:
<absolute path to the Plan document>

## Context
- Working path: <project/worktree absolute path>
- Baseline: <Flow Node baseCommit or delivery base>
- Follow project/module AGENTS.md

## Report
Return: Goal / Accomplished / Files / Verified / Task Verification Commands / Status
```

The Task already carries `Design Source`, Behavior, Pre-read, any task-local Interface/Constraints, and Verify. A delegated implementer returns only implementation evidence: actual touched files, Verify commands/results, and relevant verification commands; **does not commit code, edit the Plan, or tick Done**. The controller inspects the actual diff and independently runs Verify; failure returns for repair, and only after pass does the controller update Plan evidence, flip `- [ ] Done` to `- [x] Done`, and create the implementation commit. If the implementer is also the controller, keep the same order: implementation → controller check → Plan update/commit.

## Mechanical validation and quality review

- Read-only Plan document validation entry: `python3 .wopal/skills/dev-flow/scripts/verify-plan.py <Plan path> [--project <id>] [--require-review-fields]`; for a path that could be either a project ending in `done` or a parent project’s archive, pass `--project` with the actual project ID already resolved by the caller. `--require-review-fields` checks `Status`, `Verification`, optional `Review` (when present), and consistency with retained details, alongside `wopal-plan/v1` format, metadata uniqueness, Project ID and Source validity, Task ID uniqueness, and Done checkbox syntax.
- The validator performs mechanical checks only; it does not judge Design Source quality, TDD choice, Behavior wording, Interface/Constraints, or parallel write sets. When the user arranges a pre-implementation Plan review, the reviewer uses `df-proposal-review` in Plan mode; it does not re-approve design decisions of an approved Proposal. Without user confirmation there is no review and no automatic handover.
