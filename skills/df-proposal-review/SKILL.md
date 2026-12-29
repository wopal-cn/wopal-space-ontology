---
name: df-proposal-review
description: >
  Independently review pre-implementation product or project Proposals (including ontology), Plans, PRDs, DESIGNs, and domain glossaries for design, contracts, feasibility, acceptance, and necessary complexity.
---

# Proposal and Plan Review

## Role and boundaries

Use this skill for independent pre-implementation review: judge whether a proposal, plan, or document can achieve the user's goal **correctly, completely, and simply**, and whether it can be built and verified.

- **Stay independent**: judge substance before facts and format. Do not decide product direction, edit the author's body text, approve documents, change statuses, or commit Git changes.
- **Write back your own verdict**: for any formal Proposal or Plan review, confirm the target file under [Review record location](../dev-flow/references/delivery.md#review-record-location), write the verdict directly into that file, and run its validator.

## Choose the review mode

Pick the mode from the actual object (for mixed objects, run each applicable mode and merge shared causes):

| Mode | Review object | Core focus |
|---|---|---|
| **Proposal** | Product or project Proposal (including ontology) | Whether the goal, design, boundaries, and acceptance are sound and feasible |
| **Plan** | `dev-flow` implementation Plan | Whether the task split, ordering, and verification fully deliver the approved target |
| **Document** | PRD, product/present-state DESIGN, GLOSSARY, rules | Quality standards, factual accuracy, and internal consistency for that doc type |

**Document boundaries**:
- An **approved Proposal** is the sole target authority for the authorized change; a **Plan** organizes tasks and execution without re-approving settled design.
- A **present-state DESIGN** records the system as already built and is synced after implementation. Do not flag an older DESIGN for lacking unshipped behavior, and do not treat an unimplemented Proposal as current fact.
- **Product PRDs and product DESIGNs** are forward-looking and may describe future plans.

## General verification method

1. **Read first, then verify**: read the entire object, list its goal, key rules, boundaries, and acceptance criteria, then check them against real code, governing docs, and rules. Verify that "goal -> behavior -> acceptance" holds end to end; a filled-out checklist is not proof. See `references/review-rubric.md` for detailed probes.
2. **Match the actual stage**: judge risk against the current product stage, real users, deployment setup, and confirmed tradeoffs. Do not expand scope for an imagined future scale, and do not use simplicity to drop necessary boundaries, safety rules, or tests.
3. **Review the actual snapshot**: check the real working-tree content (including uncommitted changes) or the specified revision, and state the checked scope. Uncommitted or unpushed work, normal drafts, and pending build or deployment steps are not defects; report only false premises or missing viable paths.
4. **Reuse existing validators**: run the mechanical checks instead of repeating them by hand, and never treat a future-stage gate as a current failure:
   - Plan: `python3 .wopal/skills/dev-flow/scripts/verify-plan.py <plan-path> [--project <id>] [--require-review-fields]`
   - Proposal: `python3 .wopal/skills/df-proposal/scripts/verify-proposals.py <proposals-root> [--require-review-fields <proposal-path>]`
   - Docset: `verify-docset.py`
   - Load `df-proposal`, `dev-doc-master`, or `space-master` when checking doc or rule standards.
5. **Disclose unverified items**: state clearly what could not be verified. Never guess, present unverified claims as defects, or treat critical unverified checks as passed.

## Proposal review (P1–P5)

Load `df-proposal` (plus `references/specification.md` and `references/practices.md`) and `dev-doc-master`. Independently trace governing docs instead of relying solely on the Proposal's own list.

| Check | Focus |
|---|---|
| **P1 Design and boundaries** | Solves a real problem; core decisions, scope, and exclusions are clear; new or changed interfaces, config, data, and behavior rules are explicit (no material design left for the implementer to guess, and no micromanaging internal code) |
| **P2 Basis and feasibility** | Architecture, terms, inherited or changed decisions, and code facts hold; write scope stays within this project; dependencies allow independent delivery; existing config, data, and environments have a viable transition |
| **P3 Decisions and doc sync** | Final choice and key rationale are clear; rejected options are not left as alternatives; historical `implemented/` records and frozen archives are protected; affected present-state DESIGNs, rules, and usage docs to sync after implementation are identified |
| **P4 Acceptance and risks** | Every material rule and boundary has falsifiable acceptance (what to check, how, who runs it, what passes); risk mitigations are concrete rules, and residual risks are explicit |
| **P5 Leanness** | Avoids abstractions, compatibility layers, migration automation, config options, or process overhead without real need; cleans up replaced code/mechanisms; reuses existing capabilities |

**Judgment notes**:
- **Clear target state, no filler**: state what the target should be directly; replace superseded text instead of appending process logs, and do not demand empty template sections or invented alternatives.
- **Authorization follows facts**: drafts may list open items, but unresolved material choices block a PASS. Approved Proposals rely on real user decisions; explicit user adjustments before acceptance can be integrated into the Proposal without re-approval.
- **Right-sized verification**: check feature Proposals against the project's verification design (or `rules/testing.md` when absent) for proper layers and real entry points; check verification-mechanism Proposals directly against `rules/testing.md`. Do not push automatable checks onto the user. For cross-project work, verify dependency direction and runnable paths in isolated workspaces.
- **No forced compatibility**: if direct removal is settled and environments can transition manually, require only the config/data steps, order, owner, and post-change check—not a compatibility layer or automated migration.

## Plan review (Q1–Q4)

Check **Q3 and Q1** first, then **Q2 and Q4**.

| Check | Focus |
|---|---|
| **Q1 Coherence** | Task order and dependencies agree; interfaces, data, and symbols have real producers; parallel tasks have non-overlapping write sets; acceptance ownership is clear |
| **Q2 Facts** | Cited file paths, symbols, commands, interfaces, and existing behaviors actually exist; references point to current valid authority |
| **Q3 Coverage and acceptance** | Every key authorized goal and behavior has task coverage and observable acceptance (covering real entry points, key failures, and regression protection) |
| **Q4 Leanness** | Reuses existing capabilities, standard libraries, and native mechanisms; cleans up obsolete code and tests created by replacements |

**Judgment notes**:
- **Respect settled design**: for a Proposal-derived Plan, internal implementation choices may differ from the Proposal sketch as long as approved design decisions, behavior, and unchanged governing constraints hold.
- **Keep ownership clean**: `wopal-plan/v1` Plans own task definitions, stable IDs, `- [ ] Done` / `- [x] Done` checkboxes, and header `Status`, `Verification`, and optional `Review`. Implementation status, workspace, user acceptance, and delivery belong to Flow Graph. Legacy Plans keep their original contract.
- **Decidable acceptance**: agents run automatable checks; user acceptance covers only small agreed human checks. Exact test commands may be finalized during coding as long as pass/fail criteria are already decidable. Symbols provided by existing code or dependencies need no new producer task.
- **Write back the verdict**: after a formal Plan review, write the verdict back to the Plan file and run `verify-plan.py` per "Write-back and follow-up" below.

## Document review (D1–D4)

| Check | Focus |
|---|---|
| **D1 Consistency** | Sections, terms, ownership boundaries, and related docs agree |
| **D2 Facts** | Code, paths, defaults, interfaces, state, and failure behavior match real evidence |
| **D3 Completeness and accuracy** | Product docs cover goals, requirements, and architectural feasibility; present-state DESIGNs cover actual behavior and active contracts |
| **D4 Quality and leanness** | Meets the owning skill's (`dev-doc-master`, `space-master`, etc.) structure, readability, and quality standards |

For `GLOSSARY`, follow `dev-doc-master/references/glossary.md` to check canonical terms and contract alignment without imposing runtime-behavior sections.

## Severity

Classify each issue once with a concrete **basis, evidence, and impact**. Distinguish design flaws, plan flaws, acceptance flaws, and doc flaws, and name the exact artifact to fix.

- **Blocker**: executing as written will miss the goal, break real behavior, introduce a security risk, implement a wrong design, or hit an infeasible path; a Proposal leaves a material design choice open, omits a critical boundary, or silently breaks an upper constraint; a Plan materially exceeds authorization or omits a key goal; critical acceptance cannot catch a failure; fake authorization/completion evidence or tampering with historical decisions; factual errors or mandatory standard violations in docs, glossaries, or rules.
- **Warning**: does not prevent delivering the core goal, but needs attention—minor ambiguities, noncritical verification gaps, stale wording, or evidenced unnecessary complexity. An explicit user adjustment not yet merged into the Proposal is a maintenance Warning.
- **Info**: worthwhile alternatives or simpler ideas that do not require a fix. Omit routine correct choices, accepted tradeoffs, and personal preferences.

**Blocker self-check**: if executed as written under the actual scope and constraints, which explicit requirement, rule, or acceptance check fails? What is the concrete path and evidence? What is the smallest fix? Never block on speculative future risks, personal preferences, or internal coding details.

## Report format

Write in the user's preferred language so a human can decide quickly, backed by exact locations for the author. Sort by impact, merge shared causes, and omit internal reasoning. Drop empty sections.

```markdown
# Review Report
Scope: {object, mode, authority and revision}
Verdict: PASS | REVISE | BLOCK ({N} Blocker / {N} Warning)

## Check results
{Required for Proposal mode only: brief P1–P5 results and basis without repeating findings}

## Blocker
### B-01: {plain-language title}
- Location: {file:line}
- Problem: {evidence, issue, and consequence}
- Fix: {which document or task to change and how}
- Acceptance: {how to verify the fix}

## Warning
### W-01: {plain-language title}
{same fields, compactly}

## Other notes
{needed user decisions, unverified scope, and reasons}
```

- **PASS**: no Blocker or Warning in covered scope (briefly state what was actually checked).
- **REVISE**: no Blocker, one or more Warnings (concludes once fixed or explicitly accepted by the user).
- **BLOCK**: at least one Blocker; must be fixed and re-verified.
- Keep Info and closing remarks to one or two sentences; skip mechanical line or task counts.

## Write-back and follow-up

For any formal **Proposal or Plan** review, the reviewer writes the verdict directly into the reviewed file (Proposal and Plan follow the same mechanism):

| Review object | Write-back target | What to write | Required validator |
|---|---|---|---|
| **Proposal** | The Proposal file (per [Review record location](../dev-flow/references/delivery.md#review-record-location)) | Header `- **Review**: PASS \| REVISE \| BLOCK — YYYY-MM-DD` + trailing `## Review` | `verify-proposals.py <root> --require-review-fields <proposal-path>` |
| **Plan** | The matching Plan file in the space-root repo | Header `- **Review**: PASS \| REVISE \| BLOCK — YYYY-MM-DD` + trailing `## Review` | `verify-plan.py <plan-path> [--project <id>] --require-review-fields` |
| **Standalone doc** (PRD/DESIGN/GLOSSARY) | Report only (no file write-back) | — | `verify-docset.py` when applicable |

**Write-back rules**:
- Replace the previous `## Review` directly; keep only the latest round.
- Start `## Review` with `- **Verdict**: PASS` (or `REVISE` / `BLOCK`), followed by concise basis, findings, and checks.
- Once the user approves the document, the coordinator removes `## Review` details and keeps only the header `PASS` verdict (never overwritten by later edits).
- Never commit on the coordinator's behalf; report write-access errors or file conflicts directly.

**Re-review and disputes**:
- The user decides whether to review, re-review, switch reviewers, or return an approved document to an earlier stage.
- Re-reviews check only the fixes and their direct impact, aiming to converge within two rounds without hiding grounded issues or reopening settled decisions.
- When the user corrects a judgment or adds a constraint, reassess only affected findings and explain why each is withdrawn, downgraded, or kept. Do not drop unrelated evidenced findings, and do not defend a finding whose basis no longer holds. If a critical dimension was missed earlier, complete it and state the omission plainly.

## References

- `references/review-rubric.md` — detailed probes, verification commands, and examples by mode.
- `df-proposal`, `dev-doc-master`, `space-master` — governing document and rule standards.
