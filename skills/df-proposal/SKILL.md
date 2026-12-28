---
name: df-proposal
description: >
  Discuss, write, revise, or maintain product and project Proposals: target design contracts, acceptance criteria, approval records, migration, archival, and supersession.
---

# df-proposal — Proposals

A Proposal defines **what a change should become**: rules, key decisions, and acceptance criteria. Investigate, analyze tradeoffs, and record confirmed batches; the user decides material tradeoffs.

## Document boundaries

- **PRD / product DESIGN**: product direction, governing architecture, capability boundaries.
- **Project/module DESIGN**: verified delivered behavior.
- **GLOSSARY**: canonical domain terms.
- **Proposal**: undelivered target design; authority once approved. Write undelivered contracts and new terms **here only** — never pre-write present-state DESIGN or link from it to unimplemented or rejected Proposals.
- **Issue / Plan / Task**: problem tracking, execution plan, and progress. Proposals never track execution progress.

An approved Proposal governs only the authorized change; unchanged rules stay binding. Public APIs, module interfaces, data models, and behavior rules are design (specify them); internal implementation stays free.

## When a Proposal is required

One test: **does the change fit inside settled design?** File count, size, entry point, or labels like "fix/optimization" do not matter.

- **Skip Proposal**: authorized fix, optimization, or maintenance inside settled design (do and verify directly; sync fact-only drift in place).
- **Write Proposal**: adding, changing, or overturning a design decision. Ontology (`.wopal/`) also follows `ontology-evolution`, with no Issues; sync and assembly keep separate authorization.
- **Unclear**: investigate and confirm with the user before coding.

## 1. Investigate and discuss

Load `references/discussion.md` and applicable `references/practices.md` for new Proposals or material revisions. Simple approvals, migrations, or fact updates skip discussion.

- **Check facts**: separate real goals from initial suggested solutions; read applicable `AGENTS.md`, PRD/DESIGN, companion contracts, and glossary; verify critical feasibility (never call an unverified premise ready); for cross-project changes, set independent delivery and integration boundaries per `references/specification.md`.
- **Check prior Proposals**: search the same decision/contract against DESIGN, code, and tests. Active `implemented/` records are authority; `archived/` is history. Link superseded records in `## Design Basis`, listing replaced vs surviving clauses; leave old records untouched until full delivery.
- **Discuss in rounds**: upstream decisions before downstream; independent questions only (**prefer 1 per round, max 3**). Number each with decision, tradeoffs, recommendation, and reason (yes-confirmable; look up facts yourself). Wait for answers before the next round; unanswered/ambiguous items stay open. Record confirmed batches immediately (or in temp notes).
- **Ready**: decisions, contracts, key scenarios, feasibility, and risks are settled with user alignment. Never invent answers for open choices.

## 2. Write the specification

Load `references/specification.md` and `references/lifecycle.md`; use `templates/proposal-proposed.md`.

- **Fixed English headings, user-language prose**: `## Problem` (pain & goal), `## Design Basis` (authority & changes), `## Proposal` (solution, scope, exclusions, concrete rules), bespoke domain sections as needed, `## Design Decisions` (optional: rationale only for costly-to-reverse, puzzling, genuine-tradeoff choices), `## Acceptance criteria` (third-party verifiable).
- **Concrete, not filler**: organize by scenarios and domain (not file lists or tasks). Cover the five contract points in `dev-doc-master/references/design-project-guide.md` (actor/trigger, sequence/collaboration, permissions/invariants, state/side effects, failure/recovery). Eliminate avoidable risks in design, write mitigations as verifiable rules, and surface material residual risks/costs for user acceptance. Rejected options are not alternatives.
- **Links**:
  - Cross-project links anchor at the space root (`projects/`, `docs/`, `.wopal/`, `labs/`, `scripts/`) — never jump directly to a sibling repo name.
  - Optional `## References` holds **external sources only** (external specs/vendor docs, external projects, other workspace repos, noting briefly what each contributed) — never own DESIGNs/Proposals (`## Design Basis`), code, tests, symbols, commits, Issues, Plans, or file lists; omit if empty.

### Verification and review fields

Specify **what to check, how, who runs it, and what passes** per project verification design (or `rules/testing.md`) using lowest-cost sufficient proof; reserve small human-judgment checks for the user. State scenarios, layer, ownership, and reuse/update/addition of durable cases per [verification design](references/specification.md#verification-design); explain one-off checks. Exact files/commands can wait until coding, not pass criteria.

| Field | Required? | Detail section | Lifecycle |
|---|---|---|---|
| `Review` | Optional (pre-work) | `## Review` | **Omit if skipped** (never `PENDING`/`SKIPPED`). Reviewer writes `PASS/REVISE/BLOCK — YYYY-MM-DD`; approval removes `## Review`, keeps `PASS`. |
| `Verification` | Required for formal deliveries (post-work) | `## Review and Verification` | Starts `PENDING`; closeout sets `PASS — YYYY-MM-DD` and removes detail. Cannot be skipped. |

- Pre-work review (`df-proposal-review`) is optional; never auto-send or block approval if skipped.
- Never erase or downgrade `Review: PASS` on later edits; re-review is strictly the user's call.
- Fix and verify Blockers; fix or get user acceptance for Warnings; keep original Git history intact.
- Partial delivery: add `- **Scope**: partial — <scope>` right after `- **Verdict**:` in `## Review and Verification`; keep header `Verification: PENDING` until full delivery passes.
- **Umbrella Proposals** record governed scope and dependency order only — never copy children's statuses. Status moves only on overall approval (`approved`) and when every child is `implemented`; check **each time a child closes out**.

## 3. Paths and lifecycle

See `references/lifecycle.md`.

- **Roots**: product `docs/products/{product}/proposals/`; project `projects/{project}/docs/proposals/`; ontology `.wopal/docs/proposals/`. Project Proposals authorize their own project only; cross-project work uses a product Proposal plus per-project child Proposals.
- **Path**: `<root>/{lifecycle}/{class}/yyyy-mm-dd-<slug>.md` (first-proposed date, lowercase kebab-case 2–4 words, never renamed).
- **Six classes only**: `feature`, `bug-fix`, `simplification`, `architecture`, `process`, `testing`.
- **Required header**: title, standalone `Status: proposed` line, `Class`, `Created`; no central index or progress fields.

| Directory | `Status` | Entry condition |
|---|---|---|
| `proposed/` | `proposed` | Draft or awaiting approval |
| `proposed/` | `approved` | User approved + auth fields |
| `implemented/` | `implemented` | Full delivery, acceptance, explicit closeout auth |
| `rejected/` | `rejected — reason` | Entire undelivered Proposal abandoned (single node removal ≠ reject) |
| `archived/` | `implemented` | Superseded/inactive + explicit archive request (`Archived: YYYY-MM-DD`, frozen) |

Archiving is not a new `Status`; rejection and deletion require separate authorization. Frozen bodies are never edited, fact-synced, or outbound-link-checked.

## 4. Approval, edits, and closeout

### Approval (`proposed` → `approved`)
Never approve unfinished specs or acceptance criteria. On approval:
1. If pre-work review ran: ensure findings resolved, details saved in Git, remove `## Review`, keep `Review: PASS — YYYY-MM-DD`. Otherwise omit `Review`.
2. Add `Approved: YYYY-MM-DD — <approver>` and `Delivery: direct | plan` (keep scope/exclusions in body).
3. Set `Status: approved` in `proposed/` and commit it alone on its integration branch as baseline.

User picks `Delivery` (decides Plan splitting only, not start timing): `direct` skips Plan and queues `pending` (**no worktree or coding until the user explicitly starts**; ontology defaults to `ontology-evolution` isolation); `plan` uses `dev-flow` Plans (ontology Plans use Proposal source only). Run the [formal delivery check](../dev-flow/SKILL.md#formal-delivery-check) before reporting approval and queueing complete. Link Plans, commits, reviews, and acceptance.

### Post-approval edits
User-directed edits keep `Status: approved` and any `Review: PASS`; return to `proposed` only if the user explicitly withdraws approval (removing `Approved`/`Delivery`, pausing affected work). Explicit user decisions during testing/validation replace superseded text in place (no parallel designs or logs) without re-approval.

### Closeout (`approved` → `implemented`)
Requires full delivery, user acceptance, and explicit closeout authorization (partial deliveries or unapproved closeouts stay `approved` in `proposed/`; one finished Plan never migrates the whole Proposal):
1. Move to `implemented/`, set `Status: implemented`, follow `templates/proposal-implemented.md`: `Proposal` → `Decision`, preserve `Design Basis` and valuable rationale.
2. `## Consequences`: material residual risks/costs still constraining future work only — no acceptance logs, test results, or delivery recaps.
3. Remove planning headings/prose and `## Review and Verification`; set `Verification: PASS — YYYY-MM-DD` (keep `Review: PASS` only if pre-work review ran).
4. Sync affected present-state DESIGNs and glossary (inline link, no decision-log section) and repair all inbound links.

**Consolidation & check**: default to a separate `implemented/` record. Absorbing into an active `implemented/` record happens only after full delivery/review/acceptance with explicit user confirmation of target and retained content, repaired links, and recorded source/approval/acceptance/Git versions (deleting the absorbed record needs separate auth). Before integration/closeout, verify `reviewCommit`-to-closeout diff, decision/rationale/risk preservation, and doc gates; doc-only closeout skips repeating full review.

## 5. Maintain and supersede implemented Proposals

See `references/supersession.md`:
- **Fact-only drift** (decision/defaults/boundaries unchanged): sync facts and links in place.
- **Partial supersession**: new Proposal links old in `## Design Basis`; leave old intact until full delivery/acceptance, then cross-link both ways noting replaced vs surviving clauses.
- **Full replacement**: after full delivery/acceptance, recommend archiving; execute only with explicit user approval. Otherwise keep marked superseded linking to current authority. Deletion after absorption needs separate auth.
- Never move `implemented/` back to `proposed/` or rewrite it into an opposite decision. Archiving adds only `Archived: YYYY-MM-DD` and repairs external inbound links; never auto-archive or delete.

## 6. Verification and handoff

After every write or move, run from this skill directory:

```bash
python3 scripts/verify-proposals.py <proposals-root>
```

Add `--require-review-fields <path from cwd>` for new/changed Proposals (no bulk backfill); on moves/deletions, search inbound links and pass repeatable `--link-scope <docs-dir>`. Exit 0 proves format and links only — never design quality, history integrity, or approval.

Roles: `df-proposal-review` owns independent review (reviewer writes their own record; coordinator never transcribes, auto-starts, or swaps); `dev-flow` owns delivery; `df-implement` owns implementation quality.

## References

| File | Purpose |
|---|---|
| `references/discussion.md` | Investigation & discussion rounds |
| `references/practices.md` | Domain-specific contract coverage |
| `references/specification.md` | Specs, risks, acceptance, self-check |
| `references/lifecycle.md` | Creation, approval, migration, rejection, archiving, links |
| `references/supersession.md` | Fact sync & supersession |
| `templates/proposal-proposed.md` / `templates/proposal-implemented.md` | Creation & closeout templates |
