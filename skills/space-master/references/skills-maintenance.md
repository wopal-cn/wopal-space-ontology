# Skills Maintenance & Evaluation Guide

This guide defines the lifecycle management, INBOX security review, installation, removal, and quality evaluation protocols for Wopal skills.

---

## 1. Skill Lifecycle Management (CLI Protocol)

Skills follow a strict lifecycle: `Find` → `Download` → `Review` → `Install` → `Evaluate` → `Remove`.

```bash
# 1. Search for skills in registries
wopal skills find "<query>"

# 2. Download skill package to review INBOX
wopal skills download owner/repo@skill-name

# 3. Inspect SKILL.md and directory tree in INBOX, then review content/scripts
wopal skills inbox show <skill-name> --detail

# 4. Install skill to space runtime
wopal skills install <skill-name> --force

# 5. Remove skill from space
wopal skills remove <skill-name> --force
```

### Pre-Install Review Requirements
Never install downloaded skills without reviewing them in INBOX first. Use `wopal skills inbox show <skill-name> --detail` to inspect `SKILL.md` and the file tree, then review actual scripts and content via an external security scanner or human/Agent inspection (viewing the directory tree alone is not a completed security review). Check for:
- Malicious command execution patterns.
- Unauthorized data exfiltration or filesystem escape attempts.
- Invalid YAML frontmatter or non-compliant trigger definitions.

---

## 2. Skill Quality Evaluation & Verification Protocol

When evaluating or optimizing existing skills:

### Evaluation Criteria
1. **Trigger Accuracy**: Ensure `description` in frontmatter triggers appropriately on target user queries without over-triggering on adjacent tasks.
2. **Action-Oriented Workflow**: Instructions MUST provide clear, imperative steps rather than verbose explanations.
3. **Resource Bundling**: Deterministic helper scripts should live in `scripts/`, while deep reference documentation lives in `references/`.
4. **Target-State Writing**: Skill instructions describe the target state only — what the system is, what exists, who owns it, what responsibility it carries. Process-state descriptions are forbidden: no "deprecated", "legacy", "moved from X", "old path", "migration", or "historical" notes. When a capability is owned elsewhere, state the ownership, not the move.

### Post-Install / Edit Verification
After installing or editing a skill, Agents MUST perform verification:

```bash
# Verify SKILL.md file existence and readability
ls -la .wopal/skills/<skill-name>/SKILL.md

# Verify skill is registered in active skills list
wopal skills list
```
Never declare skill installation or modification complete without running post-install verification.
