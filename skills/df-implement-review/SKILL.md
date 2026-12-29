---
name: df-implement-review
description: >
  Independently review code correctness, code quality and delivery quality.
  Use for implementation, commit, PR and full-delivery reviews, and audits of an existing repository or a specified directory.
  Use df-proposal-review for pre-implementation Proposal and Plan reviews.
---

# Implementation Review

## Review purpose and basis

Review to establish that the implementation is correct, the code is maintainable and the delivery is trustworthy, not to find as many problems as possible. Judge against user requirements, approved design and applicable engineering rules, considering the product's current stage, actual use, deployment environment, scale and trust boundaries. Ensure necessary correctness and quality while avoiding unnecessary defenses, abstractions, refactoring and testing costs.

Proposal review evaluates the design itself; implementation review evaluates whether the code correctly implements the approved design. Preserve implementation freedom within the contracts and accepted trade-offs. If a design change is necessary, explain its actual impact and leave the decision to the user.

Independently examine the code and verification evidence. For formal reviews, first confirm the write-back target under [dev-flow review record location](../dev-flow/references/delivery.md#review-record-location); the reviewer records the conclusion after the review.

## Review modes and scope

| Mode | Subject and basis | Output |
|---|---|---|
| Implementation review | Specified changes, commits, PR or full delivery; user requirements or relevant Proposal, Issue, Plan, applicable design specifications and engineering rules (including adjustments explicitly approved during implementation) | PASS / REVISE / BLOCK for this delivery |
| Repository audit | Current state of the specified repository or directory and necessary direct dependencies; current design specifications, engineering rules and actual use | Existing defects and valuable simplification suggestions, prioritized by impact, benefit and cost; no delivery verdict |

**Implementation review**: use the supplied `delivery_base` (isolation branch start or Flow Node `worktree.baseCommit`) or recorded branch starting point to read the full `git diff <delivery-base>...HEAD` and any explicitly included uncommitted changes; for a single commit or working-tree change, inspect the specified diff. Trace real entry points, callers and direct impacts outside the diff. Report only defects introduced or worsened by the change, or defects that impede this delivery. Unrelated historical debt does not affect the verdict. If the baseline or authorization is unclear, clarify it first; if unavailable, disclose the limits of the assessment and continue independently verifiable checks.

**Repository audit**: first understand project entry points, module responsibilities, dependencies, tests and documentation, then examine the three dimensions below. No diff or approved Proposal is required; do not reconstruct unrelated historical delivery processes. Check incomplete implementations, outstanding debt, unused dependencies, dead code and maintenance costs. Before recommending removal, verify dynamic loading, registered entry points, external consumers and build-time use; before recommending dependency replacements or system tools, confirm support across the minimum runtime version and target platforms. Aim for practical benefits, not fewer lines of code.

## Review checks

Examine all three dimensions, choosing depth according to the change's impact and risk. Trace direct impacts of issues sharing a root cause and consolidate findings. State the scope and reason for any incomplete checks.

### 1. Code correctness

- Verify from real entry points that authorized functionality, behavior contracts, acceptance requirements and scope boundaries are satisfied, with neither omissions nor unauthorized additions. Check missing wiring, fake implementations and direct impacts on existing functionality.
- Inspect interfaces, data, configuration, defaults, invocation order, side effects and failure behavior. Trace callers and shared test infrastructure affected by behavior changes. When callers are numerous, select representative paths by contract and actual use, and disclose unchecked scope.
- Examine logic, exceptions, concurrency, lifecycle, validation, authorization, security, privacy, resource cleanup and performance under real inputs, state transitions and trust boundaries.

### 2. Code quality

- Check applicable engineering rules, coding standards and architectural constraints; examine whether responsibilities are clear and the implementation is direct and maintainable.
- Check unused dependencies, dead code and orphan tests, especially those left without production use when replacing an implementation. Examine duplicated rules, unnecessary abstractions and technical debt with practical maintenance costs. Reasonable simplifications that meet current needs and have explicit upgrade conditions (including compliant `simplified:` markers) are not defects.
- Apply the domain-model alignment rules in `df-implement`: verify business-related modules, directories, packages, types, interfaces, names and responsibilities against the settled design, domain glossary and approved target. Do not force domain terminology onto ordinary technical names. Check actual mismatches and `FIXME(domain-alignment):` markers in affected code and direct dependencies: safely correctable issues within the authorized scope should have been fixed and verified; deferred issues must state the actual mismatch, correct direction, reason and correction condition; report issues outside the write set to the coordinator; remove resolved markers. Markers do not replace required fixes. Grade new, worsened or delivery-impeding mismatches by actual impact; for other historical mismatches, only describe their disposition. In repository audits, assess current practical impact.

### 3. Delivery quality

Verify consistency across code, tests, documentation and engineering rules, and the validity of verification evidence:

- **Proposals and documentation**: use `df-proposal`, `dev-doc-master` and `space-master` to check whether applicable Proposals, DESIGNs, domain glossaries and engineering rules at every relevant tier are accurate, mutually consistent, meet their respective quality requirements and have received necessary updates alongside implementation. For implementation reviews, verify documentation-sync gates, pure internal refactor exemptions and authorized write sets against the full delivery baseline, including documents affected but left unchanged. Refer shared-document conflicts to the coordinator. Repository audits check current consistency without reconstructing historical synchronization records.
- **Test assets**: follow the project's verification design, or `rules/testing.md` when absent. Check coverage of key behaviors and agreed scenarios, assertion validity, formal execution entry points and scoped check mappings. Agreed lasting scenarios must have versioned cases and necessary fixtures, repeatable under stated prerequisites. Temporary scripts or single-run logs cannot replace lasting cases. Tests must detect when the behavior they protect breaks. Placeholder assertions, circular proofs and source-text matching presented as behavioral verification are invalid; applicable static contract checks and justified static-audit exceptions are valid. Accept sufficient existing coverage and equivalent verification; do not require tests for every implementation branch or unilaterally raise test layers or expand routine CI.
- **Ontology and Plans**: check ontology capabilities against applicable asset standards for frontmatter, trigger scope, workflow, references, language versions and capability-specific rules. In a `wopal-plan/v1` Plan, approval, review, Task definitions and `- [ ] Done` / `- [x] Done` progress belong to the Plan; delivery-node status, workspace, user acceptance and delivery facts belong to Flow Graph. `verify-plan.py` checks document format only. Refer to authoritative SOPs rather than defining new standards.

## Verification methods

Check agreed acceptance requirements and applicable gates item by item. Run the checks assigned to the reviewer and reuse trustworthy results for the same candidate under equivalent execution conditions; rerun only when evidence is missing, stale, questionable or affected by the change. Leave agreed hands-on user acceptance to the user.

Prefer existing tests and isolated environments, verifying observable behavior from real entry points. Choose the lowest-cost method sufficient to establish the conclusion: targeted tests, replays, CLI/API or UI checks, or static analysis. A mock establishes behavior under its simulated conditions, not end-to-end delivery by itself. Sufficient static evidence can establish a defect; an additional test is not required for every finding.

Verify the actual candidate, baseline, environment, commands, results and whether expected cases really ran. Zero-case runs, omitted checks, unregistered skips, partial passes and invalid assertions do not count as passing. Mark checks lacking necessary tools or external conditions as `BLOCKED`; distinguish product failures, environmental blockers and unverified items. State which evidence was obtained independently and which was verified and reused. Keep temporary artifacts out of delivery source code; do not access unauthorized accounts, data or production services.

## Defect assessment and severity

**First establish whether a defect exists, then decide whether it needs fixing and whether it blocks delivery.** Before reporting any proposed defect, check each of the following:

1. **Basis**: identify the applicable requirement, contract, mandatory rule or specific quality defect and its relationship to the review scope. Interpret rules according to their actual meaning and applicability, without expanding existing requirements.
2. **Evidence**: provide code locations and facts. A behavior defect needs a triggering path supported by actual use, operating conditions or a credible threat; a code or delivery quality defect needs a specific rule violation, maintenance burden or invalid evidence. An artificially constructed failure establishes behavior under those conditions, not by itself that a practical defect exists. Real risks need not have caused an incident before being addressed.
3. **Impact**: explain the practical consequences of leaving the defect unfixed. For security and privacy, distinguish the nature of the data, access permissions and actual harm; do not classify every data exposure or theoretical exception as a serious risk. An established violation of an applicable mandatory rule is itself a defect, even if no incident has occurred.
4. **Necessity**: judge whether the issue warrants resolution in the current delivery based on impact and repair benefit. Follow the minimal implementation principle in `df-implement`: require only the direct correction sufficient to eliminate the defect and satisfy the contract, without adding unnecessary defenses, architecture or testing burden. Repair cost does not excuse mandatory requirements or serious real risks.

Do not report speculation lacking an applicable basis, evidence or practical impact as a defect, or downgrade it to a Warning merely to retain it. Offer non-defect improvements only as optional suggestions when evidence establishes a clear benefit. Omit personal preferences, normal implementation freedom and accepted limitations. For important but unconfirmed risks, disclose uncertainty and investigate as needed rather than treating speculation as a basis for a verdict.

Assign severity only to established defects using the following table. A Blocker must be resolved before delivery. Do not block merely because a check fails or an improvement is theoretically possible; first establish that the check is required, the failure is genuine and it applies to this delivery.

| Dimension | Blocker (must be fixed before delivery) | Warning (should be corrected or accepted by the user) |
|---|---|---|
| Code correctness | Missing or unreliable important authorized behavior; material business regression; serious stability, data, security or privacy defect; material unauthorized deviation from approved design or governing architecture; fake implementation | Behavior defect or target discrepancy with clear practical impact that does not prevent delivery of the main functionality |
| Code quality | Violation of explicitly applicable mandatory engineering or coding standards or architectural constraints; code quality defect with serious practical consequences | Code quality issues, duplicated rules, dead code, excessive abstraction or technical debt with practical maintenance costs |
| Delivery quality | Violation of applicable mandatory documentation consistency or quality standards (including required synchronization); genuine failure of a required gate; false verification, completion or lifecycle claims; unauthorized modification of protected history or write-set violations | Authorized adjustment not yet reflected in the Proposal; noncritical delivery discrepancy with practical impact or test coverage gap that does not violate a required gate |

Noncritical unauthorized deviations also require correction or a user decision. Repository audits use the same severity criteria, but a Blocker denotes a defect that must be prioritized, not a blocked delivery.

## Review report and verdict

Use the user's preferred language. Make the specific problem and consequences understandable to the user before providing the locations and evidence needed by the implementer. Report each finding once, associate it with multiple dimensions where appropriate and assign the highest severity whose criteria it meets. Keep reports concise; omit repeated conclusions, reasoning logs and withdrawn findings.

- **PASS**: no Blockers or Warnings in the reviewed scope.
- **REVISE**: Warnings but no Blockers; return the verdict to the coordinator for disposition. Once Warnings are corrected or explicitly accepted by the user and required verification passes, the coordinator may conclude the review stage under the existing workflow without rewriting the reviewer's original verdict.
- **BLOCK**: at least one Blocker established by the above assessment, which must be resolved and verified.

Unverified items and environmental blockers are not product defects in themselves. Neither invent Blockers on that basis nor represent them as passed. When critical verification remains incomplete, state that delivery cannot yet be considered verified. Technical suggestions do not affect the verdict.

### Implementation review report

```markdown
# Implementation Review Report
Scope: {baseline, candidate and authorization}
Verdict: PASS | REVISE | BLOCK ({N} Blocker / {N} Warning)

## Review dimensions and results
| Dimension | Actual scope | Status and finding IDs |
|---|---|---|
| Code correctness | {checks} | {status; IDs} |
| Code quality | {checks} | {status; IDs} |
| Delivery quality | {checks} | {status; IDs} |

## Blocker
### B-01: {plain-language finding title} ({dimension})
- Location: {file:line}
- Problem: {basis, evidence and practical consequences}
- Required fix: {necessary and minimal correction}
- Acceptance: {observable check}

## Warning
### W-01: {plain-language finding title} ({dimension})
{same as above}

## Verification results
{methods actually used and results; distinguish independent and reused evidence}

## Other notes
{necessary user decisions, manual acceptance, unchecked scope or limitations}
```

Dimension statuses: passed, findings, partially verified, not verified. If findings exist but checks are incomplete, also indicate partial verification. Omit empty sections. Limit Info, positive observations and optional suggestions together to one or two sentences. Do not omit valid findings for brevity.

### Repository audit report

Reuse the three dimensions and individual finding format. Identify the repository, directory, current revision and actual coverage; replace the delivery verdict with finding counts and main audit conclusions. Organize findings into serious defects, general defects and optional simplification suggestions; state their locations, practical impact or benefit, minimal correction or alternative, and verification requirements. Include net simplification estimates when supported by reliable evidence. List verification results and unchecked scope.

## After review

- Formal Proposal / Plan implementation review: update `Verification` and `## Review and Verification` in the designated document under [review record location](../dev-flow/references/delivery.md#review-record-location). Record the candidate, scope, verdict, findings and verification results, directly replacing the previous round. Use one record per shared delivery and the partial-scope convention for staged delivery. At closeout, Proposals remove `## Review and Verification` when moving to `implemented/`, while archived Plans keep their final `## Review and Verification` in `done/`.
- Issue Direct: return the independent report; the coordinator records the verdict and evidence in Graph. Interim checks, source-free small fixes and repository audits return a report only.
- Reviewers do not modify implementation code, tests, design or acceptance criteria, commit on behalf of the coordinator, or accept or close delivery for the user.

The coordinator provides the candidate and evidence; the user confirms the reviewer. Complete applicable checks in the first round and report findings together. Re-review only reported issues and direct effects of their fixes; aim to converge in two rounds and distinguish unresolved findings, new regressions and first-round omissions. When the user corrects a judgment or clarifies a constraint, reassess affected findings and related contracts, withdrawing, adjusting or retaining them based on evidence. Do not insist on findings that have lost their basis or withdraw unrelated valid findings. The user decides whether to re-review or change reviewers.

For repository audits, present findings and suggestions for the user's decision; do not automatically enter a fix or re-review loop.
