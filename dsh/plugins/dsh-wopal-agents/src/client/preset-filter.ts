/**
 * Pure preset selection helpers (directly unit-testable in Node).
 */
import {
  HIDDEN_MAIN_SESSION_PRESETS,
} from '../shared/contract.js'

export interface RosterPresetLike {
  readonly id: string
  readonly name?: string
  readonly description?: string
  readonly isDefault?: boolean
  readonly broken?: unknown
}

const BUILT_IN_IDS = new Set(['standard', 'chat', 'ptc', 'minimal', 'cordis'])

export function isBuiltInPresetLike(preset: RosterPresetLike): boolean {
  return preset.name === undefined && BUILT_IN_IDS.has(preset.id)
}

export function requiresCodingTools(preset: RosterPresetLike): boolean {
  return isBuiltInPresetLike(preset) && (preset.id === 'ptc' || preset.id === 'minimal')
}

/**
 * Filter candidate presets for main-session selection entrypoints:
 * - Always removes this plugin's restricted child roles (`fae`, `rook`).
 * - Preserves `wopal` and all other official/third-party presets.
 * - Preserves official Coding Tools preference hiding for built-in `ptc`/`minimal`.
 * - Optionally hides broken presets in pickers while keeping them visible in Settings.
 */
export function filterSelectablePresets<T extends RosterPresetLike>(
  presets: readonly T[],
  options: {
    readonly codingToolsEnabled: boolean
    readonly includeBroken?: boolean
  },
): T[] {
  return presets.filter((preset) => {
    if (HIDDEN_MAIN_SESSION_PRESETS.has(preset.id)) return false
    if (!options.includeBroken && preset.broken !== undefined) return false
    if (!options.codingToolsEnabled && requiresCodingTools(preset)) return false
    return true
  })
}

/** Display fallback for the selected default preset when the saved default is hidden. */
export function resolveDisplayedDefaultPreset(
  presets: readonly RosterPresetLike[],
  codingToolsEnabled: boolean,
): string | undefined {
  const saved = presets.find(row => row.isDefault)
  if (saved && !HIDDEN_MAIN_SESSION_PRESETS.has(saved.id)) {
    if (!codingToolsEnabled && requiresCodingTools(saved)) {
      return presets.find(row => row.id === 'standard')?.id ?? saved.id
    }
    return saved.id
  }
  const firstVisible = filterSelectablePresets(presets, { codingToolsEnabled, includeBroken: false })[0]
  return firstVisible?.id
}

/** Resolve same-origin API base path respecting optional reverse-proxy prefix. */
export function resolveWopalAgentsApiUrl(subpath: string): string {
  const normalized = subpath.startsWith('/') ? subpath : `/${subpath}`
  if (typeof window !== 'undefined' && window.location) {
    const pathname = window.location.pathname
    // If mounted under an Ellamaka Web prefix such as `/dsh/` or `/api/...`, keep the prefix.
    const dshIdx = pathname.indexOf('/dsh')
    if (dshIdx >= 0) {
      return `${pathname.slice(0, dshIdx + 4)}/api/wopal-agents${normalized}`
    }
  }
  return `/api/wopal-agents${normalized}`
}
