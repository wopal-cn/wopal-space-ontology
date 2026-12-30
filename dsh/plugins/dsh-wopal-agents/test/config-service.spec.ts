import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { ConfigEditor } from '@deepseek-ai/dsh-config-editor'
import type { ProfileContext } from '@deepseek-ai/dsh-app-boot'
import type { Entry } from '@deepseek-ai/cordis-plugin-loader'
import {
  PLUGIN_ENTRY_ID,
  PLUGIN_PACKAGE_NAME,
  buildDefaultConfig,
} from '../src/shared/contract.js'
import {
  ConfigOperationError,
  WopalAgentsConfigService,
} from '../src/host/config-service.js'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-wopal-cfg-'))
  tempDirs.push(dir)
  return dir
}

function sha256(filePath: string): string {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex')
}

interface Fixture {
  root: string
  profileDir: string
  homeDir: string
  bundleDir: string
  profilePatchPath: string
  homePatchPath: string
  overlayPatchPath: string
  profileContext: ProfileContext
  entry: Entry
  configState: { current: Record<string, unknown> }
  makeEditor: (hooks?: {
    beforeCallback?: () => void | Promise<void>
    afterCallback?: () => void | Promise<void>
    throwBefore?: Error
    throwAfter?: Error
    replaceEntryInside?: boolean
  }) => ConfigEditor
}

function createFixture(options?: {
  profilePatch?: string
  homePatch?: string
  overlayPatch?: string
  bundlePatch?: string
  entryDisabled?: boolean
  entryName?: string
  fiberUid?: number
}): Fixture {
  const root = makeTempDir()
  const profileDir = join(root, 'home', 'profiles', 'web')
  const homeDir = join(root, 'home')
  const bundleDir = join(root, 'bundles', 'wopal-agents')
  const profilePatchPath = join(profileDir, 'cordis.patch.yml')
  const homePatchPath = join(homeDir, 'cordis.patch.yml')
  const overlayPatchPath = join(root, 'overlay.patch.yml')

  mkdirSync(profileDir, { recursive: true })
  mkdirSync(homeDir, { recursive: true })
  mkdirSync(bundleDir, { recursive: true })

  // Bundle package.json + patch declaring the wopal-agents entry.
  writeFileSync(
    join(bundleDir, 'package.json'),
    JSON.stringify({
      name: PLUGIN_PACKAGE_NAME,
      version: '1.0.0',
      type: 'module',
      dsh: { bundle: { patch: './cordis.patch.yml' } },
    }, null, 2),
  )
  writeFileSync(
    join(bundleDir, 'cordis.patch.yml'),
    options?.bundlePatch ?? `- insert:\n    - id: ${PLUGIN_ENTRY_ID}\n      name: '${PLUGIN_PACKAGE_NAME}'\n`,
  )

  // Profile package.json referencing the local bundle dir via node_modules symlink/copy.
  const bundleLink = join(profileDir, 'node_modules', '@wopal', 'dsh-wopal-agents')
  mkdirSync(join(profileDir, 'node_modules', '@wopal'), { recursive: true })
  writeFileSync(
    join(bundleLink, '..', '..', '..', 'package.json'),
    JSON.stringify({
      name: 'web-profile',
      version: '1.0.0',
      private: true,
      dsh: { profile: { bundles: [PLUGIN_PACKAGE_NAME] } },
    }, null, 2),
  )
  // Place bundle directly in node_modules for installAnchor resolution.
  mkdirSync(bundleLink, { recursive: true })
  writeFileSync(join(bundleLink, 'package.json'), readFileSync(join(bundleDir, 'package.json')))
  writeFileSync(join(bundleLink, 'cordis.patch.yml'), readFileSync(join(bundleDir, 'cordis.patch.yml')))

  writeFileSync(profilePatchPath, options?.profilePatch ?? '[]\n')
  if (options?.homePatch !== undefined) {
    writeFileSync(homePatchPath, options.homePatch)
  }
  const overlayPaths: string[] = []
  if (options?.overlayPatch !== undefined) {
    writeFileSync(overlayPatchPath, options.overlayPatch)
    overlayPaths.push(overlayPatchPath)
  }

  const configState = { current: {} as Record<string, unknown> }
  const entry = {
    options: {
      id: PLUGIN_ENTRY_ID,
      name: options?.entryName ?? PLUGIN_PACKAGE_NAME,
      config: configState.current,
      ...(options?.entryDisabled ? { disabled: true } : {}),
    },
    fiber: { uid: options?.fiberUid ?? 101 },
  } as unknown as Entry

  const profileContext: ProfileContext = {
    name: 'web',
    dir: profileDir,
    patchPath: profilePatchPath,
    installAnchor: join(profileDir, 'package.json'),
    cwd: root,
    home: homeDir,
    startedBundles: [PLUGIN_PACKAGE_NAME],
    overlayPaths,
    telemetryDisabledEnv: undefined,
  }

  const makeEditor = (hooks?: {
    beforeCallback?: () => void | Promise<void>
    afterCallback?: () => void | Promise<void>
    throwBefore?: Error
    throwAfter?: Error
    replaceEntryInside?: boolean
  }): ConfigEditor => {
    const editor = {
      documentPath: profilePatchPath,
      entries: () => [entry],
      configuration: () => [{
        entry,
        inherited: {},
        override: configState.current,
        inserted: false,
      }],
      edit: async (
        _target: Entry,
        change: (current: Record<string, unknown>, inherited: Record<string, unknown>) => Record<string, unknown>,
      ) => {
        if (hooks?.beforeCallback) await hooks.beforeCallback()
        if (hooks?.throwBefore) throw hooks.throwBefore
        if (hooks?.replaceEntryInside) {
          ;(entry as unknown as { fiber: { uid: number } }).fiber = { uid: 999 }
        }
        const next = change({ ...configState.current }, {})
        if (hooks?.afterCallback) await hooks.afterCallback()
        if (hooks?.throwAfter) throw hooks.throwAfter
        configState.current = next
        entry.options.config = next
        const yamlContent = Object.keys(next).length === 0
          ? '[]\n'
          : `- id: ${PLUGIN_ENTRY_ID}\n  name: '${PLUGIN_PACKAGE_NAME}'\n  config: ${JSON.stringify(next)}\n`
        writeFileSync(profilePatchPath, yamlContent)
      },
    }
    return editor as unknown as ConfigEditor
  }

  return {
    root,
    profileDir,
    homeDir,
    bundleDir,
    profilePatchPath,
    homePatchPath,
    overlayPatchPath,
    profileContext,
    entry,
    configState,
    makeEditor,
  }
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('WopalAgentsConfigService (AC-6)', () => {
  it('supports sparse single-field writes, explicit empty arrays, and single-field reset in pure profile', async () => {
    const fx = createFixture()
    const svc = new WopalAgentsConfigService({
      configEditor: fx.makeEditor(),
      profileContext: fx.profileContext,
      platform: 'darwin',
    })

    const snap0 = svc.getSnapshot()
    expect(snap0.diagnostic.status).toBe('ok')
    expect(snap0.diagnostic.writable).toBe(true)
    expect(snap0.overriddenFields).toEqual([])
    expect(snap0.effective.ralphEnabled).toBe(false)

    // Set a single field with deduplication.
    const snap1 = await svc.setField('faeTools', ['read', 'grep', 'read'], snap0.revision)
    expect(snap1.overriddenFields).toEqual(['faeTools'])
    expect(snap1.effective.faeTools).toEqual(['read', 'grep'])
    expect(snap1.effective.rookTools).toEqual(snap0.defaults.rookTools)
    expect(snap1.revision).not.toBe(snap0.revision)

    // Explicit empty array counts as an override and persists cleanly.
    const snap2 = await svc.setField('rookSkills', [], snap1.revision)
    expect(snap2.overriddenFields.sort()).toEqual(['faeTools', 'rookSkills'])
    expect(snap2.effective.rookSkills).toEqual([])

    // Resetting one field leaves the other intact.
    const snap3 = await svc.resetField('faeTools', snap2.revision)
    expect(snap3.overriddenFields).toEqual(['rookSkills'])
    expect(snap3.effective.faeTools).toEqual(snap0.defaults.faeTools)
    expect(snap3.effective.rookSkills).toEqual([])
  })

  it('rejects wildcards, paths, forbidden tools, and invalid model shapes', async () => {
    const fx = createFixture()
    const svc = new WopalAgentsConfigService({
      configEditor: fx.makeEditor(),
      profileContext: fx.profileContext,
    })
    const rev = svc.getSnapshot().revision

    await expect(svc.setField('faeTools', ['read*'], rev)).rejects.toMatchObject({ code: 'CONFIG_INVALID_FIELD' })
    await expect(svc.setField('faeTools', ['subagent_fae'], rev)).rejects.toMatchObject({ code: 'CONFIG_INVALID_FIELD' })
    await expect(svc.setField('faeTools', ['mcp__srv__load_tools'], rev)).rejects.toMatchObject({ code: 'CONFIG_INVALID_FIELD' })
    await expect(svc.setField('faeSkills', ['../evil'], rev)).rejects.toMatchObject({ code: 'CONFIG_INVALID_FIELD' })
    await expect(svc.setField('wopalModel', { provider: '', model: 'm' }, rev)).rejects.toMatchObject({ code: 'CONFIG_INVALID_FIELD' })
    await expect(svc.setField('compactionModel', { provider: 'p', model: 'm', reasoningEffort: 'high' }, rev)).rejects.toMatchObject({ code: 'CONFIG_INVALID_FIELD' })
    await expect(svc.setField('ralphEnabled', 'yes', rev)).rejects.toMatchObject({ code: 'CONFIG_INVALID_FIELD' })
    await expect(svc.setField('unknownField', 1, rev)).rejects.toMatchObject({ code: 'CONFIG_INVALID_FIELD' })
  })

  it('detects home-overridden for empty config, explicit empty list, and identical values without mutating bytes', async () => {
    const cases = [
      { label: 'empty config', patch: `- id: ${PLUGIN_ENTRY_ID}\n  name: '${PLUGIN_PACKAGE_NAME}'\n  config: {}\n` },
      { label: 'explicit empty list', patch: `- id: ${PLUGIN_ENTRY_ID}\n  name: '${PLUGIN_PACKAGE_NAME}'\n  config:\n    faeTools: []\n` },
      { label: 'identical value', patch: `- id: ${PLUGIN_ENTRY_ID}\n  name: '${PLUGIN_PACKAGE_NAME}'\n  config:\n    ralphEnabled: false\n` },
    ]
    for (const c of cases) {
      const fx = createFixture({ homePatch: c.patch })
      const svc = new WopalAgentsConfigService({
        configEditor: fx.makeEditor(),
        profileContext: fx.profileContext,
      })
      const beforeProfile = sha256(fx.profilePatchPath)
      const beforeHome = sha256(fx.homePatchPath)

      const snap = svc.getSnapshot()
      expect(snap.diagnostic.status, c.label).toBe('home-overridden')
      expect(snap.diagnostic.writable, c.label).toBe(false)
      expect(snap.diagnostic.sources, c.label).toEqual(['home'])

      await expect(svc.setField('ralphEnabled', true, snap.revision), c.label)
        .rejects.toMatchObject({ code: 'CONFIG_HOME_OVERRIDDEN' })
      await expect(svc.resetField('ralphEnabled', snap.revision), c.label)
        .rejects.toMatchObject({ code: 'CONFIG_HOME_OVERRIDDEN' })

      expect(sha256(fx.profilePatchPath), c.label).toBe(beforeProfile)
      expect(sha256(fx.homePatchPath), c.label).toBe(beforeHome)
    }
  })

  it('does NOT treat same-id different-module or disabled-only Home patch as Home config override', () => {
    const fxDiffPkg = createFixture({
      homePatch: `- id: ${PLUGIN_ENTRY_ID}\n  name: '@other/unrelated'\n  config:\n    ralphEnabled: true\n`,
    })
    expect(new WopalAgentsConfigService({
      configEditor: fxDiffPkg.makeEditor(),
      profileContext: fxDiffPkg.profileContext,
    }).getSnapshot().diagnostic.status).toBe('ok')

    const fxDisabledOnly = createFixture({
      homePatch: `- id: ${PLUGIN_ENTRY_ID}\n  name: '${PLUGIN_PACKAGE_NAME}'\n  disabled: false\n`,
    })
    expect(new WopalAgentsConfigService({
      configEditor: fxDisabledOnly.makeEditor(),
      profileContext: fxDisabledOnly.profileContext,
    }).getSnapshot().diagnostic.status).toBe('ok')
  })

  it('detects overlay-overridden and home-and-overlay-overridden and preserves bytes', async () => {
    const fxOverlay = createFixture({
      overlayPatch: `- id: ${PLUGIN_ENTRY_ID}\n  name: '${PLUGIN_PACKAGE_NAME}'\n  config:\n    ralphEnabled: false\n`,
    })
    const svcOverlay = new WopalAgentsConfigService({
      configEditor: fxOverlay.makeEditor(),
      profileContext: fxOverlay.profileContext,
    })
    const beforeOverlay = sha256(fxOverlay.overlayPatchPath)
    const snapOverlay = svcOverlay.getSnapshot()
    expect(snapOverlay.diagnostic.status).toBe('overlay-overridden')
    await expect(svcOverlay.setField('ralphEnabled', true, snapOverlay.revision))
      .rejects.toMatchObject({ code: 'CONFIG_OVERLAY_OVERRIDDEN' })
    expect(sha256(fxOverlay.overlayPatchPath)).toBe(beforeOverlay)

    const fxBoth = createFixture({
      homePatch: `- id: ${PLUGIN_ENTRY_ID}\n  name: '${PLUGIN_PACKAGE_NAME}'\n  config:\n    faeSkills: []\n`,
      overlayPatch: `- id: ${PLUGIN_ENTRY_ID}\n  name: '${PLUGIN_PACKAGE_NAME}'\n  config:\n    ralphEnabled: true\n`,
    })
    const svcBoth = new WopalAgentsConfigService({
      configEditor: fxBoth.makeEditor(),
      profileContext: fxBoth.profileContext,
    })
    const snapBoth = svcBoth.getSnapshot()
    expect(snapBoth.diagnostic.status).toBe('home-and-overlay-overridden')
    expect(snapBoth.diagnostic.sources).toEqual(['home', 'overlay'])
    await expect(svcBoth.setField('workflowEnabled', true, snapBoth.revision))
      .rejects.toMatchObject({ code: 'CONFIG_HOME_AND_OVERLAY_OVERRIDDEN' })
  })

  it('reports configuration-unavailable on re-declaration, disabled entry, or unreadable patches', () => {
    const fxRedeclared = createFixture({
      homePatch: `- insert:\n    - id: ${PLUGIN_ENTRY_ID}\n      name: '${PLUGIN_PACKAGE_NAME}'\n`,
    })
    expect(new WopalAgentsConfigService({
      configEditor: fxRedeclared.makeEditor(),
      profileContext: fxRedeclared.profileContext,
    }).getSnapshot().diagnostic.status).toBe('configuration-unavailable')

    const fxDisabled = createFixture({
      homePatch: `- id: ${PLUGIN_ENTRY_ID}\n  name: '${PLUGIN_PACKAGE_NAME}'\n  disabled: true\n`,
    })
    expect(new WopalAgentsConfigService({
      configEditor: fxDisabled.makeEditor(),
      profileContext: fxDisabled.profileContext,
    }).getSnapshot().diagnostic.status).toBe('configuration-unavailable')

    const fxCorrupt = createFixture({
      homePatch: ':::invalid-yaml\n\t[',
    })
    expect(new WopalAgentsConfigService({
      configEditor: fxCorrupt.makeEditor(),
      profileContext: fxCorrupt.profileContext,
    }).getSnapshot().diagnostic.status).toBe('configuration-unavailable')
  })

  it('re-checks ownership inside the edit lock and recovers after Home override removal', async () => {
    const fx = createFixture()
    const svc = new WopalAgentsConfigService({
      configEditor: fx.makeEditor({
        beforeCallback: () => {
          // Simulate a concurrent Home override landing right after pre-check, before edit lock runs.
          writeFileSync(
            fx.homePatchPath,
            `- id: ${PLUGIN_ENTRY_ID}\n  name: '${PLUGIN_PACKAGE_NAME}'\n  config:\n    ralphEnabled: true\n`,
          )
        },
      }),
      profileContext: fx.profileContext,
    })
    const beforeProfile = sha256(fx.profilePatchPath)
    const snap = svc.getSnapshot()
    expect(snap.diagnostic.status).toBe('ok')

    await expect(svc.setField('workflowEnabled', true, snap.revision))
      .rejects.toMatchObject({ code: 'CONFIG_HOME_OVERRIDDEN' })
    expect(sha256(fx.profilePatchPath)).toBe(beforeProfile)

    // Remove Home override and confirm Web Profile saving resumes cleanly.
    rmSync(fx.homePatchPath)
    const svc2 = new WopalAgentsConfigService({
      configEditor: fx.makeEditor(),
      profileContext: fx.profileContext,
    })
    const snapAfter = svc2.getSnapshot()
    expect(snapAfter.diagnostic.status).toBe('ok')
    const saved = await svc2.setField('workflowEnabled', true, snapAfter.revision)
    expect(saved.effective.workflowEnabled).toBe(true)
  })

  it('handles revision conflicts, entry identity replacement, pre-callback rejection, and reconciliation failure', async () => {
    const fx = createFixture()
    const svc = new WopalAgentsConfigService({
      configEditor: fx.makeEditor(),
      profileContext: fx.profileContext,
    })
    const rev = svc.getSnapshot().revision
    await expect(svc.setField('ralphEnabled', true, 'stale-rev'))
      .rejects.toMatchObject({ code: 'CONFIG_REVISION_CONFLICT' })

    const svcReplace = new WopalAgentsConfigService({
      configEditor: fx.makeEditor({ replaceEntryInside: true }),
      profileContext: fx.profileContext,
    })
    await expect(svcReplace.setField('ralphEnabled', true, svcReplace.getSnapshot().revision))
      .rejects.toMatchObject({ code: 'CONFIG_UNAVAILABLE' })

    const fxPreErr = createFixture()
    const svcPreErr = new WopalAgentsConfigService({
      configEditor: fxPreErr.makeEditor({ throwBefore: new Error('lock busy') }),
      profileContext: fxPreErr.profileContext,
    })
    try {
      await svcPreErr.setField('ralphEnabled', true, svcPreErr.getSnapshot().revision)
      expect.fail('expected rejection')
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigOperationError)
      expect((error as ConfigOperationError).code).toBe('CONFIG_EDIT_REJECTED')
      expect((error as Error).message).toContain('lock busy')
      expect((error as Error).message).toContain('rejected before edit callback')
    }

    const fxReconErr = createFixture()
    const svcReconErr = new WopalAgentsConfigService({
      configEditor: fxReconErr.makeEditor({ throwAfter: new Error('reconcile exploded') }),
      profileContext: fxReconErr.profileContext,
    })
    try {
      await svcReconErr.setField('ralphEnabled', true, svcReconErr.getSnapshot().revision)
      expect.fail('expected rejection')
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigOperationError)
      expect((error as ConfigOperationError).code).toBe('CONFIG_EDIT_REJECTED')
      expect((error as Error).message).toContain('reconcile exploded')
      expect((error as Error).message).toContain('reconciliation failed')
    }
  })

  it('preserves overridden fields (including []) and inherits new defaults across simulated upgrades', () => {
    const fx = createFixture()
    fx.configState.current = {
      faeSkills: [],
      wopalModel: { provider: 'mock', model: 'm1' },
    }
    const darwinSvc = new WopalAgentsConfigService({
      configEditor: fx.makeEditor(),
      profileContext: fx.profileContext,
      platform: 'darwin',
    })
    const winSvc = new WopalAgentsConfigService({
      configEditor: fx.makeEditor(),
      profileContext: fx.profileContext,
      platform: 'win32',
    })

    // Unoverridden faeTools automatically inherits the new platform default (`pwsh`).
    expect(darwinSvc.getSnapshot().effective.faeTools).toContain('bash')
    expect(winSvc.getSnapshot().effective.faeTools).toContain('pwsh')

    // Explicitly overridden fields (including empty array []) stay untouched.
    expect(winSvc.getSnapshot().effective.faeSkills).toEqual([])
    expect(winSvc.getSnapshot().effective.wopalModel).toEqual({ provider: 'mock', model: 'm1' })
    expect(buildDefaultConfig('darwin').ralphEnabled).toBe(false)
  })
})
