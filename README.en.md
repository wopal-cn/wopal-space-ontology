# WopalSpace Ontology

WopalSpace Soul, Specification, and Capability Toolkit — Agent Development Standards, Rule Systems, Skills, and Workflows.

## Project Overview

WopalSpace Ontology is a workspace framework designed for AI Agent software development, providing:

- **Agent System**: Core role Agents (wopal controller, fae executor, rook reviewer, maka observer/proposer)
- **Skill System**: Skills for development flow, proposals, implementation, review, documentation, and space governance
- **Command System**: Slash commands for space maintenance, documentation, evolution, and context management
- **Rule System**: Development routing, coding standards, memory management, and business rules
- **Plugin System**: Core plugins (wopal-plugin) for memory, tasks, and notifications
- **Template & Assembly System**: Type archetypes, space skeletons, and document templates

## Core Workflow

### Unified Development Flow (`dev-flow`)

`dev-flow` is the main Agent's only unified development entry. It routes by authorization source:

```
Proposal (df-proposal, user-confirmed review + user approval)
    └─ Delivery: direct ──▶ Direct implementation (no Plan/Task)
    └─ Delivery: plan   ──▶ Plan (Tasks and Done checkboxes live in the Plan document)

Issue (the target project's own GitHub repository, inside settled design)
    └─ explicit user authorization ──▶ Direct implementation, or Plan when explicitly chosen
```

Delivery nodes are recorded in the Flow Graph (`.wopal-space/flow-graph.json`, delivery record tracked in the Space root repository):

```
pending → implementing → validating → done
```

- Confirm authorization, then register the node and workspace before implementing; when there are delivery changes, commit and record `reviewCommit`
- Commit Proposal, Plan and Graph records at delivery milestones; after user-confirmed review, acceptance and landed verification, commit the complete delivery record before removing the node and commit the updated Graph
- Never push by default, never stash/reset or overwrite a dirty worktree automatically; default accept-then-merge, squash

Key commands (the CLI only queries and records Flow Graph data; the Agent edits Plans/Proposals directly):

- `wopal space df status|create|update|remove` - Flow Graph delivery node records
- `wopal space plan list|view` - Query Plan documents
- `wopal space proposal list|view` - Query Proposals
- `wopal space issue list|view` - Query project Issues (writes call native `gh` per the Issue guide)
- `python3 .wopal/skills/dev-flow/scripts/verify-plan.py <Plan path>` - Mechanical Plan validation

### Sub-Agent Collaboration

Initiate sub-tasks via the `wopal_task` tool:
- `wopal_task` - Start a task
- `wopal_task_output` - View status
- `wopal_task_reply` - Communicate
- `wopal_task_abort` - Abort
- `wopal_task_finish` - Finalize

## Directory Structure

```
├── agents/              # Agent soul definitions
├── commands/            # Command specifications
├── rules/               # Rule definitions
├── skills/              # Skill definitions
│   ├── agents-collab/   # Agent collaboration
│   ├── dev-flow/        # Unified development flow entry
│   ├── ontology-evolution/  # Ontology maintenance and capability evolution
│   ├── space-master/    # Space governance, AGENTS.md / README maintenance
│   ├── df-proposal/     # Proposals and lifecycle
│   ├── df-proposal-review/
│   ├── df-implement/
│   ├── df-implement-review/
│   ├── dev-doc-master/
│   ├── git-worktrees/
│   ├── dsh-doc/         # Cross-engine DSH docs, config & plugin dev
│   ├── dsh-upgrade-plugin/ # Cross-engine DSH plugin upgrade & troubleshooting
│   └── ...
├── assembly/            # Type archetypes, space skeletons, and templates
├── config/              # Space-level ellamaka configuration
├── plugins/             # Plugins (wopal-plugin and others)
├── dsh/                 # DSH plugins (dsh/plugins/<dsh-xxx>/)
└── docs/                # Design documents, proposals, and language versions
```

## Quick Start

### Initialize Workspace

```bash
/init
```

### Inspect Delivery Nodes

```bash
wopal space df status --json
```

### Validate a Plan Document

```bash
python3 .wopal/skills/dev-flow/scripts/verify-plan.py <Plan path>
```

## Core Capabilities

### Memory System

- Automatic session memory distillation
- Vector retrieval
- Memory categorization (Profile/Preference/Knowledge/Fact/Gotcha/Experience/Requirement)

### Task Management

- Sub-session lifecycle management
- Status notifications
- Context compression
- Concurrency control

### Rule Injection

- Keyword matching
- Agent scope definition
- Automatic loading

## Development Standards

See [AGENTS.md](./AGENTS.md) for details.

## Related Documentation

- [SKILL.md](./skills/dev-flow/SKILL.md) - Unified Development Flow Entry
- [agents/wopal.md](./agents/wopal.md) - Controller Agent Definition
- [plugins/wopal-plugin/AGENTS.md](./plugins/wopal-plugin/AGENTS.md) - Plugin Development Guidelines

## License

MIT
