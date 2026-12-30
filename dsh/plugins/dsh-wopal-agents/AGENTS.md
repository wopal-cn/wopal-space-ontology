---
name: dsh-wopal-agents
description: WopalSpace multi-role DSH plugin (@wopal/dsh-wopal-agents) — locked DSH 0.3.0-rc.1 compatibility, committed lib artifacts, file: snapshot install discipline, protected Web Profile config writes, and isolated verification rules
maintenance: Maintain only when a long-lived constraint appears that neither code, tests, nor DESIGN can carry. Record only rules that change future agent decisions; never one-off tasks, implementation facts, or anything derivable from the code. Every change must also update AGENTS.zh-CN.md with identical headings and the same rules.
---

# Agent Rules — dsh-wopal-agents

## Canonical References

- Parent Rules: `.wopal/AGENTS.md`
- Distribution Design: `.wopal/docs/DESIGN-distribution.md`
- Module Design: `.wopal/docs/DESIGN-dsh-wopal-agents.md`

## Build and Committed Artifacts

- `lib/` contains the runtime entrypoints shipped to `file:` installs and MUST stay committed in Git whenever `src/` changes.
- Do NOT commit `node_modules/` or `pnpm-lock.yaml`.
- Never place `@deepseek-ai/*` packages inside `dependencies`; declare them in `peerDependencies` so the host closure supplies a single runtime instance.
- Keep `engines.dsh` and `@deepseek-ai/dsh*` peers pinned to the exact target DSH version supported by Ellamaka (`0.3.0-rc.1`). Because `engines.dsh` uses prerelease-aware semver, writing `^0.3.0` rejects `0.3.0-rc.1`.

## Development Commands

| Scenario | Command |
|---|---|
| Build host and client artifacts | `npm run build` |
| Type check host and client | `npm run typecheck` |
| Run unit and integration tests | `npm test` |
| Verify committed `lib/` matches `src/` | `npm run check:lib` |

## Quality Gates

| Gate | Command | Blocks work when |
|---|---|---|
| Type check | `npm run typecheck` | any type error |
| Built artifact sync | `npm run check:lib` | `lib/` differs from a fresh build |
| Tests | `npm test` | any test fails |

Testing follows `.wopal/rules/testing.md` (**Testing Best Practices**). Always run runtime, installation, and PTC tests against an isolated `WOPAL_HOME` / `DSH_HOME` under `.wopal-space/.tmp/`; never write test state to the user's live `~/.wopal` or Web Profile.

## Role and Config Discipline

- Role `preset.patch.yml` files under `wopal/`, `fae/`, and `rook/` are read dynamically by the `wopal-agents` host plugin and registered via `ctx.agentPresets.register()`. Never list them in `package.json` `dsh.bundle.patch` (duplicate registration fails preset mounting).
- Every write or reset of `wopal-agents` user preferences MUST go through the protected `ctx.configEditor.edit(...)` callback with in-lock Home/overlay layer checks. Never hand-edit YAML or call private ConfigEditor internals.
## Release and Compatibility Discipline

- Before releasing or installing, pass the quality gates above and `npm pack --dry-run`; check artifacts, version, source commit, and target DSH version against the [distribution design](../../../docs/DESIGN-distribution.md#dsh-bundles-and-profile-boundary). Never make a development directory a runtime dependency.
- With user authorization, install explicit `file:` snapshots only through the verified target Web Profile's online official plugin manager or offline product CLI. Never write a live Profile from outside the engine, run pnpm directly, or create a `link:` / cross-directory symlink. For every local release or acceptance install, pack the verified source into a versioned `.tgz` under the target `$WOPAL_HOME/dsh/plugins/`, then install that stable `file:` source in the same authorized task. Never install directly from source checkouts or overwrite an artifact. For every changed published package, increment and commit `package.json` SemVer (Patch fix, Minor compatible feature, Major breaking contract); check already published/installed versions first. Use `<package name>/<version>/` only, with exact scope/name when scoped; keep DSH compatibility and source revision in metadata. Reuse a byte-identical release without bumping or reinstalling; reject same-version differing content.
- Before updates, confirm no active tasks and a recoverable Git source. Configuration, sessions, credentials, and grant records are user assets; compatible updates must not overwrite or delete them. Breaking changes require migration instructions and the existing DSH upgrade SOP discipline: read-only assessment, user consent, backup, stopping affected users, migration, and verification. Never advance the Home generation independently. Prefer hot reload according to the manager result and verify actual new code and configuration. Request a user restart only for `restart-required` or a diagnosed inability to hot reload; never report false success. Verify the manifest, lockfile, installed resolution and dependency repair do not require the source worktree. Installation must not require retaining the worktree or reinstalling after integration. After verified activation, functional and user-asset checks, automatically move only superseded managed archives of this package with no references in any target Home Profile manifest or lockfile and no recovery/in-flight need to `$WOPAL_HOME/backups/dsh/plugins/` according to the distribution contract, as part of the authorized install. Report backup paths and sizes, ask whether to delete them, and never delete backups without explicit user consent; retain referenced, uncertain, user-owned or unknown artifacts, and do not rename an active legacy path or force a cosmetic reinstall.
- For every Ellamaka embedded DSH upgrade, check this plugin and the public DSH maintenance skills together; rebuild and test with the actual target dependencies and verify isolated Profile installation, hot reload, and core session behavior. Never merely widen compatibility declarations or bypass checks. Do not report the coordinated upgrade complete without a compatible artifact and verification evidence.
