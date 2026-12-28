# Proposal Lifecycle, Fields, and Migration

`SKILL.md` gives the state-machine outline; this file supplies the complete fields, migration checklists, and judgement rules for each step. Read it when you need the exact move.

## 1. Root and ownership

A Proposal belongs to **one** root:

| Owner | Root | Applies when |
|---|---|---|
| Product | `docs/products/{product}/proposals/` | The decision shapes product positioning, capability boundaries, or a convention shared across projects |
| Project | `projects/{project}/docs/proposals/` | The decision affects a single project or some of its modules |

Ontology is a single project at `.wopal/docs/proposals/`. A project Proposal designs, authorizes, and accepts changes in one project only. A product Proposal coordinates a multi-project goal; each project has its own approved child Proposal. Links to dependencies grant no write authority.

### Writing a cross-project link

Anchor the target at the **space root** and descend through the space's own directory names, so the link survives the checkout moving between a repository root and a worktree:

```text
# from projects/wopal-gateway/docs/proposals/implemented/feature/x.md
../../../../../../projects/ellamaka/docs/proposals/implemented/architecture/2026-11-27-y.md
#  ^ climb to the space root   ^ then descend through space-level names
```

After climbing out with `../`, the next literal segment must be a space-level directory — `projects/`, `docs/`, `.wopal/`, `labs/`, or `scripts/` — never a sibling repository name reached in one jump. `../../../../../ellamaka/...` and `../../../../../../ellamaka/...` are the same defect: they assume a particular nesting depth between the repository and the space, which a worktree checkout relocates. The space root itself is stable because it is the directory that holds `.wopal-space/`, and a worktree root is always a repository root.

A link that climbs into the space and then descends stays verifiable; a link that jumps straight to a sibling repository name does not. The checker enforces the anchored shape: a relative target that escapes this repository is rejected as `LINK_UNANCHORED_CROSS_PROJECT` unless it climbs exactly as many levels as separate the file from the space root and then descends through a real space-level name. The error states the expected depth, so the fix is mechanical. Prefer the anchored form even where a sibling path would happen to resolve.

Anchor cross-repository links from ontology records at the registered `.wopal` depth. The verifier recognizes an isolated ontology checkout by its matching Git common directory and uses the same depth, not the extra `.worktrees/<name>` segment. Old `docs/evolutions/` records live only in Git history and are not inputs to the new format. When restoring an old proposal with lasting value, use the new format, keep the design and its reasons, and identify the verifiable historical source. Do not invent approval or review records.

## 2. Paths

```text
<proposals-root>/{lifecycle}/{class}/yyyy-mm-dd-<slug>.md
```

- `lifecycle ∈ {proposed, implemented, rejected, archived}`
- `class ∈ {feature, bug-fix, simplification, architecture, process, testing}` — feature: new capability; bug-fix: defect correction; simplification: removal or reduction; architecture: runtime structure and ownership; process: tooling, policy or workflow; testing: test infrastructure and strategy.
- The date is the **first-proposed** date. Migration and archiving never rename the file.
- The slug is lowercase kebab-case, 2–4 words, naming the decision rather than the document type.
- No status or version suffix (`-v2`, `-approved`, `-final`).

### Forbidden

| Forbidden | Why |
|---|---|
| Singular `proposal/` directory | Sitting next to `proposals/` creates two sources of truth |
| Unknown class directories (`refactor/`, `misc/`, `other/`) | Classification is enforced by a closed set; invented classes make search unreliable |
| Centralized `INDEX.md` | It duplicates the path metadata and makes every unrelated change contend over one file |
| `.i18n.yaml` bilingual triplets | This space does not pair languages; one decision, one language |
| `archived/implemented/` nesting | Only implemented records are archived; the level is implied |

## 3. Header

```markdown
# <Title>

Status: proposed

- **Class**: architecture
- **Created**: 2026-11-22
```

`Status` stands on its own line before the first body section, prefixed exactly `Status: `, and a file carries exactly one: two status lines mean two claims about the same record, which the verifier rejects. The verifier uses that line to cross-check lifecycle against directory. `Class` and `Created` are required on every formatted file — without `Class` the class-versus-directory check has nothing to compare, and `Created` is the date the topic was first proposed.

### Allowed values per directory

| Directory | Allowed `Status` |
|---|---|
| `proposed/` | `proposed`, `approved` |
| `implemented/` | `implemented` |
| `rejected/` | `rejected — <one-line reason>` |
| `archived/` | `implemented` (plus `Archived: YYYY-MM-DD`) |

An `archived/` record is **not** rewritten to `Status: archived`: archiving adds a date line only and freezes the body and status as they were.

### Approval fields

A file with `Status: approved` needs both fields, and missing either means it is not authorized:

```markdown
- **Approved**: 2026-11-22 — <approver>
- **Delivery**: direct
```

- `Approved`: the date and who made the call, written `YYYY-MM-DD — <approver>`. A non-calendar date or an unnamed approval fails the check.
- `Delivery`: `direct` or `plan` only, chosen by the user.

Scope and explicit exclusions are defined once inside `## Proposal` (and `## Decision` after migration) rather than duplicated in the header. The script checks field presence and shape, but **a passing check does not prove anyone approved** — approval is the user's decision; the agent only records it after explicit confirmation.

### Review and Verification fields

`- **Review**: ...` (optional) records pre-implementation review; `- **Verification**: ...` (required on new Proposals) records post-implementation independent review and verification. Keys and values stay in English:

- **`Review` (optional)**: Omit `- **Review**` completely when no pre-implementation review occurred — do not write `PENDING` or `SKIPPED`. When reviewed, the reviewer writes `PASS / REVISE / BLOCK — YYYY-MM-DD` and records details in `## Review`. Approval removes `## Review` and keeps `Review: PASS — YYYY-MM-DD`. Subsequent user-directed edits never erase or downgrade a passed `Review`; whether to re-review is strictly the user's decision, and only a new review round replaces `Review`.
- **`Verification` (required for formal Proposal/Plan deliveries)**: Starts as `PENDING` on new drafts and approved records awaiting implementation review. The reviewer writes `PASS / REVISE / BLOCK — YYYY-MM-DD` with `## Review and Verification` (stating checked version, verification results, and unverified items). Final closeout removes the detail and records `Verification: PASS — YYYY-MM-DD`. Cannot be skipped.

For a partial delivery, add `- **Scope**: partial — <covered range>` directly after `- **Verdict**:` in `## Review and Verification`; whole-proposal `Verification` stays `PENDING` until full delivery passes. A detail section's first non-blank line must be a single `- **Verdict**: PASS`, `REVISE`, or `BLOCK` line; an unresolved `REVISE` or `BLOCK` on `proposed`/`approved` requires its retained detail and cannot stand on `implemented`. Header results remain through closeout; user acceptance is tracked separately. Do not bulk-backfill legacy documents (default tree scans tolerate historical `Review: PENDING` / `Review: SKIPPED` and legacy extra header bullets).

### Archive fields

```markdown
Status: implemented
Archived: 2026-11-22
```

`Archived` sits immediately below `Status: implemented` — the next line, not merely somewhere in the header — fixed at `YYYY-MM-DD`. It is the only content archiving may write.

A Proposal or Plan makes independent implementation review and verification mandatory, even for small documentation or test edits. Direct assignments within settled design without a Proposal or Issue source follow existing authority and receive verification; independent review and a new Proposal or Plan are not required. An authorized Issue Direct follows `dev-flow` formal delivery registration and review without creating a Proposal or Plan. Working on a skill document does not by itself make a task Proposal- or Plan-driven.

## 4. Body skeleton

### `proposed/` (including `approved`) — target state

Fixed entry and exit sections; `Design Decisions` is optional:

```markdown
## Problem
## Design Basis
## Proposal
…(0..N bespoke design sections)…
## Design Decisions
## Acceptance criteria
```

- `## Problem`: why this has to happen now. It must stand without the solution — a reader understands the pain before reading the proposal.
- `## Design Basis`: applicable design authorities, inherited constraints, and explicitly changed existing design.
- `## Proposal`: determinate and complete target design per `specification.md`; organize bespoke sections by domain.
- `## Design Decisions` (optional): rationale only. Record a choice here only when changing it would be costly, a future reader would find it puzzling without context, and real alternatives were weighed; state context, choice and reason in one to three sentences. Never restate behavior already stated in `## Proposal` — the target solution owns it. Put risk controls in target contracts.
- `## Acceptance criteria`: cover important contracts; a third party can judge met or unmet.

### Temporary review records

Pre-implementation review is optional and user-decided; never send a Proposal for review automatically. When arranged, the reviewer writes their own record in the designated business Proposal (implementers do not self-review; the coordinator does not transcribe results). Place the record at the end, before `## References` if present. Update the single section per stage to the latest result, starting with a single `- **Verdict**: PASS`, `REVISE`, or `BLOCK` line (for partial delivery, place `- **Scope**: partial — <covered range>` on the immediately following line), followed by findings and evidence. Do not record reviewer name, date, or round history in the section body. Use repository-relative paths and run `verify-proposals.py` after writing.

- `Status: proposed`: When pre-implementation review is requested, the reviewer writes `Review: PASS | REVISE | BLOCK — YYYY-MM-DD` in the header and details in `## Review`. If no pre-implementation review is requested, omit both `Review` and `## Review`.
- `Status: approved`: Independent implementation review is required for formal Proposal deliveries; the reviewer writes `Verification` and `## Review and Verification` (without touching `Review`), recording checked version, actual checks/results, findings, and unverified items. If the user requests an optional design re-review after approval, a temporary `## Review` may sit before `## Review and Verification` until that round closes.

Once findings are resolved and required verification passes, approval removes `## Review` (keeping `Review: PASS — YYYY-MM-DD` if reviewed), and closeout removes `## Review and Verification` (recording `Verification: PASS — YYYY-MM-DD`). Subsequent user-directed edits never downgrade a passed `Review` or auto-return `Status` to `proposed`.

Each formal review round is written by the user-confirmed reviewer. Resolve and verify the canonical workspace, branch, path, and reviewed version under [dev-flow review record location](../../dev-flow/references/delivery.md#review-record-location) before writing.

### `implemented/` — present tense

Fixed entry and exit sections; `Design Decisions` is optional:

```markdown
## Problem
## Design Basis
## Decision
…(0..N bespoke sections)…
## Design Decisions
## Consequences
```

Forbidden headings (their presence is a format error):

- `## Proposal`
- `## Plan`
- `## Migration plan`
- `## Acceptance criteria`

An implemented record describes delivered decisions. Retain the design basis and important decision rationale. `## Consequences` records only the material residual risks and costs that still constrain future work; it is not an acceptance log, does not copy test or gate results, and does not restate what was delivered.

### `## References` (optional, all lifecycles)

Record only reference sources outside this project, with a short note on what each contributed:

- External protocol specifications, standards, and vendor public API documentation.
- External open-source projects or materials researched and drawn from.
- Design or reference materials in other repositories within the workspace.

Do not put either of these here:

- This project's own DESIGN documents or Proposals — they belong in `## Design Basis` (or inline where relevant); never repeat them at the end.
- This project's own source code, test files, symbols, commits, Issues, Plans, or file inventories — those paths churn with refactors and would force edits to a frozen historical record.

Omit the section entirely when none of the three categories apply.

### `rejected/`

Keep the proposal-time structure (a `## Acceptance criteria` or `## Plan` is fine); the verdict is on the status line. When the rejection is retained for its guardrail value, the body should explain why the idea was tempting and why it ultimately fails.

### `archived/`

Keep the body and sections as they stood at archiving, plus the `Archived` line. Once frozen it need not satisfy any active skeleton rule, and its outbound links are not checked.

## 5. Migration checklists

### `proposed` → `approved`

1. Confirm target contracts, scope, and acceptance are finalized under the discussion guide, with no material open choice, and confirm explicit user approval and `Delivery` mode.
2. If pre-implementation review ran, resolve findings, remove `## Review`, and keep `Review: PASS — YYYY-MM-DD`. If no pre-implementation review ran, leave `Review` omitted.
3. Add `Approved` and `Delivery`, and set `Status` to `approved`.
4. **Keep the location**: the file stays in `proposed/<class>/`.
5. **Commit the approved Proposal at approval** on its owning integration branch so it enters the delivery baseline; save the Flow Graph separately when queueing.

### `approved` → `proposed` (only when the user explicitly asks to return)

Use this checklist only when the user explicitly asks to withdraw approval. Editing an approved Proposal or requesting another review does not return it to `proposed`:

1. Set `Status` back to `proposed`.
2. Remove `Approved` and `Delivery`.
3. Set `Verification` to `PENDING` and remove any inapplicable `## Review and Verification` detail. Keep any existing `Review: PASS — YYYY-MM-DD` untouched — do not overwrite it to `PENDING` or `SKIPPED`; only a new review round replaces it.
4. Keep the location.

While back at `proposed`, the Proposal no longer authorizes implementation; once ready, the user approves again via `proposed` → `approved`.

Staying in `proposed/` is deliberate: during delivery, Plans and sibling proposals point at the original path, and moving it breaks them. Present-state `DESIGN.md` / `DESIGN-<module>.md` (including `## References`) must never back-link to a proposal while it sits in `proposed/` or `rejected/`; DESIGN documents link only after it moves into `implemented/` (or sealed `archived/`).

### Maintain an `approved` Proposal before acceptance

Follow the pre-acceptance maintenance rules in SKILL.md. Integrate explicit user-authorized changes into the current Proposal preferably before code changes: scope, design basis, target design, acceptance criteria, and affected decision rationale and residual risks. Retain its path, status and baseline. Replace superseded statements rather than append a process log. Automated implementation cannot change authorization autonomously.

### `approved` → `implemented`

Preconditions: the approved scope is **fully** delivered, and the user has accepted it and explicitly authorized closeout.

1. Move to `implemented/<class>/` without renaming.
2. Set `Status` to `implemented`.
3. In the same change, rewrite the skeleton: `## Proposal` to `## Decision`; put the material residual risks and costs in `## Consequences`, remove planning-era headings, and retain the design basis and important decisions. Once final verification and acceptance pass, remove `## Review and Verification`, set `Verification` to `PASS — YYYY-MM-DD`, and keep `Review: PASS — YYYY-MM-DD` if pre-implementation review occurred (omit `Review` otherwise). Do not remove details early on partial delivery or while awaiting acceptance.
4. Convert the prose to the present tense; remove "planned", "pending", "v1 for now".
5. Sync the affected present-state DESIGN (`DESIGN.md` / `DESIGN-<module>.md`) in the same delivery and add the relative link inline at the sentence whose behavior the record justifies. DESIGN carries no decision-log section.
6. Repair every inbound link pointing at the old path.

Partial delivery does not migrate: it stays in `proposed/` with `Status: approved`, and delivery evidence states which part is done.

### Review final closeout before landing

After complete approved scope, independent implementation review and user acceptance, migrate the new Proposal as a separate record by default. Absorb it into an active implemented record only with explicit user confirmation of the target and retained content. Keep frozen history untouched. Commit closeout on the isolated source branch, or on the registered branch for non-isolated delivery. Before formal integration or finalizing closeout the controller checks:

1. The actual diff from `reviewCommit` to the closeout commit contains only authorized and accepted document finalization: Proposal migration or authorized consolidation, present-state DESIGN, GLOSSARY and related links. It adds no code, behavior, or design beyond the accepted target.
2. When consolidating, effective decisions, rationale, residual risks and costs all survive without conflicting claims; the commit message or existing delivery evidence names the absorbed Proposal, approval and acceptance evidence, and Git versions.
3. `verify-proposals.py` with the affected inbound-link scopes, `verify-docset.py`, and applicable rules gates pass. Pure documentation closeout needs no repeat implementation review. A substantive code, behavior or approved-design change blocks landing and returns to implementation, independent review and acceptance.

### `proposed` / `approved` → `rejected`

When the user explicitly abandons the entire undelivered Proposal, move it to `rejected/<class>/`, preserve its identity, record `Status: rejected — <one-line reason>`, and repair inbound links. Removing one Flow Node does not reject the entire Proposal. Preserve delivered decisions and verification evidence; do not automatically revert work or remove process artifacts.

Treat deletion of the record or process artifacts as a separate authorization and check preservation and inbound links. Deletion is not an alternative to the rejection transition.

### `implemented` → `archived`

Preconditions: the mission is complete and the record no longer guides daily work.

1. Move to `archived/<class>/` (no `implemented` level).
2. Insert `Archived: YYYY-MM-DD` below `Status: implemented`.
3. Change **nothing else**: no translation, no reordering, no fact updates, no link repair out of the record.
4. Repair or delete inbound links from active documents. Active prose may intentionally cite the archive as history, but the archive is not present-state authority.

Archive only superseded or inactive decisions with explicit user authorization. Archiving and deletion are different decisions; neither happens automatically.

### `implemented` → delete

Only when the whole decision has been fully absorbed by a new proposal, with every unique rationale, alternative, cost, verification method, and known gap carried over and every inbound link repaired. Check item by item; never rely on Git history as the only copy.

## 6. Inbound link maintenance

Scan for inbound links on every move, rename, and delete:

```bash
rg -n "<old filename or path fragment>" <docs-root>

# then let the verifier check the referring files as well
python3 scripts/verify-proposals.py <proposals-root> --link-scope <docs-root>
```

Handle three cases:

1. Links into present-state documents — retarget to the new path;
2. Links citing history — retarget into `archived/`, or drop;
3. Proposal-to-proposal links — repair in the same change.

The verifier checks relative outbound links in non-frozen directories and local inbound links inside the same tree. `--link-scope <docs-dir>` extends the scan to the documents that cite proposals — pass it once per directory (repeatable) so a move or deletion is caught at the caller instead of waiting for a human to notice. Archived records are excluded from link checking in both directions. When checking the ontology, links to registered `.wopal` from Proposal bodies and external documents resolve against the same checked snapshot; a missing target in that snapshot is an error. Other cross-repository links still need a space-root anchor. Correctly anchored targets not visible in the current layout are warnings for manual verification. Relative links outside Git still use strict checking.

## 7. Verifier boundaries

`scripts/verify-proposals.py` performs **single-snapshot static determinism checks** only:

- Directory tree, six-class closed set, path naming with a real calendar date, no `proposal/` and no `INDEX.md`;
- A parent-directory entry point also rejects a competing singular `proposal/` beside `proposals/`;
- `{lifecycle}` matches the header `Status`, and the header carries exactly one status line;
- The identity fields every formatted file needs (`Class`, `Created`) and their values;
- Required and forbidden skeleton headings;
- Review fields and temporary review records: under `--require-review-fields`, a new proposal must carry a valid `Verification` (`PENDING` or `PASS / REVISE / BLOCK — YYYY-MM-DD` with a real calendar date), while `Review` is optional (omit when unreviewed; when present under `--require-review-fields`, only `PASS / REVISE / BLOCK — YYYY-MM-DD` is accepted). Header verdicts must agree with the stage and any retained details (`## Review` without a `Review` header fails under `--require-review-fields`; unresolved `REVISE`/`BLOCK` on `proposed`/`approved` requires its retained detail and fails on `implemented`; partial-scope `## Review and Verification` needs `- **Scope**: partial — ...` directly after Verdict and keeps whole-proposal `Verification: PENDING`). Default tree scans stay compatible with historical proposals lacking `Verification` or carrying legacy `Review: PENDING` / `Review: SKIPPED — YYYY-MM-DD`, while still validating present fields. Temporary review records act as stage markers (`## Review` before approval or temporarily during post-approval re-review before `## Review and Verification`, neither in `implemented/`, each starting with one `- **Verdict**: PASS | REVISE | BLOCK` line). `rejected/` and `archived/` are exempt from default tree scans; `--require-review-fields` checks an explicitly named `rejected/` file while rejecting `archived/` as a strict target;
- The two approval fields for `Status: approved`: a real `Approved` date with a named approver and `Delivery: direct | plan`;
- `archived/` requires `Status: implemented` with `Archived: YYYY-MM-DD` on the line directly below it, and its outbound links are not checked;
- Non-frozen relative outbound links resolve, no local absolute paths (a segment inside an HTTP(S) URL is not a local path), local inbound links are not broken. A target that escapes the referring file's Git repository and is absent from the current layout becomes a `LINK_OUTSIDE_REPOSITORY` warning; warnings are printed and counted but never change the verdict.

It does **not** do: a history database, a frozen-content hash manifest, Git history rollback comparison, or cross-repository full scans. Cross-commit state rewind (for example moving a former `implemented/` file back to `proposed/`) and archived-body tampering are guarded by the agent rules and normal review.

Filename slug length and section order are writing conventions, not structural invariants: the script checks presence, not shape.

Every Markdown record must be in the current lifecycle/class layout with required metadata. A root-level Markdown file, misplaced record or missing metadata fails verification.
