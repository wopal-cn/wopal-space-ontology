# Wopal Agents (`@wopal/dsh-wopal-agents`)

WopalSpace's multi-role DSH plugin targeting locked DSH `0.3.0-rc.1`:

- **Roles**: `wopal` (sole main-session role, PTC presentation), `fae` (delegated implementer, native tools), `rook` (delegated independent reviewer, native tools).
- **Delegation**: `subagent_fae`, `subagent_rook`, and official `subagent_fork`. Generic `subagent`, `subagent_codex`, and `subagent_claude_code` are not registered.
- **Scoping & Persistence**: Exact tool allowlists enforced via `FilteredToolRegistry` (`setRoot`) + `tools.guard` + `system-prompt/assemble`; isolated `.wopal/skills` discovery per role; durable `wopal_agent_grants` domain records.
- **Configuration**: Sparse single-field overrides stored under `wopal-agents` in Web Profile `cordis.patch.yml` with Home/overlay override protection and revision conflict checks.
- **Experimental Toggles**: `ralphEnabled` and `workflowEnabled` (both default `false`), mounted only into `wopal` via preset generations.
- **UI**: Replaces the official `ui-agent-preset` row so `fae`/`rook` are excluded from main-session selectors without duplicate settings nav keys; adds the `wopal-agents` settings page. Uninstalling or disabling this bundle restores the official UI.
