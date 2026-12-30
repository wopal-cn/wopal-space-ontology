# Ellamaka Embedded DSH Adaptation

This reference concentrates all Ellamaka-specific differences so `dsh-doc` and `dsh-upgrade-plugin` stay aligned with upstream DeepSeek Harness while covering both standalone official DSH and Ellamaka's embedded DSH.

## Upstream Baseline and Diff Record

- **Baseline tag**: `dsh-v0.3.0-rc.1`
- **Baseline commit**: `bb6cdc38265d7e445b9ae6e18ff025cc918a9b87`
- **Source paths**:
  - `packages/preset/agent-preset/skills/dsh-doc`
  - `packages/preset/agent-preset/skills/dsh-upgrade-plugin`
- **License**: MIT (inherited from DeepSeek Harness upstream)
- **Ontology adaptations**:
  1. Target-installation identification before any mutating operation (`standalone official` vs `Ellamaka embedded`).
  2. Cross-engine tool availability branches (DSH online tools vs Native engine + product CLI).
  3. This concentrated Ellamaka contract file (`references/ellamaka.md`), referenced by both skills.
  4. A routine plugin installation branch before the unchanged official compatibility troubleshooting steps.
- **Maintenance rule (for maintainers, not an installation step)**: On every Ellamaka embedded DSH version upgrade, compare the old and new exact upstream tags for both skills, references, and templates; sync upstream content first, re-verify the small Ellamaka adaptation, and record the new baseline tag/commit and delta (even when upstream has no changes). Preserve official guidance and resources; do not fork the workflow or make users consult development repositories.

All user operations below rely only on these installed skills, the verified running installation and its shipped documentation, and the requested plugin source or release. No Ellamaka project checkout, internal SOP, or development workspace is required. Do not search for them.

## Identify the Target Installation

The engine executing the agent and the DSH installation being maintained are independent dimensions. Both a DSH agent and a Native agent can maintain either a standalone official DSH install or Ellamaka's embedded DSH.

Before any write operation, confirm the single target installation: runtime version, install anchor, Home directory, Profile, installed package identity, and available control entrypoint. When both installations coexist, never guess the target from `PATH`, `cwd`, missing env vars, or which engine you are running inside. If the target cannot be confirmed uniquely, stay in read-only diagnostics and ask the user.

| Item | Standalone Official DSH | Ellamaka Embedded DSH |
| --- | --- | --- |
| Install & docs | Locate by official source/npm/Desktop distribution and that version's docs | Use the product's actual running version, install anchor, versioned closure, and managed runtime |
| Home & Profile | Actual `DSH_HOME` and target profile | Actual `$WOPAL_HOME/dsh/home` (default `WOPAL_HOME` is `~/.wopal`, not hardcoded); role plugins explicitly use `web` profile |
| Plugin management | Official `plugin_manager`, official CLI, or Web UI | Verified online official tools pointing at the target, or `ellamaka dsh plugin --profile web` |
| Config & upgrades | Official config, credentials, compatibility, and upgrade contracts | Official mechanisms plus product Home/closure protection, shared Web Profile, and ontology role config contract |
| Offline recovery | Official offline entrypoints appropriate for that install type | Native agent using `ellamaka dsh` CLI and authorized diagnostic tools (never dependent on a broken DSH plugin) |

Do not impose Ellamaka's Web Profile, managed pnpm, Home generation, or ontology `file:` snapshot rules onto a standalone official DSH installation.

## Paths and Runtime Ownership (Ellamaka)

- `WOPAL_HOME` defaults to `~/.wopal`, but always resolve the actual environment value first.
- `$WOPAL_HOME/dsh/home/` — DSH Home (official layout).
- `$WOPAL_HOME/dsh/plugins/<package name>/<version>/` — stable local install packages (`.tgz`) by exact manifest name (scope/name for scoped packages) and SemVer, not installed runtime code, user configuration, session or grant data.
- `$WOPAL_HOME/backups/dsh/plugins/<timestamp>/<original-relative-directory>/` — retired local install package backups, separate from runtime migration backups; preserve the original directory relative to `$WOPAL_HOME/dsh/plugins/`, including legacy paths.
- `$WOPAL_HOME/dsh/home/profiles/web/` — shared Web Profile serving all spaces (contains `package.json`, `cordis.patch.yml`, `cordis.yml`).
- `$WOPAL_HOME/dsh/closures/<dshVersion>/` — product-managed DSH dependency closure and runtime anchor.
- `$WOPAL_HOME/dsh/runtime/node/` — product-managed Node runtime.
- Space ontology plugin sources live in `<space>/.wopal/dsh/plugins/<dsh-xxx>/` (e.g. `@wopal/dsh-wopal-agents`, `@wopal/dsh-web-fetch-http-fakeip`). A space branch is a source checkout, never a live symlink target.
- Inspect the running version, schema, and exports via live Runtime inspection (`Runtime.getVersion`, `Config.listConfigs`) or the verified product closure/install anchor. Never substitute a reference-repo HEAD, a separate system DSH, a stray package inside a profile's `node_modules`, or an arbitrary `PATH` Node/pnpm.

## Routine Plugin Installation and Upgrade

Complete these three steps in one authorized task, then stop. Changing the ontology source alone does not update the installed Profile. Registry releases use the official manager's normal registry procedure; the stable archive rules apply to local ontology releases only. Do not analyze DSH upgrades, rebuild verified artifacts unnecessarily, or change source code or runtime configuration merely to install a plugin.

1. **Prepare**: confirm the target instance, version, Home, Profile and package. Use `list_bundles` or the equivalent UI/CLI listing to identify the installed bundle and version. Check the new manifest's DSH requirement against the running version and that no other affected task or plugin maintenance is in progress. Reuse an existing verified archive for the requested local release; otherwise use the build and archive rules below. Keep the previous compatible archive and user overrides for recovery.
2. **Install**: use the target's official online `plugin_manager`. For local releases, call `remove_bundle` with the installed bundle's exact package name, then `install_bundle` with `target: file:<absolute-stable-archive-path>`. Skip removal on first install. For registry releases, use the official registry install spec and supported update procedure. If the requested release is already installed and active, an ordinary update is complete; an explicit reinstall still replaces it. Preserve configuration, sessions, credentials and grants. If online tools are unavailable, use the official UI or the stopped-runtime CLI below. Prefer hot reload; honor approvals, actual results and `nextStep`; request restart only when required.
3. **Verify and clean up**: confirm installed version, archive identity and dependency/lockfile resolution, actual activation and one relevant operation, and preservation of user assets. A declared dependency is not proof of activation. Check new-session behavior for role plugins. After success, automatically move eligible old package directories to the backup location below. Report active version, source, backup paths and size; ask once whether the user wants to delete those backups. Keep them unless the user explicitly agrees. The optional deletion decision does not block successful upgrade completion. If removal or installation fails, activation is uncertain, or restart is pending, stop, keep recovery archives and report the actual state. Do not reinstall merely because the source branch was integrated.

### Archive Rules (only when preparing or cleaning up local releases)

- Check existing releases, including legacy paths, retired package backups and installed/declared versions in the target Home. The maintainer increments and commits SemVer for changed published content (Patch for compatible fixes, Minor for compatible features, Major for breaking contracts) before packing. A prepared, unpublished version already incremented by the maintainer needs no further bump. Installation alone is not a source-editing task; do not bump a third-party package or overwrite a published version. If the release collides with different content, stop and resolve the version.
- Reuse still-valid build/test evidence and artifacts when package inputs and relevant environment are unchanged (including after unrelated commits); run only missing or invalidated package quality gates, build and `npm pack --dry-run` checks. If no verified archive exists, `npm pack` into `$WOPAL_HOME/dsh/plugins/<manifest name>/<version>/` (including the scope in the package name). Preserve npm's filename. Verify archive manifest, published files, compatibility and SHA256, recording package identity, version, source commit, target DSH compatibility, filename and digest in release metadata. Do not append DSH version or Git hash to the directory, overwrite an existing release, rename a referenced legacy path, or install from the source checkout. Reuse a colliding archive only after confirming identical content.
- After success, check every target Home Profile manifest and lockfile for absolute and relative references to superseded archives, plus in-flight use and recovery needs. In the same task, move each verified, unreferenced, superseded managed version directory of the same package (including legacy directories, its archive and release/checksum metadata) to `$WOPAL_HOME/backups/dsh/plugins/<timestamp>/<original-relative-directory>/`. Use a fresh timestamp directory; never overwrite a backup. Verify identity and checksum after moving and confirm the source is gone; if the move or verification fails, retain recoverable copies and report the actual state. Keep referenced, unknown, user-managed or ambiguous files in place and report why. Only move verified package contents; do not move a mixed or uncertain directory. Normal single-version use leaves one active archive in `dsh/plugins/`; separate Profile versions remain there. Do not touch other packages, migration backups, caches, Profile or user storage. For recovery, verify and restore the archived package to its original stable path before official installation, without overwriting a different release. Report the exact retired package backup paths and sizes and ask for explicit permission before deleting them; recheck references and recovery needs before any deletion. Do not automatically expire or delete plugin backups.

### CLI Fallback (only when online management is unavailable)

Use the verified product CLI belonging to the target installation, not an older or unrelated executable from PATH. If the CLI version or installation anchor does not match the target, report the mismatch rather than working around it. While DSH is running, prefer the official UI with the exact stable `file:` spec; before offline writes, stop affected DSH users with authorization. Always specify `web` for role and Web UI plugins, never `ellamaka-tools`.

- List: `ellamaka dsh plugin --profile web list --json`
- Remove: `ellamaka dsh plugin --profile web remove <package>`
- Add local bundle: `ellamaka dsh plugin --profile web add file:/abs/path/to/stable-plugin.tgz`

Never modify a live Profile externally, run pnpm inside a user Profile, or bypass Home guards, build-script approvals or compatibility checks. If the CLI reports a managed store or closure error, report that specific product failure; do not change the store or user dependencies to force installation.

## Configuration and Role Plugin Contract (`@wopal/dsh-wopal-agents`)

- Normal configuration writes target only the Web Profile's `$WOPAL_HOME/dsh/home/profiles/web/cordis.patch.yml`, under the stable entry id `wopal-agents`, as sparse single-field overrides.
- Secrets belong in official credentials storage, never in `cordis.patch.yml` or ontology commits.
- When a Home patch or launch overlay overrides `wopal-agents`, protected writes refuse and report `home-overridden`, `overlay-overridden`, `home-and-overlay-overridden`, or `configuration-unavailable`. Do not silently write Home or fake success.
- Know the three scopes before making changes:
  1. **Ontology source** (`.wopal/dsh/plugins/dsh-wopal-agents/`): versioned role definitions, defaults, persona, code; takes effect after explicit `file:` reinstall.
  2. **Web Profile** (`cordis.patch.yml` entry `wopal-agents`): shared user overrides across all spaces (tool/skill baselines, role/compaction models, experimental toggles).
  3. **Current child session** (`wopal_agents` `append_skills`): append-only skill grant for one active Fae/Rook descendant; does not change user defaults or sibling sessions.

## Upgrade Troubleshooting and Offline Recovery

Use this section only for a matching failure or an explicit diagnostic request. Follow the official compatibility workflow in `dsh-upgrade-plugin` for compatibility refusals.

1. Identify the refusal layer, exact package/entry id, source (`file:` / `link:` / registry), installed version, and error message. When needed, use `ellamaka dsh --dump-config --profile web` or `ellamaka dsh --dump-default-config --profile web`; read only relevant fields and redact credentials.
2. Distinguish **stale compatibility declaration** from **actual surface breakage** using the target release's upgrade guide and live exports. Remember: `engines.dsh` overrides `peerDependencies` and uses prerelease-aware semver (`^0.3.0` rejects `0.3.0-rc.1`).
3. Fix maintainable source, rebuild committed artifacts (`lib/`), and reinstall as a `file:` snapshot; for registry packages install a compatible release; escalate closure or product issues to Ellamaka maintenance. Never edit installed copies inside `node_modules` or treat a version exemption as a fix.
4. **When DSH cannot boot**: load these skills from the Native engine, inspect the confirmed target via `ellamaka dsh plugin --profile web list --json` and `ellamaka dsh --dump-config --profile web`, and disable/remove/reinstall the broken bundle through the product CLI.
5. **When config is corrupted or no supported offline field-write entrypoint exists**: use recovery instructions shipped with the verified product version, if available. Report limitations rather than inventing offline RPCs or bypassing Home protection. Any manual targeted offline edit requires explicit user authorization, stopped users/processes, verified preconditions, backup, and post-recovery verification.
6. **Only for breaking changes**: require version-specific migration instructions shipped with the affected plugin or installed product, perform a read-only assessment, obtain separate user consent, stop affected users, back up only affected data, migrate and verify, or recover. If instructions are missing, stop and report; never look for an internal development SOP. Product Home generation migration (`ellamaka dsh migration ...`) is separate from ordinary ontology plugin replacement; do not advance the Home generation solely for a plugin change. Compatible updates preserve configuration, sessions, credentials and grants. Never discard or recreate user data to hide incompatibility.
