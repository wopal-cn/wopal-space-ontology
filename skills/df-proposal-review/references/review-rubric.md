# Proposal Review Rubric — Procedures by Mode

Detail behind the questions, per mode. Load this when a question needs its full method, the command cookbook, or a worked example.

**Purpose reminder**: this review answers "will this work if executed or adopted as written". Form is owned elsewhere — `python3 .wopal/skills/dev-flow/scripts/verify-plan.py <Plan path> [--project <id>]` for dev-flow Plans, `df-proposal/scripts/verify-proposals.py` for business Proposals, `scripts/verify-docset.py` for the doc-master document set.

Contents:
1. [Reading the artifact](#1-reading-the-artifact)
2. [Plan mode — Q1](#2-plan-mode--q1-do-the-parts-fit-together)
3. [Plan mode — Q2](#3-plan-mode--q2-are-its-statements-about-the-repo-true)
4. [Plan mode — Q3](#4-plan-mode--q3-will-executing-it-deliver-the-goal)
5. [Plan mode — Q4 Lean](#5-plan-mode--q4-lean)
6. [Business Proposal mode — P1–P5](#6-business-proposal-mode--p1p5)
7. [Document mode — D1–D4](#7-document-mode--d1d4)
8. [Severity calibration](#8-severity-calibration)
9. [Worked examples](#9-worked-examples)

---

When reviewing a proposal or Plan before implementation, check that each important change specifies what to check, how, who runs it, and what counts as passing. A check must expose a real failure, and its cost and resources should match the risk. Agents run automatable checks. Review a Plan for whether the arrangement can deliver and verify the approved goal; do not approve the design again.

## 1. Reading the artifact

Read the whole artifact once, with line numbers, before running any command. Build the three lists as you read:

1. **Facts** — every concrete claim about the repo, the system, or other documents (counts, paths, line anchors, doc sections, IDs, commands, flags).
2. **Symbols** — Plan mode: every code-like backticked name, with the Task that uses it and the Task that creates it. Document mode: every named component, capability, or contract, with where the document gives it an owner.
3. **Files** — every file path mentioned anywhere, with where it was mentioned.

Then run commands. Do not alternate between reading and verifying — each return costs more than the command saved. Keep the artifact's declared execution mode in mind from the start (sequential waves tolerate same-wave file overlap; claimed parallel waves require file-disjointness).

---

## 2. Plan mode — Q1: Do the parts fit together?

Start with the artifact, then verify producers provided by existing code, dependencies and interfaces where needed.

### 2.1 Expected file scope (no audit)

The Plan's scope and write-set description is the expected footprint, not a contract; the implementing agent backfills actuals at Done. **Do not diff task-level file lists against a coarse footprint.** Two things remain checkable:

1. **Stale operation premises**: a row declaring "create" for a file that exists, or "delete" for a file that is absent — the implementer hits a wrong turn on a false premise (WARNING).
2. **Parallel overlap**: files overlapping between waves under declared parallel execution (BLOCKER). Under declared sequential layers, overlap is the Plan's design — not a finding.

**Common false positive**: rows naming artifacts the code creates at runtime, not files the Plan writes — a generated artifact needs no producer.

### 2.2 Symbols have producers

1. Walk the Tasks in order. Collect code-like backticked names a task *uses*: function calls, upper-snake constants, exported types, fixtures, CLI flags, env vars.
2. Collect the names each task *declares*: "register X", "create Y", "export Z".
3. Match each used name to an existing source or producer Task: spelling matches, and any required new producer Task precedes the consumer.
4. When a task registers a *set* of names, verify every name used elsewhere appears in that set.

| Condition | Severity |
|---|---|
| New symbol with neither an existing source nor a producer Task | BLOCKER |
| Producer name differs from the consumer's expected name | BLOCKER |
| Producer sits in a later wave than its consumer | BLOCKER |
| Producer exists but its export/registration site is unstated and matters to wiring | WARNING |

### 2.3 Every acceptance has an owner, assigned to the right party

1. List the overall delivery gates under `## Verification` and the acceptance criteria under the Proposal's `## Acceptance criteria`.
2. Collect the referenced set from every Task's `**Verify**`.
3. Diff them. Overall acceptance nobody owns has no owner. Cross-task acceptance must be marked as such.
4. Check responsibility: tests, lint, typecheck, and scriptable assertions are run by agents; only the few small checks requiring human judgment remain for user acceptance.

**Plain-text acceptance before coding**: before implementation starts, an acceptance criterion may state the pass/fail rule in plain text when the exact test command will be filled in during implementation. Never flag a plain-text rule just for lacking a shell command yet; flag only rules that cannot catch a broken implementation.

### 2.4 Order matches dependencies

- Declared wave/dependency order must match the dependency table: no consumer before its producer.
- Declared execution mode must match reality: sequential waves tolerate same-wave overlap; claimed parallel waves require disjoint files.
- A required artifact already exists, has a viable acquisition path, or is produced by an earlier Task.

---

## 3. Plan mode — Q2: Are its statements about the repo true?

The repository is evidence of current facts; current user authorization governs the target. Verify material factual claims, not the old present-state DESIGN as a new Proposal target.

### 3.1 Command cookbook

| Claim class | Command | Notes |
|---|---|---|
| Counts ("36 capabilities") | count them in the source of truth | the count motivates work — get it right |
| Paths / filenames | `test -e`, `ls`, `rg --files` | |
| Line anchors ("`file.ts:619-669`") | `sed -n 'Np' file` at the target revision | see anchor-drift judgement |
| Document sections cited | `rg -n '^#{2,3} Section' doc.md` | the Plan's authority citation |
| Decision / issue IDs | `rg -n` the ID in its source of truth | |
| Commands and flags named in ACs | check the command exists and accepts the arguments | |
| Menu of "new" vs existing files | `test -e` | |

**Content-snapshot discipline**: state which content snapshot every check ran against — current working tree (which may include uncommitted changes), Base Commit, worktree HEAD, or integration HEAD. When the review target lives in the current working tree, check that current content by default; use a declared worktree HEAD when the review target is specifically that committed worktree state.

Content-snapshot discipline says **what was reviewed**; it is not a Git-hygiene gate. When a design / Plan / proposal is uncommitted, unpushed, unmerged, or untracked and the review target is the current working-tree content, **those Git states are never findings**. Do not infer a future worktree failure merely because an older HEAD, Flow Node `baseCommit`, or target branch does not yet contain the current change; that is a later delivery gate, not proposal quality.

### 3.2 Anchor-drift judgement

Line anchors locate code; they are not contracts. Probe the anchor and read a few lines around it:

- Lands on the described construct, or nearby with the construct clearly identifiable → pass
- Lands on unrelated code, or the construct is elsewhere → WARNING
- Construct does not exist at the stated revision → BLOCKER if the premise leans on it, else WARNING

### 3.3 Agreement with authorities

1. From Technical Context and `Pre-read`, list the design docs, rule files, and interfaces the artifact names as its basis.
2. Confirm the cited sections exist and say what is claimed.
3. For each decision, find the governing statement in the authorities and compare.
4. Classify divergence: **Acknowledged** (stated and justified → not a finding), **Deferred** (explicitly out of scope with a reason → not a finding), **Silent** (→ finding).

For Proposal-driven Plans, the current authorized Proposal governs the target; present-state DESIGN describes the system before the change. An authorized new target differing from current DESIGN is expected. Issue-derived Plans cite the authorized Issue scope. Legacy Plans retain their contract; new Plans follow `wopal-plan/v1` (Parse contract: `Format`, `Project ID`, `Source`, `Design Source` metadata, `### Task <id>: <title>`, `- [ ] Done` / `- [x] Done`, plus `Status`, `Verification`, and optional `Review`). Plans cannot autonomously override genuine safety/engineering rules; necessary rule maintenance follows implementation and DESIGN sync.

---

## 4. Plan mode — Q3: Will executing it deliver the goal?

Trace current authorized goals through real entry points, call paths, failures and acceptance; do not trust the artifact’s own coverage claims alone.

### 4.1 Goal covered

Split `## Goal` into independently meaningful parts; find the Task(s) delivering each. A part with no task is an intention, not a plan (BLOCKER).

### 4.2 Decisions delivered

1. For each `D-xx`, find the task(s) implementing it.
2. Confirm the delivery matches the decision's scope.
3. Scan task text for shrink words: `v1`, `simplified`, `static for now`, `hardcoded`, `placeholder`, `basic version`, `minimal`, `stub`, `not wired to`, `for now`.
4. Adjudicate, two questions in order: does the shrink contradict the Goal or a `D-xx`? Does a `D-xx` or scope statement **sanction** it? A sanctioned shrink is phased delivery — not a finding.

**Why a silent shrink is BLOCKER**: a reduced deliverable that reaches delivery review has already spent the execution budget. Phased delivery is fine when the artifact *says* it is a phase.

### 4.3 ACs that can fail

For each AC: if the feature were broken, would this check catch it? An AC asserting file existence where behavior is the claim proves nothing; one that merely repeats the task title proves less. A critical AC that cannot catch a broken implementation is BLOCKER; noncritical verification gaps are WARNING — `verify-plan.py` checks format, Done markers, review fields, and their detail consistency; you check whether the acceptance criterion actually proves anything.

### 4.4 Handoff possible

For each Task: knowing only the artifact and the declared `Pre-read`, could a competent implementer start?

- Interfaces, types, and outputs of earlier Tasks are **named**, not implied ("uses the shape from Task 2" is weak; "calls `parseConfig(path)` returning a `ParsedConfig`" is ready).
- The Task's own output is defined well enough for the next Task to consume.
- `Pre-read` files exist.

Flag only where the missing information would cause a wrong turn.

---

## 5. Plan mode — Q4: Lean

For every new item the Plan creates — module, class, interface, config surface, dependency, extension point — climb the ladder. Stop at the first rung that holds; the item must land at that rung.

### The ladder

1. **Does it need to exist at all?** One-implementation interfaces, one-product factories, config for values that never change, extension points with no consumer, layers with one caller. Speculative need = cut it, name the trigger that would justify it later.
2. **Already in this repo?** The Plan builds what a few files over already ships. Probe with `rg <pattern>` before flagging — the finding must name the existing implementation (`file:line`), or it is at most Info.
3. **Stdlib does it?** The Plan adds a dependency whose job the standard library already does. Name the stdlib function in the finding.
4. **Native platform covers it?** Code or a dependency doing what the platform ships (CSS over a JS polyfill, a DB constraint over app-side checks, built-in CLI flags over hand-rolled parsing).
5. **Shortest direct form?** The same logic a shorter, more direct form delivers. Show the shorter form in the finding.
6. **Cleans up what it replaces?** When the Plan replaces an existing module, helper, or dependency, check whether a task deletes the obsolete code, its old tests, and the unused dependency entry. Leaving replaced code behind turns it into dead code immediately.

### Dependency admission

Any new third-party dependency in the Plan needs a stated reason the ladder cannot satisfy: why stdlib, native platform, and every already-installed dependency fall short. A Plan that adds a dependency with no reason → WARNING. A Plan adding a dependency while rungs 3–4 hold → WARNING, and the finding names what it should have used.

### Severity

| Condition | Severity |
|---|---|
| Speculative abstraction or extension point | WARNING |
| Re-implementation of existing repo infrastructure (named `file:line`) | WARNING |
| New dependency while stdlib / installed packages cover it | WARNING |
| Replacement that leaves the old code, old tests, or old dependency behind | WARNING |
| Same logic in a shorter form | INFO |
| Style or naming preference | not a finding |

Leanness alone never blocks; report evidenced needless cost as Warning and technical preferences only as useful suggestions. No mandatory line or dependency reduction estimates.

### Ontology Proposal capability gate

Verify that each project Proposal (including ontology) authorizes production changes only inside its owning project. A product Proposal coordinates child Proposals for cross-project goals; dependency links confer no write authority.

On top of P1–P5, an ontology Proposal's deliverable must satisfy the platform's own capability standards:

- frontmatter `name` + `description`; triggering conditions live in the description
- body = workflow, output, notes; long content offloaded to `references/`
- scripts/ holds only deterministic, reusable logic
- no invented structure beyond the platform's asset anatomy

A proposal explicitly requiring a deliverable that violates a mandatory standard → BLOCKER. Unspecified implementation details are not findings. This gate checks the stated deliverable; implementation review checks landed files.

---

## 6. Business Proposal mode — P1–P5

A business Proposal is a determinate target specification and decision record. Review soundness, coverage and determinacy, not just prose. Read the proposal once, then read the `implemented/` records it touches before forming any verdict: a supersession claim can only be judged against the record being superseded.

Before the five checks, establish the actual problem and applicable constraints, including release stage, real users, deployment shape, existing configuration/data and confirmed compatibility tradeoffs (verify these where they affect judgment). Do not assume every project is a mature product with many customers. Review whether the target can be achieved correctly, not whether an imagined maximally comprehensive system could be built.

### 6.1 P1 — Is the decision actually decided?

Locate the sentence that chooses. Then test it two ways:

1. **State the choice from memory.** Close the proposal. Can you say what was chosen and what was excluded? If not, the reader will invent the answer during implementation.
2. **Test the boundary.** Does the proposal say what it will not do? An empty boundary is not a scope; it is a blank cheque.

Build a compact evidence map (authority or confirmed decision → target section → expected behavior and acceptance). Select applicable domains from `df-proposal/references/practices.md` and apply the five-point behavior coverage from `dev-doc-master`. Exercise concrete normal, failure and boundary scenarios: actors, inputs, owners, state transitions, defaults, permissions, side effects, partial failure, recovery and compatibility. Check definitions against the glossary and owning DESIGN. For each changed interface, data or configuration contract, verify the concrete identifiers, shapes and behavior required by the domain practice; general principles or acceptance alone do not establish these specifications. If two independent implementers could legitimately choose materially different responsibilities, state, interfaces or behavior, identify the missing decision and divergent outcome. Missing material decisions or critical contracts block readiness; harmless implementation freedom is not a finding. Compare available settled discussion conclusions with the specification; disclose unavailable discussion evidence rather than assuming decisions.

Walk the core business path first to check that the rules and collaboration actually solve the original problem, then examine relevant failures and boundaries. Interface behavior, defaults, rule precedence, state and error semantics are design; leave internal function decomposition, algorithms and test filenames that do not affect contracts to the implementer. Contracts settled by valid references need not be restated.

Approval trail:

| Signal | Reading |
|---|---|
| `Status: approved`, plus `Approved` (date and person) and `Delivery` | plausible authorization; still confirm the conversation, never the file alone |
| `## Proposal` states concrete inclusions **and** exclusions | usable scope |
| `## Proposal` has no boundary (says "everything" or leaves edges open) | scope absent → WARNING, or BLOCKER when a Task depends on the missing edge |
| Substantive adjustment after approval lacks user authorization | unapproved new scope → BLOCKER; explicit user authorization not yet integrated into current Proposal → WARNING |
| `Status: approved` with no approval block | the verifier catches the shape; report it as unauthorized content, not a formatting nit |

**Do not accept a valid format as proof of approval.** The verifier checks that the fields exist and read correctly. Only the conversation establishes that a human granted them. When the authorization evidence is unavailable, disclose it in other notes rather than assuming either way. Before acceptance, the Proposal owner integrates explicit user-authorized adjustments under `df-proposal` without duplicate approval.

### 6.2 P2 — Do the stated facts hold?

Same command cookbook and revision discipline as §3. A proposal usually makes fewer, heavier claims than a Plan: file paths, current defaults, error strings, counts, and "today the system does X". Each one is a premise for the decision, so a false one is expensive.

Independently discover applicable `AGENTS.md`, product PRD/architecture, project and affected module DESIGNs, companion contracts and glossary by following binding relationships. For each material target decision, classify it as inheriting a constraint, explicitly changing a named decision within scope, or silently conflicting. Cite both authority and target clause (or absence), and the affected behavior/ownership. An explicitly scoped target change is legitimate; unchanged constraints remain binding. Silent material violations block; grade missing references by impact. Verify critical feasibility with code, tests or focused probes; disclose unavailable evidence and do not certify material unverified claims.

Transition is part of delivery feasibility: when a change affects configuration, data, dependencies or environments in use, check how they enter the new contract. If compatibility is unnecessary and manual adjustment is viable, check affected items, adjustment rules, cutover order, responsibility and effective-state confirmation only; do not require code migration, dual operation or a new version unless an applicable mandatory constraint requires it. Check actual prerequisites, such as old defaults persisted to disk or a dependency that must land first. Block when there is no viable transition or a necessary omitted step would prevent an existing environment from working; leave exact commands and execution arrangements to implementation.

### 6.3 P3 — Are decisions final and historically sound?

Check the final choice and scope in the target itself. Review separate Design Decisions rationale only where df-proposal requires lasting context; genuine rejected options and residual consequences may explain the choice, never authorize implementation alternatives. Do not demand invented alternatives or a separate rationale section. Then check the supersession ledger:

| Situation | Verdict |
|---|---|
| New proposal changes a default/boundary/decision and names the superseded and surviving parts of the older `implemented/` record, with a relative link | fine |
| `implemented/` decision edited in place, no new proposal | BLOCKER — a historical decision was rewritten |
| Former `implemented/` proposal moved back to `proposed/` | BLOCKER — the transaction record is gone |
| Old `implemented/` record edited before the new scope is fully delivered | BLOCKER — unshipped change presented as current fact |
| Full replacement with the old record left active and contradictory | BLOCKER |
| Full replacement with the old rationale absorbed, or the old record archived | fine |
| Paths, names, or implementation details synced, decision unchanged | fine — required behavior |

The mechanical part (does the file's `Status` match its directory, is the skeleton right, do links resolve) belongs to `verify-proposals.py`. Do not repeat it; use its output as the starting fact base.

Independently follow the changed contracts to find affected documents and usage surfaces: owning DESIGNs, applicable rules/glossaries, configuration examples, READMEs, skills and other materials describing the behavior. Check that delivery scope and acceptance include necessary synchronization; grade omissions by impact. Leave unaffected documents alone and do not rewrite to fill a checklist. Present-state DESIGN is synchronized after implementation and verification; existing descriptions of the old behavior are not themselves defects now. Missing necessary delivery synchronization is the review issue.

### 6.4 P4 — Can it be falsified?

For cross-project Proposals, trace delivery and acceptance dependencies together: can each project complete independently, how is the required dependency version obtained, and who runs integration verification in which isolated environment? If a delivered upstream version is required, the upstream must not wait for downstream acceptance. For unmerged candidates, verify a real loading/execution path. A critical acceptance check without a viable path or a cyclic delivery dependency is a Blocker; evidenced needless integration cost is a Warning.

Trace each material changed contract and affected invariant to acceptance and back. Apply the "if it were broken, would this catch it" test. Inspect verification boundaries and relevant tests: private mocks cannot prove public journeys or real collaboration they bypass. When the project has a verification design, verify that a feature Proposal's acceptance aligns with its existing entry points, impact-selection scenarios, and layering conventions without unnecessarily promoting low-level branches to end-to-end or omitting shared contracts; when the Proposal establishes or adjusts a project's verification mechanism, or no project verification design exists, check lowest-cost sufficient proof, current-delivery-only scope, controlled-double boundaries, and missed-run / zero-case safeguards directly against `rules/testing.md`, without demanding exact commands prematurely. Check risks in the design itself: mitigations are enforceable contracts with acceptance, critical feasibility established, residual consequences and controls explicit for user acceptance. A risk section is optional; 'implementation should be careful' does not resolve a design problem. Block critical unprovable acceptance or unresolved material design risks; grade lesser gaps by impact.

Partial-delivery discipline: a proposal in `proposed/` with `Status: approved` may be unimplemented, partially delivered or awaiting acceptance. The finding is the opposite — claiming the approved scope is complete when the evidence shows a subset, or presenting a partial scope in the wording of full delivery.

Check each critical scenario's initial conditions, action, actual observation point, pass criterion, layer and executor; reuse existing tests that prove the behavior. Distinguish deterministic contracts controlled by the system from business effects dependent on external systems: the former need repeatable acceptance, the latter stated observable effects and limitations, not a guarantee the product cannot control.

### 6.5 P5 — Is this the lean decision?

Same ladder as §5, applied to the decision:

1. Does the decision need to exist — is current behavior actually a problem?
2. Is it already settled by an `implemented/` record or an active rule? Name the file.
3. Is a smaller decision enough?
4. Does it clean up the decision it replaces?

Apply the same ladder to your own proposed corrections. If a simple rule, existing mechanism or one-time operation suffices, do not require a dedicated switch, automated migration, redundant validation or additional testing infrastructure. Avoiding complexity does not justify omitting necessary behavioral specifications, safety constraints or verification.

### 6.6 Reviewing the Plan derived from an approved Proposal

The decision is closed; this review is about execution. Check:

- **Scope fidelity** — every Task maps to a slice of the approved Proposal's scope, and no Task exceeds it.
- **Coverage** — every part of the approved scope has a Task; nothing is quietly dropped.
- **Ordering and handoff** — normal Plan-mode Q1/Q3 concerns, unchanged.
- **No second approval** — a Task that merely chooses a different internal approach, uses another library, or splits the work differently is not a finding, as long as the approved design decisions, behavior and governing constraints hold.

A Task outside the approved scope → BLOCKER (unapproved work). A silently dropped part of the scope, presented as complete → BLOCKER. If the Plan shows the approved scope cannot be delivered as written, raise a Requirement Question for the user; do not redesign during review.

---

## 7. Document mode — D1–D4

No tasks to schedule, so the questions reshape. Q4's name and severity cap carry over.

### D1 — Does the document cohere?

Read for: contradictions between sections; terms used before definition or used two ways; components, states, or contracts the document introduces without an owner; sections that depend on context the document never provides.

**Structure conformance**: when the document belongs to the `dev-doc-master` set, structural rules (header zones, naming, field vocabulary, sub-DESIGN discovery) are governed by `dev-doc-master/references/consistency.md`. The mechanical part is already scanned by its quality gate (`scripts/verify-docset.py`) — run it when available and spend your review on what the script cannot see: whether the *content* honors the structure (a link pointing at a document that no longer governs this one, a companion misclassified as a sub-design).

**No header sub-DESIGN index.** Main DESIGNs — product and project alike — deliberately omit a `Sub-DESIGNs` enumeration. Sub-documents are discovered by `DESIGN-*.md` filename plus their `Parent` header link, and the main document links them from its body, usually the `## Module Architecture` map. Reporting "the main DESIGN header lists no sub-DESIGNs" is a false positive. The real defect is the opposite: a sub-DESIGN reachable only from the header, which `verify-docset.py` reports as an orphan.

| Condition | Severity |
|---|---|
| Internal contradiction on a load-bearing statement | BLOCKER |
| Undefined term with real ambiguity | WARNING |
| Component or state introduced without an owner | WARNING |
| Applicable DESIGN or rule fails mandatory structure/quality gate | BLOCKER; reuse actual results and avoid duplicate findings |

### D2 — Are its statements about reality true?

Same mechanical probes as Q2 (command cookbook, revision discipline, anchor drift). Additional checks in document mode:

- **Sibling-document conflicts**: two documents describing the same system differently. Apply the authority rule from 3.3 first; a silent divergence is a finding.
- **Present-state vs product intent** (doc-master set): the line depends on the document kind.
  - *Project and module present-state DESIGNs* (`DESIGN.md`, `DESIGN-<module>.md`) describe shipped, verified reality. "deprecated", "legacy", "moved from", "no longer", "已废弃" narration is a finding, and so is unbuilt proposal content presented as a live capability.
  - *Product PRDs and product DESIGNs* own product intent and may plan ahead of implementation. Forward-looking content is legitimate. What remains a finding is process narration — how the plan changed, what was tried and dropped — and any claim that something ships when it does not.
  - Name the document kind in the finding. Applying the present-state rule to a product DESIGN, or tolerating history narration in a module DESIGN, is a mis-scoped finding.

| Condition | Severity |
|---|---|
| Claim the code contradicts on a load-bearing path | BLOCKER |
| Stale fact in present-state DESIGN or conflict with applicable rules | BLOCKER; noncritical Proposal fact drift is graded by impact |
| Module DESIGN violates governing present-state writing requirements | BLOCKER |
| Cosmetic drift | INFO |

### D3 — Is the goal sound?

- **Decidable goal**: an observer can tell whether the goal was met. "Make the system more robust" is not decidable; "submits with zero schema errors" is.
- **Stated boundary**: the document says what it does not cover, or points where the boundary lives. A missing boundary is a blank check the implementer will cash.
- **Requirement gaps**: a user problem stated with no requirement answering it. The consumer of this document fills the hole silently, with their own guess.
- **Silent decisions**: choices a reader must make are stated or flagged, not buried in prose.

| Condition | Severity |
|---|---|
| Goal that cannot be judged met or unmet | BLOCKER |
| Missing boundary on a load-bearing area | WARNING |
| Requirement gap (problem without an answer) | WARNING |
| Silent decision the reader must make | WARNING |

### D4 — Is it lean?

Every feature, section, and abstraction earns its place against the goal:

- features answering no stated problem
- extension points for phases that may never come
- boilerplate structure the template suggested but the content does not need
- configuration surfaces with no reader

Template conformance is not a goal — structure serves the document's content, not the other way around. Pure leanness follows Q4; violations of mandatory DESIGN or rule quality standards → BLOCKER. No mandatory reduction counts.

### Writing style gate (all modes)

The artifact's language is part of its quality: plain, concrete, one idea per sentence, affirmative over negative, ownership over exclusion. This gate flags:

- jargon or invented abstractions a reader must decode twice
- machine-sounding prose (nominalization stacks, passive voice chains)
- negative definitions ("X does not do Y") where ownership ("Y is owned by Z") says it better

Severity: material writing defects impairing proposal comprehension → **WARNING**; isolated phrasing → **INFO**. A reviewed present-state DESIGN or rule violating governing skill quality requirements → **BLOCKER**. For skill deliverables in evolution proposals, the bar is explicit: description and body must be plain and precise enough that an agent knows what to do after one read.

---

## 8. Severity calibration

Four classes, defined by what the reader should do:

| Class | Meaning | Test to apply |
|---|---|---|
| **BLOCKER** | Wrong design, missing key goal/acceptance, unauthorized planned scope, false evidence, historical tampering, present-state DESIGN/rule inconsistency or mandatory quality violation | Apply SKILL.md to the actual defect |
| **WARNING** | Correct delivery is feasible, but noncritical ambiguity, verification gaps or evidenced unnecessary cost remain | Apply SKILL.md; real security defects and mandatory quality violations do not downgrade |
| **INFO** | Improvement worth knowing, no action required | "Would a reasonable author shrug?" |
| **Unverified** | Claim could not be settled from the workspace | "Could I not check this?" |

Blockers and Warnings require concrete evidence and impact; a mandatory document/rule quality violation is itself blocking evidence and needs no invented runtime failure. “It is not ready yet,” “it is not committed yet,” or “the final environment is not provisioned yet” is insufficient by itself.

Apply the counterfactual test to each proposed Blocker: if implemented as written, which material contract, user goal or applicable mandatory constraint would fail or face a concrete risk, on what real path, and why is the existing mechanism insufficient? For Warnings, identify the actual noncritical defect or unnecessary cost. Require only the smallest effective correction. Risk scenarios without a real basis are not defects; a security risk on a reachable path is graded by impact even if not reproduced. When the user corrects a premise, reassess affected findings and retain the others whose evidence still holds; complete previously omitted checks rather than mechanically issuing PASS.

Deliberately absent: **size/count thresholds**. Task count, file count, wave count, document length are never defects. Context budget is managed per task; a large cohesive artifact is normal.

### Calibration drills

| Situation | Correct verdict |
|---|---|
| Task references a nonexistent function with no viable producer | BLOCKER (Q1) |
| Task registers 5 error codes, a later task uses a 6th | BLOCKER (Q1) |
| Anchor `file.ts:964` lands at 967 on the described function | no finding |
| A DESIGN / Plan change is uncommitted, unpushed, or unmerged during review, while current working-tree content is available | no finding; review the current content |
| Current DESIGN changes are not in HEAD, so a future delivery worktree would not see them yet | no finding; later delivery gate, not a proposal defect |
| An AC requires final validation on a real Linux host and explicitly remains unchecked without that evidence; the current development machine has no Linux host | no finding (Execution dependency) |
| Plan contradicts a key behavior or authorization of the current approved Proposal | BLOCKER (pre-implementation target/scope error) |
| Authorized new Proposal target differs from existing present-state DESIGN | no finding; synchronize artifacts after implementation |
| Reduction to "v1" where `D-04` sanctions the static layer | no finding (Q3) |
| Reduction to "v1" where `D-04` says "config displays calculated costs" | BLOCKER (Q3) |
| Plan adds `fast-xml-parser` while stdlib ships no XML parser and none is installed | no finding (Q4 — rung 5 legitimately holds) |
| Plan adds a new utility module duplicating `src/lib/hash.ts:12` | WARNING (Q4 — rung 2) |
| Plan creates `AbstractStore` with a single `FileStore` implementation | WARNING (Q4 — rung 1) |
| Design doc's §2 says the scheduler owns retries; §5 hand-wires a retry loop in the worker | BLOCKER (D1 — load-bearing contradiction) |
| Module DESIGN violates governing present-state writing requirements | BLOCKER (D2 — document quality) |
| Product DESIGN describes a planned capability as future work, clearly marked as not yet shipped | no finding (product intent) |
| Main DESIGN has no `Sub-DESIGNs` header, sub-DESIGNs link back via `Parent` and are reachable from the module map | no finding (correct structure) |
| Sub-DESIGN exists on disk but only the header names it | BLOCKER (D1 — mandatory structure gate) |
| Business Proposal changes a shipped default and opens a new `proposed/` record naming the superseded decision | no finding (correct partial supersession) |
| An unreleased product explicitly drops legacy configuration compatibility, actual environments can be adjusted manually, and transition rules and effective-state checks are specified | no finding; requiring automated migration is overdesign (P2/P5) |
| The new version rejects a removed field still present in an active configuration, but the proposal omits how to clear it before cutover | BLOCKER (P2 — incomplete real delivery path); specify manual transition rules only |
| New rule precedence conflicts with an existing rule, and two reasonable implementations yield different outbound behavior | BLOCKER (P1 — clarify the contract, no new framework needed) |
| The reviewer demands a defense layer for possible future multi-tenancy only, with no need in current scope, real paths or mandatory constraints | do not report the missing defense (P5 — hypothetical need); if the proposal introduces the needless layer itself, report a Warning |
| AC only says to run CI, but neither existing nor planned cases observe the critical changed behavior | BLOCKER (P4 — add minimum sufficient acceptance, not an expanded test system) |
| A changed default invalidates existing usage guides and configuration examples, but delivery omits their synchronization | grade by actual impact (P3); noncritical documentation drift only is WARNING |
| The user clarifies that compatibility migration is unnecessary, but other critical contract and acceptance gaps remain | withdraw only the needless compatibility requirement; retain the other findings (independent judgment) |
| Business Proposal edits an `implemented/` record in place to change a default | BLOCKER (P3 — decision rewritten) |
| Business Proposal claims the approved scope is complete while a Task-level AC shows a subset | BLOCKER (P4 — partial presented as complete) |
| Plan derived from an approved Proposal splits work differently than the Proposal sketched, same behavior and boundary | no finding (no second design approval) |
| Plan derived from an approved Proposal includes a Task outside the approved scope | BLOCKER (scope exceedance) |
| Business Proposal has `Status: approved` and a well-formed approval block; the conversation granting it was not available to the reviewer | `Unverified`, not a finding |
| Design doc's goal is "improve developer experience" with no observable outcome | BLOCKER (D3 — undecidable goal) |
| Proposal explicitly requires mandatory triggers buried in the skill body rather than description | BLOCKER (mandatory capability standard) |
| Proposal body uses "leverage synergistic alignment layers" | WARNING (style gate) |
| A concern you could not check for lack of a sandbox | `Unverified`, never a finding |

---

## 9. Worked examples

### Example A — Symbol with no producer (Q1, Plan mode)

Task 2 registers five error codes: `A_MISSING`, `A_INVALID`, `S_MISSING`, `S_INVALID`, `C_UNRESOLVED`. Task 4 describes a failure branch "fail fast with `TEMPLATE_MISSING`".

```yaml
check: Q1_symbols
severity: blocker
location: "{plan}.md:{line of Task 4 branch}"
reality: "registered set at {plan}.md:{line of Task 2}; TEMPLATE_MISSING absent"
impact: "Task 4's failure branch cannot be implemented as written; the implementer improvises a second registration site"
fix: "add TEMPLATE_MISSING to the registration task, or reference an existing code"
```

### Example B — False premise (Q2, Plan mode)

Technical Context asserts "the legacy schema path is gone, so initialization always fails". Task 4 removes the reader for that path; AC#7 asserts a repo-wide search returns zero hits.

At the stated revision, the reader still has one live call site the Plan never names.

```yaml
check: Q2_facts
severity: blocker
location: "{plan}.md:{line of the premise}"
reality: "{file}:{line} still imports and calls the old reader; the search list omits that call site"
revision: "{commit}"
impact: "the premise is false; the repo-wide AC cannot pass — discovered at verify time, after the budget is spent"
fix: "name the remaining call site in a task's scope, or add it to the removal task"
```

### Example C — Re-invented infrastructure (Q4, Plan mode)

Task 3 creates `src/lib/retry.ts` with a backoff-retry helper. `rg 'retry|backoff' src/` shows `src/lib/http.ts:88` already ships one, used by four call sites.

```yaml
check: Q4_ladder
severity: warning
location: "{plan}.md:{line of Task 3}"
reality: "src/lib/http.ts:88 already provides backoff retry; 4 existing call sites"
impact: "two retry implementations diverge on edge cases; the shorter diff reuses the existing helper"
fix: "reuse the existing helper; delete Task 3, or reduce it to extending the existing one"
```

### Example D — Undecidable goal (D3, Document mode)

A product DESIGN's Goal reads: "improve the developer experience of the CLI".

```yaml
check: D3_goal
severity: blocker
location: "{doc}.md:{line of Goal}"
reality: "no observable outcome anywhere in the document; an observer cannot tell whether this was met"
impact: "every implementation choice can claim success; the goal cannot fail, so it governs nothing"
fix: "state the outcome the change produces, e.g. 'first-run setup completes in under one minute with zero manual edits'"
```

### Example E — Silent rewrite of a shipped decision (P3, Business Proposal mode)

A proposal sits in `proposed/architecture/` with `Status: proposed`. It changes the loader's default-merge behaviour. Reading it, you notice the linked `implemented/architecture/2026-10-02-single-loader.md` has been edited in place: its `## Decision` now describes the new merge ownership, while its `Status` still reads `implemented` and its date is unchanged.

```yaml
check: P3_supersession
severity: blocker
location: "{proposal}.md:{line of the change}"
reality: "implemented/architecture/2026-10-02-single-loader.md:{line}: the Decision text is the new behaviour, but the file is still Status: implemented and predates the proposal"
impact: "a reader of the implemented record believes the new behaviour already shipped; the historical decision is unrecoverable from the record"
fix: "revert the in-place edit; state the supersession in the new proposed/ record, and cross-link both ways when the new scope is fully delivered"
```

### Example F — Partial delivery presented as complete (P4)

The target contract requires all five consumers to read schema defaults. Delivery evidence lists only two migrated modules.

```yaml
check: P4_falsifiability
severity: blocker
location: "{proposal}.md:{line of the full-scope claim}"
reality: "{proposal}.md:{line of the target contract}; delivery evidence names two of five modules"
impact: "if moved to implemented/ on this evidence, the record claims a migration that did not happen; downstream readers trust a false premise"
fix: "keep it in proposed/ with Status: approved until every consumer is migrated, or narrow the proposal's stated scope with user confirmation"
```

### Example G — Correctly NOT reporting a finding (Plan derived from an approved Proposal)

An approved Proposal authorizes "scheduled CSV export for two reporting tables, `Delivery: plan`". The derived Plan splits the work into four Tasks, uses a different scheduler library than the Proposal sketched, and adds a lock file the Proposal never mentioned.

**Correct handling**: no finding on the library choice (internal approach) and no finding on the lock file (it protects the approved behaviour). The review checks only that every Task stays inside the two-table scope and that the scope is fully covered. Emit `PASS` with a brief statement of both checks.

### Example H — Correctly NOT reporting a finding (size and dependency admission)

Six tasks, 11 Affected Files rows, four waves; a `D-10` states "single-Plan delivery, not split by task count; tasks are mutually dependent; context budget is managed per task". The Plan also adds a new dependency, with a paragraph naming the stdlib options it considered and why each falls short.

**Correct handling**: no finding on size (size is not a defect), and no finding on the dependency (rung admission was explicitly satisfied). Report both briefly in other notes if useful.
