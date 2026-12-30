---
name: dsh-upgrade-plugin
description: Use when installed DSH plugins stopped loading after a DSH upgrade, or when asked to install, reinstall, find, fix, re-enable, upgrade, or check compatibility of profile plugins against the running DSH version.
---

# Upgrade installed plugins

Loading this skill does not authorize changes. Report unless the user asks to install, upgrade, or fix a plugin.

## 0. Identify the target installation and available tools

Confirm the single target installation (standalone official DSH vs Ellamaka embedded DSH), running version, Home, Profile, and control entrypoint before making any change. When maintaining Ellamaka embedded DSH, when both installations coexist, or when DSH cannot boot and you are operating from the Native engine, read `../dsh-doc/references/ellamaka.md` first; follow its official UI or stopped-runtime CLI fallback when online `plugin_manager` tools are unavailable. If the target is ambiguous, stay read-only and report what is missing.

## Routine installation and upgrade (default path)

When the user only asks to install, reinstall, or update a known plugin, and there is no evidence of a compatibility refusal or broken API, prepare, install, and verify directly:

- **Ellamaka**: follow the three-step installation procedure in `../dsh-doc/references/ellamaka.md`. It takes precedence over generic local-directory installation instructions.
- **Standalone official DSH**: use the official plugin management procedure in `../dsh-doc/references/host-plugin.md`, following the actual tool results.

Finish after verification and any applicable old-package backup. For Ellamaka, ask whether to delete the reported backups, but do not make installation success depend on that optional decision. Do not investigate DSH upgrade guides, host project source or internal SOPs, or repeat still-valid build and verification work. If routine installation fails, investigate the reported error only. Enter the official compatibility workflow below only for an actual compatibility refusal, evidence of a broken API after a DSH upgrade, or an explicit compatibility investigation.

## Official compatibility troubleshooting workflow

DSH refuses a plugin whose declared DSH requirements reject the running version: it skips the bundle, or disables one plugin row. The `plugin_manager` tool and the references below own their rules; this skill owns the order to apply them.

## 1. Find what is blocked

`list_bundles` and `list_plugins` report the two levels; read their results as the tool documents them. Two things they do not tell you:

- A refused row and a row the user switched off both show as inactive. The launcher distinguishes them at startup: `dsh: disabling profile plugin <row id or module>: <reason>`, and `dsh: skipping profile bundle "<name>": <reason>` for a skipped bundle. Ask the user for that output when the session lacks it.
- `enabled` records the saved selection, not the compatibility verdict: a plugin the user disabled after it broke is still refused.

Record each blocked package, its resolved version, `source`, and the newest release its requirements accept.

## 2. Classify it

Read `../dsh-doc/references/upgrading.md` and follow it for the release delta; it owns how to pick the guides and the starting release. Then decide:

- **Stale declaration**: the requirements exclude a release that runs the plugin, and no applicable guide item reaches a surface the plugin uses.
- **Changed surface**: the plugin uses something a guide item renamed, removed, or changed.

A refusal naming another version than you inspected means the profile resolves a different copy.

## 3. Apply the fix

Where the fix can land decides the action:

- **A `link:` or `file:` source**: widen a stale requirement, or apply the guide item; rebuild if the plugin ships built files. For Ellamaka local bundles, follow the version increment, build, stable archive installation, verification, and safe old-archive cleanup procedure in the verified target `$WOPAL_HOME/dsh/plugins/` in one authorized task (see `../dsh-doc/references/ellamaka.md`); never use a source checkout as the installed dependency. Read `../dsh-doc/references/dsh-version.md` before editing a requirement.
- **A registry release**: install a release whose requirements pass; the tool's compatibility check decides.
- **The DSH installation**: report it; do not edit packaged copies (for Ellamaka closure/product failures, route to Ellamaka maintenance).

Follow the `nextStep` in each change result. Never patch a registry-installed copy under the profile's `node_modules`.

## 4. Re-enable and verify

Restore what the refusal disabled, then follow `application` and `nextStep`. A still-denied row is denied again on the next composition.

Verify with fresh `list_bundles` and `list_plugins` results and one operation of each plugin. For Ellamaka local releases, complete the post-success cleanup in `../dsh-doc/references/ellamaka.md`; do not leave an unnecessary old archive after a verified upgrade. Report the version, the requirement before and after, and any remaining risk. A version exemption is a risk acceptance, never a fix.
