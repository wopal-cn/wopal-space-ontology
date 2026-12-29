# {plan_name}

- **Format**: wopal-plan/v1
- **Project ID**: {project_id}
- **Source**: {source_locator}
- **Design Source**: {design_source}
- **Status**: proposed
- **Verification**: PENDING

<!-- Pre-implementation Review is optional: omit `- **Review**` unless a review runs. When reviewed, the reviewer writes `- **Review**: PASS | REVISE | BLOCK — YYYY-MM-DD` and `## Review`; approval removes `## Review` and keeps `PASS`. Never overwrite a passed `Review` on later edits. -->
<!-- Implementation Verification is required for Plan deliveries: starts as PENDING, updated by the reviewer in `## Review and Verification`, and finalized to `PASS — YYYY-MM-DD` at closeout (keep the final `## Review and Verification` in `done/`). A Plan is one delivery; partial-scope records belong to a staged Proposal, not a Plan. Remove template comments before use. -->

## Goal

<What this project should achieve in this delivery>

## Context

<Background the implementer needs. Cite the proposal or settled design without repeating it.>

## Interfaces

<Affected shared or public interfaces; use N/A if none.>

## Constraints

<Implementation constraints not already in the design; use N/A if none.>

## Verification

- <What to check across the delivery, who runs the check, how, and what counts as passing>

## Implementation

### Task T1: <task title>

**Design Source**: <proposal clause or settled DESIGN section this task implements>

**Behavior**:
- <Observable result>
- <Important failure or boundary result>

**Pre-read**: <Material to read before implementation; use N/A if none.>

**Interface**: <Changes specific to this task; omit if unnecessary.>

**Constraints**: <Constraints specific to this task; omit if unnecessary.>

**TDD**: <true or false; explain false briefly.>

**Verify**: <Command or observable pass criterion>

**Done**:
Actually touched files: <Coordinator fills this in after verifying the task.>
- [ ] Done

## Order and Parallel Write Sets

<!-- Use for multiple tasks or parallel work. List prerequisites and the files each task can change. -->

| Wave | Task | Agent | Dependencies | Write Set | Rationale |
|---|---|---|---|---|---|
| 1 | T1 | <owner> | None | <paths> | <reason for the arrangement> |
