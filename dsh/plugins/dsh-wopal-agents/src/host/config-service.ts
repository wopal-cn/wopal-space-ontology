/**
 * Protected user configuration service for the `wopal-agents` Web Profile entry.
 *
 * Strictly implements the ownership & lock contract using public exports from:
 * - @deepseek-ai/dsh-app-boot (`loadProfileDirectory`, `loadOptionalPatches`, `readProfilePatches`, `PROFILE_PATCH_FILENAME`)
 * - @deepseek-ai/cordis-plugin-include (`applyEntryPatches`)
 * - @deepseek-ai/dsh-config-editor (`entries`, `configuration`, `edit`)
 *
 * Never calls private ConfigEditor internals, never hand-writes YAML, and never
 * guesses layer ownership by text search or value equality.
 */
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { applyEntryPatches, type PatchOptions, type PatchResult } from '@deepseek-ai/cordis-plugin-include'
import {
  PROFILE_PATCH_FILENAME,
  loadOptionalPatches,
  loadProfileDirectory,
  readProfilePatches,
  type Profile,
  type ProfileContext,
} from '@deepseek-ai/dsh-app-boot'
import type { Entry } from '@deepseek-ai/cordis-plugin-loader'
import type { ConfigEditor } from '@deepseek-ai/dsh-config-editor'
import {
  CONFIG_FIELDS,
  PLUGIN_ENTRY_ID,
  PLUGIN_PACKAGE_NAME,
  buildDefaultConfig,
  isConfigFieldName,
  validateConfigField,
  type ConfigDiagnostic,
  type ConfigDiagnosticStatus,
  type ConfigFieldName,
  type ConfigSnapshot,
  type PluginRole,
  type ResolvedWopalAgentsConfig,
} from '../shared/contract.js'

export class ConfigOperationError extends Error {
  constructor(
    readonly code:
      | 'CONFIG_REVISION_CONFLICT'
      | 'CONFIG_INVALID_FIELD'
      | 'CONFIG_HOME_OVERRIDDEN'
      | 'CONFIG_OVERLAY_OVERRIDDEN'
      | 'CONFIG_HOME_AND_OVERLAY_OVERRIDDEN'
      | 'CONFIG_UNAVAILABLE'
      | 'CONFIG_EDIT_REJECTED',
    message: string,
    readonly diagnostic?: ConfigDiagnostic,
    options?: { cause?: unknown },
  ) {
    super(message, options)
    this.name = 'ConfigOperationError'
  }
}

export interface PresetRuntimeStatus {
  readonly registered: boolean
  readonly broken?: string
  readonly experimental?: {
    readonly ralphActive: boolean
    readonly workflowActive: boolean
  }
}

export interface ConfigServiceDeps {
  readonly configEditor?: ConfigEditor
  readonly profileContext?: ProfileContext
  readonly getConfigEditor?: () => ConfigEditor | undefined
  readonly getProfileContext?: () => ProfileContext | undefined
  readonly binName?: string
  readonly platform?: NodeJS.Platform
  readonly entryId?: string
  readonly packageName?: string
  /** Optional hook to read current effective config when ConfigEditor is absent. */
  readonly getLiveConfig?: () => Record<string, unknown>
  /** Optional hook to report per-role preset registration status. */
  readonly getPresetStatus?: () => Readonly<Record<PluginRole, PresetRuntimeStatus>>
}

/**
 * Shallow-to-deep clone for patch arrays/plain objects that preserves class
 * instances (e.g. `!!js` expression nodes emitted by Include's YAML parser).
 */
function clonePatchValue<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(item => clonePatchValue(item)) as unknown as T
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) {
    return value
  }
  const out: Record<string, unknown> = proto === null ? Object.create(null) : {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = clonePatchValue(v)
  }
  return out as T
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function defaultPresetStatus(): Readonly<Record<PluginRole, PresetRuntimeStatus>> {
  return {
    wopal: { registered: false },
    fae: { registered: false },
    rook: { registered: false },
  }
}

/** Compare patch index ownership for an entry id without mutating input lists. */
export interface LayerInspectionResult {
  readonly diagnostic: ConfigDiagnostic
  readonly matchedEntry?: Entry
}

export function inspectLayerOwnership(params: {
  readonly binName: string
  readonly profileContext: ProfileContext
  readonly configEditor: ConfigEditor
  readonly entryId: string
  readonly packageName: string
}): LayerInspectionResult {
  const { binName, profileContext, configEditor, entryId, packageName } = params

  let loadedProfile: Profile
  let homePatches: PatchOptions[]
  let fullPatches: PatchOptions[]
  try {
    loadedProfile = loadProfileDirectory(binName, profileContext.dir, profileContext.installAnchor)
    homePatches = loadOptionalPatches(binName, join(profileContext.home, PROFILE_PATCH_FILENAME)) ?? []
    fullPatches = readProfilePatches(binName, profileContext, loadedProfile)
  } catch (error) {
    return {
      diagnostic: {
        status: 'configuration-unavailable',
        writable: false,
        sources: [],
        entryId,
        reason: `Failed to read profile/home/overlay patches: ${error instanceof Error ? error.message : String(error)}`,
      },
    }
  }

  const prefixPatches: PatchOptions[] = [
    ...loadedProfile.layers.flatMap(layer => layer.patches),
    ...loadedProfile.patches,
  ]
  const homeStart = prefixPatches.length
  const homeEnd = homeStart + homePatches.length

  let prefixHomeResult: PatchResult
  let fullResult: PatchResult
  try {
    prefixHomeResult = applyEntryPatches([], clonePatchValue([...prefixPatches, ...homePatches]))
    fullResult = applyEntryPatches([], clonePatchValue(fullPatches))
  } catch (error) {
    return {
      diagnostic: {
        status: 'configuration-unavailable',
        writable: false,
        sources: [],
        entryId,
        reason: `Failed to evaluate patch indices: ${error instanceof Error ? error.message : String(error)}`,
      },
    }
  }

  const prefixHomeMatches = prefixHomeResult.data.filter(row => row.id === entryId)
  const fullMatches = fullResult.data.filter(row => row.id === entryId)

  if (fullMatches.length !== 1 || prefixHomeMatches.length !== 1) {
    return {
      diagnostic: {
        status: 'configuration-unavailable',
        writable: false,
        sources: [],
        entryId,
        reason: fullMatches.length === 0
          ? `Entry "${entryId}" is missing from the composed profile.`
          : `Entry "${entryId}" does not have a unique identity (${fullMatches.length} rows found).`,
      },
    }
  }

  const fullRow = fullMatches[0]!
  if (fullRow.name !== packageName) {
    return {
      diagnostic: {
        status: 'configuration-unavailable',
        writable: false,
        sources: [],
        entryId,
        reason: `Entry "${entryId}" belongs to "${String(fullRow.name)}" instead of "${packageName}".`,
      },
    }
  }

  if (fullRow.disabled === true) {
    return {
      diagnostic: {
        status: 'configuration-unavailable',
        writable: false,
        sources: [],
        entryId,
        reason: `Entry "${entryId}" is disabled in the composed profile.`,
      },
    }
  }

  const phDecl = prefixHomeResult.index.entry(entryId)
  const phCfg = prefixHomeResult.index.key(entryId, 'config')
  const fullDecl = fullResult.index.entry(entryId)
  const fullCfg = fullResult.index.key(entryId, 'config')

  // Check whether declaration itself was re-declared/replaced above prefix layer.
  const declInHome = phDecl.type === 'embedded' && phDecl.index >= homeStart
  const declInOverlay = fullDecl.type === 'embedded' && fullDecl.index >= homeEnd
  if (phDecl.type !== 'embedded' || declInHome || declInOverlay) {
    const sources: string[] = []
    if (declInHome) sources.push('home')
    if (declInOverlay) sources.push('overlay')
    return {
      diagnostic: {
        status: 'configuration-unavailable',
        writable: false,
        sources,
        entryId,
        reason: `Entry "${entryId}" declaration is owned outside the bundle/profile prefix (${sources.join(', ') || phDecl.type}).`,
      },
    }
  }

  // Exact contract from Proposal:
  // - Home config override: declaration embedded in prefix (< homeStart) AND config owner is 'patch' in [homeStart, homeEnd).
  const homeConfigOverridden = phCfg.type === 'patch' && phCfg.index >= homeStart && phCfg.index < homeEnd

  // - Overlay override: in full index, declaration or config owner comes from index >= homeEnd.
  const overlayOverridden =
    (fullDecl.type === 'embedded' && fullDecl.index >= homeEnd)
    || (fullCfg.type === 'patch' && fullCfg.index >= homeEnd)
    || (fullCfg.type === 'embedded' && fullCfg.index >= homeEnd)

  // Verify the live ConfigEditor exposes a unique matching entry belonging to this package.
  let editorEntries: Entry[]
  try {
    editorEntries = configEditor.entries()
  } catch (error) {
    return {
      diagnostic: {
        status: 'configuration-unavailable',
        writable: false,
        sources: [],
        entryId,
        reason: `ConfigEditor entries could not be read: ${error instanceof Error ? error.message : String(error)}`,
      },
    }
  }
  const matched = editorEntries.filter(
    entry => entry.options.id === entryId && entry.options.name === packageName,
  )
  const sameIdOtherPkg = editorEntries.filter(
    entry => entry.options.id === entryId && entry.options.name !== packageName,
  )
  if (sameIdOtherPkg.length > 0) {
    return {
      diagnostic: {
        status: 'configuration-unavailable',
        writable: false,
        sources: [],
        entryId,
        reason: `Conflicting entry "${entryId}" found for another package: ${String(sameIdOtherPkg[0]!.options.name)}.`,
      },
    }
  }
  if (matched.length !== 1) {
    return {
      diagnostic: {
        status: 'configuration-unavailable',
        writable: false,
        sources: [],
        entryId,
        reason: matched.length === 0
          ? `Entry "${entryId}" is not active or addressable via ConfigEditor.`
          : `Multiple active entries matched "${entryId}" for "${packageName}".`,
      },
    }
  }

  const matchedEntry = matched[0]!
  if (!matchedEntry.fiber || matchedEntry.options.disabled === true) {
    return {
      diagnostic: {
        status: 'configuration-unavailable',
        writable: false,
        sources: [],
        entryId,
        reason: `Entry "${entryId}" is not active.`,
      },
    }
  }

  if (homeConfigOverridden && overlayOverridden) {
    return {
      matchedEntry,
      diagnostic: {
        status: 'home-and-overlay-overridden',
        writable: false,
        sources: ['home', 'overlay'],
        entryId,
        reason: `Config for "${entryId}" is overridden by both Home (${join(profileContext.home, PROFILE_PATCH_FILENAME)}) and a launch overlay. Remove those overrides to save into the Web Profile.`,
      },
    }
  }
  if (homeConfigOverridden) {
    return {
      matchedEntry,
      diagnostic: {
        status: 'home-overridden',
        writable: false,
        sources: ['home'],
        entryId,
        reason: `Config for "${entryId}" is overridden by Home patch (${join(profileContext.home, PROFILE_PATCH_FILENAME)}). Remove the Home config override to save into the Web Profile.`,
      },
    }
  }
  if (overlayOverridden) {
    return {
      matchedEntry,
      diagnostic: {
        status: 'overlay-overridden',
        writable: false,
        sources: ['overlay'],
        entryId,
        reason: `Config for "${entryId}" is masked by a launch overlay. Remove the overlay override to save into the Web Profile.`,
      },
    }
  }

  return {
    matchedEntry,
    diagnostic: {
      status: 'ok',
      writable: true,
      sources: ['profile'],
      entryId,
    },
  }
}

function diagnosticToErrorCode(status: ConfigDiagnosticStatus): ConfigOperationError['code'] {
  switch (status) {
    case 'home-overridden':
      return 'CONFIG_HOME_OVERRIDDEN'
    case 'overlay-overridden':
      return 'CONFIG_OVERLAY_OVERRIDDEN'
    case 'home-and-overlay-overridden':
      return 'CONFIG_HOME_AND_OVERLAY_OVERRIDDEN'
    default:
      return 'CONFIG_UNAVAILABLE'
  }
}

function resolveEffectiveConfig(
  override: Record<string, unknown>,
  defaults: ResolvedWopalAgentsConfig,
): ResolvedWopalAgentsConfig {
  const pick = <K extends ConfigFieldName>(key: K): ResolvedWopalAgentsConfig[K] => {
    if (Object.prototype.hasOwnProperty.call(override, key) && override[key] !== undefined) {
      return override[key] as ResolvedWopalAgentsConfig[K]
    }
    return defaults[key]
  }
  return {
    faeTools: pick('faeTools'),
    rookTools: pick('rookTools'),
    faeSkills: pick('faeSkills'),
    rookSkills: pick('rookSkills'),
    wopalModel: pick('wopalModel'),
    faeModel: pick('faeModel'),
    rookModel: pick('rookModel'),
    compactionModel: pick('compactionModel'),
    ralphEnabled: pick('ralphEnabled'),
    workflowEnabled: pick('workflowEnabled'),
  }
}

function computeRevision(
  fiberUid: number | null | undefined,
  override: Record<string, unknown>,
  effective: ResolvedWopalAgentsConfig,
  diagnostic: ConfigDiagnostic,
): string {
  const hash = createHash('sha256')
  hash.update(JSON.stringify({
    uid: fiberUid ?? null,
    override,
    effective,
    status: diagnostic.status,
    sources: diagnostic.sources,
  }))
  return hash.digest('hex').slice(0, 16)
}

function extractSparseOverrides(raw: Record<string, unknown>): Partial<Record<ConfigFieldName, unknown>> {
  const out: Partial<Record<ConfigFieldName, unknown>> = {}
  for (const field of CONFIG_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(raw, field) && raw[field] !== undefined) {
      out[field] = clonePatchValue(raw[field])
    }
  }
  return out
}

export class WopalAgentsConfigService {
  private readonly binName: string
  private readonly platform: NodeJS.Platform
  private readonly entryId: string
  private readonly packageName: string

  constructor(private readonly deps: ConfigServiceDeps) {
    this.binName = deps.binName ?? 'dsh'
    this.platform = deps.platform ?? process.platform
    this.entryId = deps.entryId ?? PLUGIN_ENTRY_ID
    this.packageName = deps.packageName ?? PLUGIN_PACKAGE_NAME
  }

  private getConfigEditor(): ConfigEditor | undefined {
    return this.deps.getConfigEditor ? this.deps.getConfigEditor() : this.deps.configEditor
  }

  private getProfileContext(): ProfileContext | undefined {
    return this.deps.getProfileContext ? this.deps.getProfileContext() : this.deps.profileContext
  }

  /** Return platform-specific default configuration. */
  getDefaults(): ResolvedWopalAgentsConfig {
    return buildDefaultConfig(this.platform)
  }

  /** Read the current effective snapshot, overrides, revision, and layer diagnostic. */
  getSnapshot(): ConfigSnapshot {
    const defaults = this.getDefaults()
    const presetStatus = this.deps.getPresetStatus?.() ?? defaultPresetStatus()

    const configEditor = this.getConfigEditor()
    const profileContext = this.getProfileContext()
    if (!configEditor || !profileContext) {
      const live = isPlainRecord(this.deps.getLiveConfig?.()) ? this.deps.getLiveConfig!() : {}
      const overrides = extractSparseOverrides(live)
      const effective = resolveEffectiveConfig(overrides, defaults)
      const diagnostic: ConfigDiagnostic = {
        status: 'configuration-unavailable',
        writable: false,
        sources: [],
        entryId: this.entryId,
        reason: 'ConfigEditor or profileContext is unavailable in the current runtime.',
      }
      return {
        effective,
        defaults,
        overrides,
        overriddenFields: Object.keys(overrides) as ConfigFieldName[],
        revision: computeRevision(undefined, overrides, effective, diagnostic),
        diagnostic,
        presetStatus,
      }
    }

    const inspection = inspectLayerOwnership({
      binName: this.binName,
      profileContext,
      configEditor,
      entryId: this.entryId,
      packageName: this.packageName,
    })

    // Read effective/override from ConfigEditor.configuration() when available, falling back to live config.
    let rawOverride: Record<string, unknown> = {}
    let effectiveSource: Record<string, unknown> = {}
    try {
      const configs = configEditor.configuration()
      const row = configs.find(
        item => item.entry.options.id === this.entryId && item.entry.options.name === this.packageName,
      )
      if (row) {
        rawOverride = isPlainRecord(row.override) ? row.override : {}
        effectiveSource = isPlainRecord(row.entry.options.config)
          ? row.entry.options.config
          : rawOverride
      } else {
        const live = this.deps.getLiveConfig?.()
        if (isPlainRecord(live)) {
          rawOverride = live
          effectiveSource = live
        }
      }
    } catch {
      const live = this.deps.getLiveConfig?.()
      if (isPlainRecord(live)) {
        rawOverride = live
        effectiveSource = live
      }
    }

    const overrides = extractSparseOverrides(rawOverride)
    const effectiveInput = extractSparseOverrides({
      ...rawOverride,
      ...effectiveSource,
    })
    const effective = resolveEffectiveConfig(effectiveInput, defaults)
    const revision = computeRevision(
      inspection.matchedEntry?.fiber?.uid,
      overrides,
      effective,
      inspection.diagnostic,
    )

    return {
      effective,
      defaults,
      overrides,
      overriddenFields: Object.keys(overrides) as ConfigFieldName[],
      revision,
      diagnostic: inspection.diagnostic,
      presetStatus,
    }
  }

  /** Set a single user preference field sparsely in the Web Profile patch. */
  async setField(
    field: string,
    value: unknown,
    expectedRevision: string,
  ): Promise<ConfigSnapshot> {
    if (!isConfigFieldName(field)) {
      throw new ConfigOperationError('CONFIG_INVALID_FIELD', `Unknown config field: "${field}"`)
    }
    let validated: unknown
    try {
      validated = validateConfigField(field, value)
    } catch (error) {
      throw new ConfigOperationError(
        'CONFIG_INVALID_FIELD',
        error instanceof Error ? error.message : String(error),
        undefined,
        { cause: error },
      )
    }
    return this.mutateWithProtection(field, expectedRevision, current => {
      const next = clonePatchValue(current)
      next[field] = clonePatchValue(validated)
      return next
    })
  }

  /** Reset a single user preference field back to the plugin default. */
  async resetField(field: string, expectedRevision: string): Promise<ConfigSnapshot> {
    if (!isConfigFieldName(field)) {
      throw new ConfigOperationError('CONFIG_INVALID_FIELD', `Unknown config field: "${field}"`)
    }
    return this.mutateWithProtection(field, expectedRevision, current => {
      const next = clonePatchValue(current)
      delete next[field]
      return next
    })
  }

  private async mutateWithProtection(
    _field: ConfigFieldName,
    expectedRevision: string,
    transform: (current: Record<string, unknown>) => Record<string, unknown>,
  ): Promise<ConfigSnapshot> {
    const configEditor = this.getConfigEditor()
    const profileContext = this.getProfileContext()
    if (!configEditor || !profileContext) {
      throw new ConfigOperationError(
        'CONFIG_UNAVAILABLE',
        'Cannot modify wopal-agents config: ConfigEditor or profileContext is unavailable.',
        {
          status: 'configuration-unavailable',
          writable: false,
          sources: [],
          entryId: this.entryId,
          reason: 'ConfigEditor or profileContext is unavailable.',
        },
      )
    }

    const preCheck = inspectLayerOwnership({
      binName: this.binName,
      profileContext,
      configEditor,
      entryId: this.entryId,
      packageName: this.packageName,
    })
    if (!preCheck.diagnostic.writable || !preCheck.matchedEntry) {
      throw new ConfigOperationError(
        diagnosticToErrorCode(preCheck.diagnostic.status),
        preCheck.diagnostic.reason ?? `Cannot edit "${this.entryId}": ${preCheck.diagnostic.status}`,
        preCheck.diagnostic,
      )
    }

    const targetEntry = preCheck.matchedEntry
    const expectedFiberUid = targetEntry.fiber?.uid
    const defaults = this.getDefaults()
    let enteredCallback = false
    let callbackError: ConfigOperationError | undefined

    try {
      await configEditor.edit(targetEntry, (current, _inherited) => {
        enteredCallback = true

        // Re-verify layer ownership, entry identity, and revision INSIDE the official lock.
        const lockedCheck = inspectLayerOwnership({
          binName: this.binName,
          profileContext,
          configEditor,
          entryId: this.entryId,
          packageName: this.packageName,
        })
        if (!lockedCheck.diagnostic.writable || !lockedCheck.matchedEntry) {
          callbackError = new ConfigOperationError(
            diagnosticToErrorCode(lockedCheck.diagnostic.status),
            lockedCheck.diagnostic.reason ?? `Cannot edit "${this.entryId}": ${lockedCheck.diagnostic.status}`,
            lockedCheck.diagnostic,
          )
          throw callbackError
        }
        if (lockedCheck.matchedEntry !== targetEntry || lockedCheck.matchedEntry.fiber?.uid !== expectedFiberUid) {
          callbackError = new ConfigOperationError(
            'CONFIG_UNAVAILABLE',
            `Entry "${this.entryId}" changed while acquiring the configuration lock; reload and retry.`,
            {
              status: 'configuration-unavailable',
              writable: false,
              sources: [],
              entryId: this.entryId,
              reason: 'Entry identity changed while acquiring the lock.',
            },
          )
          throw callbackError
        }

        const currentRecord = isPlainRecord(current) ? current : {}
        const currentOverrides = extractSparseOverrides(currentRecord)
        const currentEffective = resolveEffectiveConfig(currentOverrides, defaults)
        const actualRevision = computeRevision(
          lockedCheck.matchedEntry.fiber?.uid,
          currentOverrides,
          currentEffective,
          lockedCheck.diagnostic,
        )
        if (actualRevision !== expectedRevision) {
          callbackError = new ConfigOperationError(
            'CONFIG_REVISION_CONFLICT',
            `Configuration revision conflict: expected "${expectedRevision}", actual "${actualRevision}". Reload and try again.`,
            lockedCheck.diagnostic,
          )
          throw callbackError
        }

        return transform(currentRecord)
      })
    } catch (error) {
      if (callbackError && error === callbackError) {
        throw callbackError
      }
      if (error instanceof ConfigOperationError) {
        throw error
      }
      // Rejection BEFORE entering callback or during final reconciliation:
      // preserve the original error and attach best-effort read-only layer info.
      const originalMessage = error instanceof Error ? error.message : String(error)
      let extra = ''
      let postDiagnostic: ConfigDiagnostic | undefined
      try {
        const post = inspectLayerOwnership({
          binName: this.binName,
          profileContext,
          configEditor,
          entryId: this.entryId,
          packageName: this.packageName,
        })
        postDiagnostic = post.diagnostic
        if (post.diagnostic.status !== 'ok') {
          extra = ` (current layer diagnostic: ${post.diagnostic.status}${post.diagnostic.sources.length > 0 ? ` [${post.diagnostic.sources.join(', ')}]` : ''})`
        } else {
          extra = enteredCallback
            ? ' (reconciliation failed; please reload and inspect active config state)'
            : ' (rejected before edit callback; source state may have changed, please reload)'
        }
      } catch {
        extra = ' (unable to determine current layer ownership; please reload)'
      }
      throw new ConfigOperationError(
        'CONFIG_EDIT_REJECTED',
        `${originalMessage}${extra}`,
        postDiagnostic,
        { cause: error },
      )
    }

    return this.getSnapshot()
  }
}
