---
name: df-proposal-review
description: >
  Independently review pre-implementation product or project Proposals (including ontology), Plans, PRDs, DESIGNs, and domain glossaries for design, contracts, feasibility, acceptance, and necessary complexity.
---

# Proposal Review

## Review object and authority

Judge whether the proposal can achieve the user's goal correctly, completely and simply, and whether it is implementable and verifiable. Review substance before facts and format. Stay independent; do not decide product direction. For formal review, first check the write-back target under [dev-flow review record location](../dev-flow/references/delivery.md#review-record-location), then write your own record under After review; the author owns design revisions.

Choose the mode from the actual object:

| Mode | Object | Authority and objective |
|---|---|---|
| Business Proposal | Product or project Proposal (including ontology) | User goal, higher-level design and rules, existing code, relevant decisions and terminology; assess target specification and acceptance |
| Plan | dev-flow Plan | Current authorized source, task dependencies and real implementation paths; assess complete goal coverage |
| Document | PRD, product DESIGN, project/module present-state DESIGN, GLOSSARY | Document kind and its governing skill standards; assess correctness, completeness and quality of intent or current facts |

For mixed objects, apply the relevant modes and merge findings sharing a cause. A business Proposal needs no Tasks; a Plan does not reopen approved design decisions. For a Proposal-driven delivery, the current approved Proposal is the sole target authority for the authorized change; unchanged governing design constraints remain binding and the Plan organizes execution. An Issue-derived Plan cites its authorized Issue scope. Legacy-format Plans retain their existing contract while new Plans follow `wopal-plan/v1`. Present-state DESIGN is a delivery artifact and a reference for existing system facts, not an advance specification of a new target. Product PRDs and product DESIGNs retain their forward-looking role.

## Verification method

Read the entire review object, identify its goal, decisions, behavioral boundaries, key paths and acceptance, then list facts, symbols, files and dependencies to verify against actual code, applicable documents and rules. First establish the target-to-behavior-to-acceptance evidence chain; a complete checklist alone is not proof. For detailed procedures, commands and examples, use `references/review-rubric.md`.

Establish the actual product stage, users, deployment environment, current needs and confirmed tradeoffs before judging risk and delivery requirements. Do not expand the scope for an imagined mature product, future scale or worst-case scenario; do not use simplicity to dismiss necessary contracts, verification or existing safety constraints.

Review the actual working-tree content (including uncommitted changes) or specified revision; state the checked scope. Uncommitted, unpushed or unmerged content, normal draft states, pending installation/build steps and unavailable final-validation environments are not defects by themselves. Report only false premises or a missing viable path to obtain a required resource when needed.

Reuse applicable mechanical gates (`python3 .wopal/skills/dev-flow/scripts/verify-plan.py <Plan path> [--project <id>] [--require-review-fields]`, `verify-proposals.py <root> [--require-review-fields <proposal path>]`, `verify-docset.py`) and actual results. Do not manually repeat proven checks or treat a future gate as a current failure. When reviewing documents or rules, load the owning skills (`dev-doc-master`, `df-proposal`, `space-master`, as applicable) and use their actual SOP and quality requirements. Disclose unverified claims rather than presenting them as defects.

## Business Proposal: five checks

| Check | Focus |
|---|---|
| P1 Design correctness, completeness and contracts | The design solves the actual problem; material decisions, domain model, scope and exclusions are clear; check new or changed interface, configuration, data and behavioral contracts per `specification.md` and `practices.md`; settle material design choices without constraining irrelevant implementation freedom |
| P2 Design basis, implementation and delivery feasibility | Applicable architecture and terminology, inherited or explicitly changed decisions, verified facts, single-project write scope, dependencies and independent delivery feasibility; where applicable, check how existing configuration, data and actual environments transition |
| P3 Decisions, historical integrity and artifact sync | Final choices and material rationale; discarded options are not implementation alternatives; protect and supersede historical decisions under df-proposal, and identify affected present-state DESIGNs, other authoritative documents, rules and usage materials to synchronize after implementation |
| P4 Acceptance and risk resolution | Each material contract and affected invariant has falsifiable acceptance at a sufficient boundary; mitigations are contractual, residual risks explicitly addressed |
| P5 Leanness | Avoid features, compatibility, migration automation, defenses, abstractions, configuration, dependencies or workflow costs without a real need; check replacement cleanup, prefer existing capabilities and recommend simplification only with evidence |

Load `df-proposal` and its `references/specification.md` and relevant `references/practices.md`, plus the applicable `dev-doc-master` contract and glossary standards. Follow rubric §6; independently discover governing documents rather than trusting the Design Basis list. Check confirmed discussion decisions when available. Apply the current skeleton to every non-archived Proposal. Do not require a separate Design Decisions, Alternatives considered or Risks section just to fill a template. When checking P4 acceptance, distinguish two review targets: for Proposals establishing or adjusting a project's verification mechanism, check lowest-cost sufficient proof, current-delivery-only scope, controlled-double boundaries, and missed-run safeguards against `rules/testing.md`; for business or feature Proposals, verify acceptance aligns with the project's existing verification design (or `rules/testing.md` when absent) on layer choice and real entry points.

An unapproved draft may identify open decisions; a material unresolved choice prevents a readiness PASS even if honestly disclosed. For approved Proposals, actual user decisions establish authorization, not valid formatting. Before acceptance, the Proposal owner integrates explicit user-authorized decisions (including expanded scope or a change of direction) under `df-proposal` without duplicate approval. Undecided substantive changes still require the user's decision; disclose unavailable authorization evidence instead of assuming a violation. Protect historical `implemented/` decisions and frozen archives under `df-proposal`.

Use the user's preferred language and clear, concise, affirmative target-state prose. Replace superseded statements, maintain coherent scope, design basis, target contracts, acceptance and material rationale/residual risks, and avoid appended process history or invented alternatives.

Check the verification approach item by item: what to check, how, who runs it, and what counts as passing. Apply df-proposal verification design to check that important lasting contracts have planned repeatable test assets, appropriate layers, and ownership; do not force new cases where existing coverage is sufficient or the check is one-off. When coverage is insufficient, the method is impractical, or automatable work is assigned to the user, explain what should change. Do not pass a proposal while a critical check is unresolved. For cross-project work, apply rubric P4 to dependency direction, acceptance ownership, and executable paths in isolated workspaces.

Distinguish the target design from its delivery method: if direct removal of an old contract is settled and actual environments can transition manually, require only the necessary configuration/data changes, timing, responsibility and effective-state checks, not a compatibility layer or automated migration. Independently check the current contents and ownership of affected documents to confirm the necessary post-implementation sync scope; do not require pre-writing present-state DESIGN during review.

## Plan: four checks

| Check | Focus |
|---|---|
| Q1 Coherence | Task ordering and dependencies agree; symbols, data and interfaces have real producers; parallel write sets do not conflict; acceptance has an owner |
| Q2 Facts | Material premises about paths, symbols, commands, interfaces and existing behavior hold; citations identify current applicable authority |
| Q3 Coverage and acceptance | Every key authorized behavior has implementation coverage and observable acceptance, including real entry points, significant failures and preserved behavior |
| Q4 Leanness | Reuse existing capabilities, standard libraries and native mechanisms; avoid needless abstractions or dependencies; remove debt created by replacements |

Start with Q3 and Q1, then Q2 and Q4. Judge the Plan against current authorization, not an imagined ideal implementation. For a Proposal-derived Plan, internal approaches differing from the Proposal sketch are fine when approved design decisions, behavior, and unchanged governing constraints hold. Existing present-state DESIGN differing from an authorized new target is expected; synchronize DESIGN and rules after implementation under `df-implement`, not by writing future behavior into current docs. A Plan organizes implementation and necessary artifact sync, not a second design approval. `wopal-plan/v1` Plans carry task definitions, stable IDs, and `- [ ] Done` / `- [x] Done` progress. Approval, `Verification`, and optional `Review` live in the Plan header. Implementation status, workspace, user acceptance, and delivery live in Flow Graph. Legacy DESIGN-driven Plans retain their original contract.

For public commands and user journeys, check applicable acceptance rules from the real public entry to observable outcomes, material failures and state-safety invariants. Agents run automatable checks; user acceptance is reserved for the small agreed human checks at delivery. Exact test commands may be resolved during implementation when the pass/fail criterion is already decidable. Symbols supplied by existing code or dependencies need no new producer Task.

## Document: four checks

| Check | Focus |
|---|---|
| D1 Coherence | Sections, terms, ownership, boundaries and related documents agree |
| D2 Facts | Code, paths, defaults, interfaces, state and failure behavior match actual evidence |
| D3 Correctness and coverage | For product documents, assess goals, requirements, architecture and feasibility; for present-state DESIGNs, assess actual behavior, responsibilities and contract coverage without inventing future goals |
| D4 Quality and leanness | Apply the owning skill's structure, semantic coverage, readability, evidence and applicable quality rules; do not duplicate checklists |

For GLOSSARY, apply `dev-doc-master/references/glossary.md`: check canonical terms, scopes, inherited definitions and agreement with owning contracts; do not impose runtime behavior sections on definitions. Product PRDs and product DESIGNs may describe future plans. Project/module present-state DESIGNs must accurately describe the implemented system. Check current documents against code, applicable rules and related documents, not unimplemented Proposal targets. Use `dev-doc-master` SOP and quality standards. When project, module, directory, documentation or other applicable engineering rules are in scope, check their governing skill standards and consistency.

## Severity

Classify each finding once with a concrete basis, evidence and impact. First distinguish faulty decisions, execution plans, acceptance and current artifact quality; identify the artifact requiring correction.

- **Blocker:** following the proposal would fail to deliver the goal, break real behavior, introduce a security risk, implement an incorrect design or take an infeasible path; a Business Proposal leaves a material design choice unresolved, omits a critical contract or silently violates an applicable architecture constraint; a Plan materially exceeds current authorization or omits a key goal; critical acceptance cannot prove the outcome; false authorization/completion evidence or tampering with protected historical decisions; factual or mutual inconsistencies in reviewed present-state DESIGNs, active glossary definitions or applicable rules at any tier, or failure to meet their governing skill SOP or quality requirements. A proposal explicitly requiring a deliverable that violates mandatory quality rules also blocks.
- **Warning:** a noncritical ambiguity or verification gap, stale Proposal wording, or evidenced unnecessary complexity or maintenance cost that does not prevent correct core delivery. An authorized adjustment not yet integrated into the current Proposal is a maintenance warning, not an unauthorized decision.
- **Info / suggestion:** worthwhile technical alternatives, tradeoffs or simpler approaches that do not require a fix. Omit conventional correct behavior, accepted tradeoffs and personal preferences.

Do not block because a future step is unfinished; do not downgrade mandatory document/rule quality violations. Leanness alone never blocks without a separate severe defect. Recommend the smallest effective correction, not new workflow or architecture. Unresolved product intent belongs to the user; disclose unverified matters.

Before reporting each Blocker, ask: if the proposal is implemented as written, which material requirement, contract, mandatory rule or acceptance check will fail under the actual constraints and current scope? What evidence and concrete consequence support that claim? What is the smallest sufficient correction? A credible failure need not have occurred already, but must have a real path or applicable constraint; speculative risks, future extensions and personal preferences cannot block. Do not treat internal technical details that can be decided during implementation as missing design.

## Report

Use the user's preferred language for human decision-making first, with enough evidence for the author to locate the issue. Order by actual impact, merge shared causes, omit internal reasoning.

```markdown
# Proposal review
Scope: {object, mode, authority/revision}
Verdict: PASS | REVISE | BLOCK ({N} Blocker / {N} Warning)

## Check results
{For Business Proposals, P1–P5 results with brief evidence; mark unverified or inapplicable items}

## Blocker
### B-01: {plain-language title}
- Location: {file:line}
- Problem: {evidence, actual problem and consequence}
- Fix: {proposal, task or document correction needed}
- Acceptance: {how to verify the correction}

## Warning
### W-01: {plain-language title}
{same information, compactly}

## Other notes
{only necessary user decisions, unverified matters or uncovered scope}
```

Omit empty sections. Keep Business Proposal check results concise without repeating finding details; other modes do not require a check-results table. Apart from those results, Info, positive findings and technical suggestions together take at most one or two sentences; on PASS briefly state what was actually checked. No mandatory line-count estimates, task counts or process statistics. Attempt all applicable checks before a verdict; disclose incomplete checks and their reasons rather than claiming full coverage.

PASS: no Blocker or Warning in covered scope. REVISE: Warning(s), no Blocker; the coordinator can conclude the review stage after correction or explicit user acceptance. BLOCK: at least one Blocker, which must be resolved and verified. Unverified items are not defects by themselves, but material unverified checks cannot be represented as passed.

## After review

- For formal design review, write `Review: PASS | REVISE | BLOCK — YYYY-MM-DD` and `## Review` in the designated Proposal / Plan. Replace the previous round directly. Start with `- **Verdict**: PASS|REVISE|BLOCK`, state the basis, findings and checks, then run the applicable validator.
- The user decides whether to review, re-review, change reviewers or return an approved document to the earlier stage.
- Standalone design-document reviews return a report only. Do not commit on the coordinator's behalf. Report actual write-access or file conflicts.

Review does not authorize implementation, approval or status changes. Return findings to the document owner. Re-review fixes and their direct impact; aim to converge in two rounds without hiding grounded findings or reopening accepted choices. The controlling workflow handles approval, implementation and acceptance.

When the user corrects a judgment or clarifies a constraint, reassess only affected findings and related contracts; explain the basis for withdrawing, downgrading or retaining them. Do not withdraw other evidenced findings merely because the user disputes one, or defend a finding whose basis no longer holds. If the previous review omitted a critical dimension, complete that check and disclose the omission rather than sacrificing independent judgment to agreement or mechanical convergence.

## References

- `references/review-rubric.md` — detailed checks, evidence probes and examples by mode.
- `df-proposal`, `dev-doc-master`, `space-master` — governing document and rule standards.
