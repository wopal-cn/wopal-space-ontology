---
name: df-implement-review
description: >
  Independently review code correctness, code quality and delivery quality.
  Use for implementation, commit, PR and full-delivery reviews, and audits of an existing repository or a specified directory.
  Use df-proposal-review for pre-implementation Proposal and Plan reviews.
---

# Implementation Review

## Review basis and boundaries

Proposal review assesses the correctness, reasonableness and completeness of the design and its functionality. This skill assesses implemented code for correctness, code quality and delivery quality. Do not reassess approved requirements or architecture. If a design change is necessary, explain its actual impact to the user for a decision; do not treat a design trade-off as an implementation defect.

Review and verify independently; for formal review, first check the write-back target under [dev-flow review record location](../dev-flow/references/delivery.md#review-record-location), then write your own record under After review. Do not revise the design, implementation, tests or acceptance criteria for the implementer. Follow the applicable design specifications and engineering rules, taking into account the product's current stage, actual use cases, scale and trust boundaries.

Minimalism: base reviews on actual requirements and problems. Avoid overengineering, excessive defenses and refactoring without practical benefit. Follow the minimalism principle in df-implement when suggesting fixes.

## Review modes

Choose the mode according to the user's task. Both modes use the three review dimensions, severity levels and evidence requirements below, but differ in scope, basis and conclusion.

| Mode | Scope and basis | Purpose and output |
|---|---|---|
| Implementation review | Specified code changes, commits, PR or full delivery; user requirements or relevant Proposal, Issue, Plan, design specifications and engineering rules | Determine whether the change can be delivered; output PASS / REVISE / BLOCK |
| Repository audit | Current state of the specified repository or directory; current design specifications and engineering rules, independent of a particular change | Identify existing defects, code quality issues, technical debt and delivery quality issues; prioritize by impact, repair benefit and cost, without issuing a delivery verdict |

### Implementation review

Review against the user's implementation requirements or the relevant Proposal, Plan or Issue, together with applicable design specifications and engineering rules. Include adjustments explicitly approved by the user during implementation. The scope may be uncommitted changes, specified commits, a PR or a full delivery.

Use the supplied `delivery_base` (isolation branch start or Flow Node `worktree.baseCommit`) or recorded branch starting point to inspect the full `git diff <delivery-base>...HEAD` and any explicitly included uncommitted changes. For a single commit or working-tree change, inspect the specified diff. Never review only the last commit of a multi-commit delivery.

Read the full diff within scope. Identify authorized behavior, changed contracts, engineering rule requirements and suspicious areas, then trace actual entry points, callers and verification evidence. Check direct impacts outside the diff. Report only issues introduced or worsened by the change, or issues that impede this authorized delivery; do not count unrelated historical debt as a delivery defect. When replacing an implementation, check whether the replaced code, dependencies and associated orphan tests still serve production use.

If the baseline or authorization is unclear, confirm with the user. If unavailable, state which delivery requirements cannot be assessed and continue checking independently verifiable defects and code quality issues.

### Repository audit

Use the current code, design specifications, engineering rules and actual use cases as the basis. Cover the repository or directory specified by the user and necessary cross-module dependencies. No diff or approved Proposal is required. Do not reconstruct unrelated historical delivery processes.

First understand the project's entry points, module responsibilities, dependencies, existing tests and documentation. Then review the three dimensions below. Technical debt checks include:

- **Dependencies**: inspect dependency manifests and actual usage to identify unused dependencies; assess direct replacements using existing implementations, the standard library or native capabilities.
- **Dead code**: find files, functions and exports without production callers, and orphan implementations referenced only by tests. Verify dynamic loading, registered entry points, external consumers and build-time usage before recommending removal.
- **Complexity**: inspect duplicated implementations, unnecessary abstractions and wrappers, unclear responsibilities and hard-to-maintain code. Assess actual maintenance costs; file size or a single implementation is not evidence of a defect by itself.
- **Outstanding debt**: inspect incomplete implementations, temporary simplifications, ineffective or disabled tests, and outdated design specifications and engineering rules. Establish the actual impact and distinguish reasonable simplifications with explicit upgrade triggers from debt without a clear maintenance plan.

Before recommending a dependency replacement or system tool, confirm that the project's minimum runtime version and all target platforms support it. For each debt item, provide its location, impact, feasible simplification and verification requirements. Estimate net reductions in code lines and dependencies when supported by evidence; do not target line counts.

## Review dimensions

Choose review depth according to actual impact and risk. Complete all three applicable dimensions before reporting valid findings together. Trace direct impacts and similar operations for issues sharing a root cause, and consolidate them. Disclose incomplete checks. Do not aim for a particular finding count or exhaustively enumerate defect patterns.

### 1. Code correctness

- Compare design specifications with actual behavior: expected features must be reachable from real entry points, without fake implementations, missing wiring or violations of explicit design constraints. In implementation review, also verify the approved scope, acceptance requirements and exclusions in both directions: nothing missing and nothing outside scope. Preserve implementation freedom where contracts remain intact.
- Inspect contracts such as interfaces, data, configuration, defaults, side effects, invocation order and failure behavior. Trace affected callers, including functions whose behavior changes without a signature change, shared test infrastructure and existing features outside the diff. When callers are numerous, select representative paths by contract and usage category, and disclose unchecked scope.
- Inspect logic, exceptions, boundaries, concurrency, lifecycle, validation, authorization, privacy, resource cleanup and performance under real inputs and state transitions. Follow the established design and actual risks rather than inventing additional defensive requirements.

### 2. Code quality

Check independently even when all functionality works:

- Does the code strictly follow applicable engineering rules and coding standards? Is it clear, concise and maintainable?
- Has the change introduced dead code, orphan tests or unused dependencies? After replacing old logic, check whether the old implementation and its tests still serve production use.
- Has the change introduced duplicated rules, unclear responsibilities, excessive abstraction, temporary implementations or technical debt with actual maintenance costs? Identify specific reusable code or the most direct simplification. Reasonable simplifications (including compliant `simplified:` markers with upgrade triggers) are not defects.
- Apply the domain-model alignment rules in `df-implement`: check business-related modules, directories, packages, types, interfaces, identifiers and responsibilities against the settled design, domain glossary and applicable approved target. Establish the actual mismatch and its authoritative basis; do not treat general technical naming, personal preference or unsettled domain definitions as defects. In affected code and direct dependencies, check confirmed mismatches and `FIXME(domain-alignment):` markers: safely correctable defects within the current authorized scope should have been fixed and verified; legitimately deferred historical defects need a concrete mismatch, correct direction, reason and correction condition; out-of-write-set defects must be reported, and resolved markers removed. Markers do not waive required fixes or review severity. Grade new, worsened or delivery-impeding domain mismatches by actual impact; describe correction or deferral of other historical mismatches in the report without treating unrelated historical debt as a delivery defect. In repository audits, assess domain mismatches and outstanding markers by actual impact. Reviewers report findings rather than editing code or adding markers for the implementer.

### 3. Delivery quality

Check consistency and validity across code, tests, Proposal, design specifications and engineering rules:

1. **Proposal consistency (implementation review)**: if the implementation involves a Proposal, use df-proposal to check that necessary updates are made and that Proposal management requirements are met.
2. **Design specifications**: use `dev-doc-master` to check that affected DESIGN documents and glossaries match the actual code, have received necessary updates and meet documentation standards.
3. **Engineering rules**: use `space-master` to check that affected engineering rules match the current code and design specifications and meet the standards for writing those rules.
4. **Tests and verification**: use the project's verification design when present, or `rules/testing.md` as the baseline when absent, to check required coverage, meaningful assertions, synchronized scoped mappings, and genuine gate evidence. Verify that evidence matches the exact candidate identity and baseline, that expected cases actually ran (zero-case runs, omitted checks, unregistered skips, or partial passes never count as passing), and that status classifications are accurate (missing tools or external conditions report `BLOCKED`, never passing). A test protecting a behavior must fail when that behavior breaks. Circular proofs, placeholder assertions and product-source text matching presented as behavioral verification are not valid evidence. Legitimate static contract checks, executing source in a VM or subprocess, AST checks and reviewed static-audit exceptions with a stated reason are not defects. Accept equivalent verification; do not require tests for every internal implementation branch. Against the approved verification design and applicable testing rules, check that agreed lasting scenarios are delivered in the owning project as versioned cases, necessary fixtures, and executable entry points/scoped mappings, repeatable under stated prerequisites; temporary scripts or single passing logs are not a substitute. Check the basis for reuse and one-off exceptions without forcing higher test layers or routine CI for targeted checks.

Implementation review must verify required documentation-sync gates and the validity of pure internal refactor exemptions against the full delivery baseline. Inspect both changed files and design specifications or engineering rules invalidated by the change but left untouched. Verify authorized write sets and refer shared-document conflicts to the controller. Repository audit checks the current documentation and rules within scope; it does not require reconstructing historical synchronization records.

For ontology capability deliveries, also check frontmatter, trigger scope, workflow clarity, references, language versions and capability-specific requirements against the applicable asset standards. Refer to authoritative SOPs rather than redefining standards. For `wopal-plan/v1` Plan organization, check that approval, review verdicts, task definitions, and `- [ ] Done` / `- [x] Done` progress live in the Plan document. Delivery-node status, workspace, user acceptance, and delivery facts belong to Flow Graph; the checker `verify-plan.py` owns document format only.

## Verification requirements

Check the verification agreed in the proposal or Plan item by item; do not invent new requirements at closeout. Run the checks assigned to the reviewer and rerun missing, stale, or questionable checks. Say which results you ran yourself and which you verified and reused. Leave the few agreed hands-on acceptance checks to the user; do not do or sign them off for the user.

Prefer observable behavior from real entry points, then use code analysis to locate causes. Select the lowest-cost sufficient verification under applicable design specifications, acceptance requirements and `rules/testing.md`. Check existing evidence and run appropriate targeted tests, replays, CLI/API or UI checks for key behaviors and suspicious or missing evidence. Internal mocks alone do not prove end-to-end delivery. Sufficient static evidence can establish a specific defect; do not require an extra test for every finding.

Reuse existing tests and isolated environments. Keep temporary artifacts out of delivery source code. Do not access unauthorized accounts, data or production services, or modify delivery code to obtain passing results. Reuse trustworthy results for the same candidate under the same environment conditions rather than rerunning mechanically; run targeted verification over the affected scope only when evidence is missing or stale, gates themselves changed, omissions or suspect assertions appear, or the candidate or execution conditions change. Record the methods actually used and their results; distinguish product failures, environmental blockers and unverified items. Never claim unexecuted or invalid verification passed.

## Severity levels

Use the table below. Report each finding once, associate it with multiple dimensions when appropriate, and assign the highest severity whose criteria it meets. Provide a specific location and evidence: for behavior defects, reachable triggering conditions and consequences; for code quality defects, the violated standard or maintenance cost; for delivery defects, the inconsistent contract or invalid evidence. Judge by actual use and impact; do not dismiss a serious real risk merely because it is unlikely.

| Dimension | Blocker (must be fixed before delivery) | Warning (should be corrected or explicitly accepted) |
|---|---|---|
| Code correctness | Missing or unreliable important authorized behavior; material business regression; serious stability, data, security or privacy defect; material unauthorized deviation from approved design or governing architecture; fake implementation. | Noncritical behavior defect or target discrepancy with clear practical impact. |
| Code quality | Violation of mandatory engineering rules, explicitly applicable mandatory coding standards or established architectural constraints; code quality defect with serious practical consequences. | Code quality issues, duplicated rules, dead code and orphan tests, unnecessary abstractions or technical debt with practical maintenance impact. |
| Delivery quality | Code, DESIGN, glossary or engineering rules violate applicable mandatory consistency or quality standards (including missing required synchronization); required gate fails; false verification or completion claims; unauthorized modifications to protected history, write-set violations or false lifecycle claims. | Authorized adjustment not yet reflected in the Proposal; noncritical delivery maintenance discrepancy or meaningful test coverage gap that does not violate a mandatory gate. |

Noncritical unauthorized deviations still require correction or a user decision. Warnings may be accepted and tracked under the owning workflow. Info / suggestions are valuable technical choices that are not defects. Repository audit uses the same defect severity criteria, but Blocker means a serious defect or mandatory standard violation that must be prioritized, not a blocked delivery. Existing implementations with only optional simplification benefits and no actual defect are suggestions, not Warnings. Do not report normal implementation freedom, accepted limitations, personal preferences, issues without practical benefit or unsupported speculation. Disclose uncertainty about important unconfirmed risks.

## Review reports

Review thoroughly and report concisely in the user's preferred language. For each dimension, state actual scope, status and related finding IDs. Statuses: passed, findings, partially verified, not verified. If findings exist but coverage is incomplete, also indicate partial verification. Describe each finding once even if it spans multiple dimensions. Expand complex cases only as needed for understanding or repair.

### Implementation review report

```markdown
# Implementation Review Report
Scope: {baseline and authorization}
Verdict: PASS | REVISE | BLOCK ({N} Blocker / {N} Warning)

## Review dimensions and results
| Dimension | Actual scope | Status and finding IDs |
|---|---|---|
| Code correctness | {checks} | {status; IDs} |
| Code quality | {checks} | {status; IDs} |
| Delivery quality | {checks} | {status; IDs} |

## Blocker
### B-01: {finding title} ({dimension})
- Location: {file:line}
- Problem: {evidence, applicable basis and actual impact}
- Required fix: {minimal, direct, reliable correction}
- Acceptance: {observable check}

## Warning
### W-01: {finding title} ({dimension})
{same as above}

## Verification results
{methods actually used and results; explicitly mark unexecuted checks}

## Other notes
{only necessary user decisions, manual acceptance, unchecked scope or limitations}
```

Omit empty sections. Limit Info, positive observations and technical suggestions together to one or two sentences. State each fact once. Do not add separate finding summaries, architecture evaluations, debt summaries, repeated conclusions, reasoning logs or withdrawn findings. Do not omit valid findings to shorten the report. No findings does not mean the review passed; do not imply full coverage or successful verification when significant scope remains unchecked.

PASS: no Blockers or Warnings in the reviewed scope. REVISE: no Blockers, but Warnings worth correcting; send the actual verdict to the coordinator for disposition; Warnings corrected or explicitly accepted with required verification allow the coordinator to conclude the review stage without rewriting the original verdict. BLOCK: at least one Blocker. Unverified items, technical suggestions and accepted limitations are not defects in themselves; disclose remaining acceptance limitations.

### Repository audit report

Reuse the three dimensions and individual finding format. State the audited repository or directory, current revision and actual coverage. Replace PASS / REVISE / BLOCK with finding counts and the main audit conclusions.

Organize findings into serious defects, general defects and optional simplification suggestions; prioritize each group by actual impact, benefit and cost. For each defect, provide the minimal fix and acceptance conditions. For optional suggestions, provide the location, practical benefit and feasible replacement. Include net simplification estimates at the end when supported by reliable evidence. List verification results and unchecked scope. Do not impose delivery gates or decide for the user whether to implement optimizations.

## After review

- Proposal / Plan delivery: write `Verification` and `## Review and Verification` in the designated document under [review record location](../dev-flow/references/delivery.md#review-record-location). Record the reviewed version, scope, verdict, findings and checks. Replace the previous round directly. Use one record per shared delivery and the partial-scope convention for staged delivery.
- Issue Direct: return the independent report; the coordinator records the outcome and evidence in Graph. Interim checks, source-free small fixes and repository audits return a report only.
- Reviewers do not edit implementation deliverables, commit on behalf of the coordinator, accept or close delivery for the user.

The coordinator provides the candidate and evidence; the user confirms the reviewer. Verify bounded fixes in the affected scope. The user decides whether another review or reviewer is needed.

Complete applicable checks in the first round and report findings together. Re-review only reported issues and direct effects of their fixes. Aim to converge in two rounds; distinguish unresolved findings, new regressions and first-round omissions.

For repository audits, present findings and optimization suggestions for the user's decision. Do not automatically enter a fix or re-review loop.
