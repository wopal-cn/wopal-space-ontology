/**
 * Shared contract for @wopal/dsh-wopal-agents (Host + Client).
 * Holds canonical role IDs, default tool/skill baselines, config field names,
 * diagnostic statuses, and validation helpers.
 */

export const PLUGIN_PACKAGE_NAME = '@wopal/dsh-wopal-agents'
export const PLUGIN_ENTRY_ID = 'wopal-agents'
export const GRANTS_DOMAIN_NAME = 'wopal_agent_grants'
export const GRANTS_SCHEMA_VERSION = 1

export const EXPERIMENTAL_WARNING_ZH =
  '实验功能：可能创建 Wopal 子会话，不遵循 Fae/Rook 角色装配及普通委派深度限制'

export type PluginRole = 'wopal' | 'fae' | 'rook'
export type RestrictedRole = 'fae' | 'rook'

export const ALL_ROLES: readonly PluginRole[] = ['wopal', 'fae', 'rook']
export const RESTRICTED_ROLES: readonly RestrictedRole[] = ['fae', 'rook']
export const HIDDEN_MAIN_SESSION_PRESETS: ReadonlySet<string> = new Set<string>(RESTRICTED_ROLES)

export interface ModelRouteSelection {
  readonly provider: string
  readonly model: string
  readonly reasoningEffort?: string
}

export interface CompactionModelSelection {
  readonly provider: string
  readonly model: string
}

export interface WopalAgentsConfig {
  faeTools?: string[]
  rookTools?: string[]
  faeSkills?: string[]
  rookSkills?: string[]
  wopalModel?: ModelRouteSelection | null
  faeModel?: ModelRouteSelection | null
  rookModel?: ModelRouteSelection | null
  compactionModel?: CompactionModelSelection | null
  ralphEnabled?: boolean
  workflowEnabled?: boolean
}

export interface ResolvedWopalAgentsConfig {
  readonly faeTools: readonly string[]
  readonly rookTools: readonly string[]
  readonly faeSkills: readonly string[]
  readonly rookSkills: readonly string[]
  readonly wopalModel: ModelRouteSelection | null
  readonly faeModel: ModelRouteSelection | null
  readonly rookModel: ModelRouteSelection | null
  readonly compactionModel: CompactionModelSelection | null
  readonly ralphEnabled: boolean
  readonly workflowEnabled: boolean
}

export const CONFIG_FIELDS = [
  'faeTools',
  'rookTools',
  'faeSkills',
  'rookSkills',
  'wopalModel',
  'faeModel',
  'rookModel',
  'compactionModel',
  'ralphEnabled',
  'workflowEnabled',
] as const

export type ConfigFieldName = (typeof CONFIG_FIELDS)[number]

export type ConfigDiagnosticStatus =
  | 'ok'
  | 'home-overridden'
  | 'overlay-overridden'
  | 'home-and-overlay-overridden'
  | 'configuration-unavailable'

export interface ConfigDiagnostic {
  readonly status: ConfigDiagnosticStatus
  readonly writable: boolean
  readonly reason?: string
  readonly sources: readonly string[]
  readonly entryId?: string
}

export interface ConfigSnapshot {
  readonly effective: ResolvedWopalAgentsConfig
  readonly defaults: ResolvedWopalAgentsConfig
  readonly overrides: Partial<Record<ConfigFieldName, unknown>>
  readonly overriddenFields: readonly ConfigFieldName[]
  readonly revision: string
  readonly diagnostic: ConfigDiagnostic
  readonly presetStatus: Readonly<Record<PluginRole, {
    readonly registered: boolean
    readonly broken?: string
    readonly experimental?: {
      readonly ralphActive: boolean
      readonly workflowActive: boolean
    }
  }>>
}

export interface CapabilityEntry {
  readonly kind: 'tool' | 'skill'
  readonly name: string
  readonly source: string
  readonly providerId?: string
  readonly available: boolean
  readonly reason?: string
  readonly scope: 'shared' | 'orchestrator-only' | 'restricted-default' | 'task-grantable' | 'forbidden'
}

export interface CapabilitiesReport {
  readonly role: PluginRole
  readonly spaceRoot: string | null
  readonly tools: readonly CapabilityEntry[]
  readonly skills: readonly CapabilityEntry[]
}

export interface AppendSkillsResult {
  readonly childId: string
  readonly added: readonly string[]
  readonly alreadyPresent: readonly string[]
  readonly unavailable: readonly string[]
}

/** Platform-aware shell tool name. */
export function platformShellTool(platform: NodeJS.Platform = 'darwin'): 'bash' | 'pwsh' {
  return platform === 'win32' ? 'pwsh' : 'bash'
}

/** Default tool baseline for Fae on a given platform. */
export function defaultFaeTools(platform: NodeJS.Platform = 'darwin'): string[] {
  return [
    'read',
    'write',
    'edit',
    'glob',
    'grep',
    'read_image',
    platformShellTool(platform),
    'job_list',
    'job_output',
    'job_kill',
    'skill',
    'todo_write',
    'list_agents',
    'send_message',
    'apply_patch',
  ]
}

/** Default tool baseline for Rook on a given platform (apply_patch is task-granted). */
export function defaultRookTools(platform: NodeJS.Platform = 'darwin'): string[] {
  return [
    'read',
    'write',
    'edit',
    'glob',
    'grep',
    'read_image',
    platformShellTool(platform),
    'job_list',
    'job_output',
    'job_kill',
    'skill',
    'todo_write',
    'list_agents',
    'send_message',
  ]
}

export const DEFAULT_FAE_SKILLS: readonly string[] = [
  'df-implement',
  'skill-creator',
  'space-master',
  'dev-flow',
  'dev-doc-master',
]

export const DEFAULT_ROOK_SKILLS: readonly string[] = [
  'df-proposal-review',
  'df-implement-review',
  'ontology-evolution',
  'space-master',
  'dev-flow',
  'dev-doc-master',
]

/** Tools strictly forbidden for Fae/Rook (delegation, fork, control, config, plugin management, PTC root). */
export const FORBIDDEN_RESTRICTED_TOOLS: ReadonlySet<string> = new Set([
  'run_code',
  'subagent',
  'subagent_fae',
  'subagent_rook',
  'subagent_fork',
  'subagent_codex',
  'subagent_claude_code',
  'wopal_agents',
  'workflow',
  'ralph',
  'wait_agent',
  'interrupt_agent',
  'plugin_manager',
  'install_bundle',
  'remove_bundle',
  'update_bundle',
  'enable_bundle',
  'disable_bundle',
  'set_config',
  'reset_config',
])

const MCP_LOADER_PATTERN = /^mcp__.*__load_tools$/

/** Check whether a tool name is forbidden for restricted sub-roles. */
export function isForbiddenRestrictedTool(name: string): boolean {
  if (FORBIDDEN_RESTRICTED_TOOLS.has(name)) return true
  if (MCP_LOADER_PATTERN.test(name)) return true
  if (name.startsWith('subagent_')) return true
  if (name.startsWith('plugin_')) return true
  if (name.includes('*')) return true
  return false
}

/** Build default resolved config for a target platform. */
export function buildDefaultConfig(platform: NodeJS.Platform = 'darwin'): ResolvedWopalAgentsConfig {
  return {
    faeTools: defaultFaeTools(platform),
    rookTools: defaultRookTools(platform),
    faeSkills: [...DEFAULT_FAE_SKILLS],
    rookSkills: [...DEFAULT_ROOK_SKILLS],
    wopalModel: null,
    faeModel: null,
    rookModel: null,
    compactionModel: null,
    ralphEnabled: false,
    workflowEnabled: false,
  }
}

/** Deduplicate and validate an exact tool name list (no wildcards, no empty strings). */
export function validateExactToolList(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${field} must be an array of exact tool names`)
  }
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') {
      throw new Error(`${field} entries must be non-empty strings`)
    }
    const trimmed = item.trim()
    if (!trimmed || trimmed !== item) {
      throw new Error(`${field} entries must be exact non-empty strings without surrounding whitespace`)
    }
    if (trimmed.includes('*') || trimmed.includes('?')) {
      throw new Error(`${field} does not allow wildcards: "${trimmed}"`)
    }
    if (isForbiddenRestrictedTool(trimmed)) {
      throw new Error(`${field} cannot include forbidden tool "${trimmed}"`)
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed)
      out.push(trimmed)
    }
  }
  return out
}

/** Deduplicate and validate an exact skill name list (no paths, no wildcards). */
export function validateExactSkillList(value: unknown, field: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${field} must be an array of exact skill names`)
  }
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') {
      throw new Error(`${field} entries must be non-empty strings`)
    }
    const trimmed = item.trim()
    if (!trimmed || trimmed !== item) {
      throw new Error(`${field} entries must be exact non-empty strings without surrounding whitespace`)
    }
    if (trimmed.includes('*') || trimmed.includes('?')) {
      throw new Error(`${field} does not allow wildcards: "${trimmed}"`)
    }
    if (trimmed.includes('/') || trimmed.includes('\\') || trimmed === '.' || trimmed === '..' || trimmed.startsWith('~')) {
      throw new Error(`${field} does not allow paths: "${trimmed}"`)
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed)
      out.push(trimmed)
    }
  }
  return out
}

/** Validate a full model route object or null/undefined. */
export function validateModelRoute(value: unknown, field: string): ModelRouteSelection | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${field} must be { provider, model, reasoningEffort? } or null`)
  }
  const record = value as Record<string, unknown>
  const provider = record.provider
  const model = record.model
  const reasoningEffort = record.reasoningEffort
  if (typeof provider !== 'string' || provider.trim().length === 0) {
    throw new Error(`${field}.provider must be a non-empty string`)
  }
  if (typeof model !== 'string' || model.trim().length === 0) {
    throw new Error(`${field}.model must be a non-empty string`)
  }
  if (reasoningEffort !== undefined && (typeof reasoningEffort !== 'string' || reasoningEffort.trim().length === 0)) {
    throw new Error(`${field}.reasoningEffort must be a non-empty string when provided`)
  }
  return {
    provider: provider.trim(),
    model: model.trim(),
    ...(reasoningEffort === undefined ? {} : { reasoningEffort: reasoningEffort.trim() }),
  }
}

/** Validate a compaction model route object ({ provider, model }) or null/undefined. */
export function validateCompactionModel(value: unknown, field = 'compactionModel'): CompactionModelSelection | null {
  if (value === null || value === undefined) return null
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${field} must be { provider, model } or null`)
  }
  const record = value as Record<string, unknown>
  if (typeof record.provider !== 'string' || record.provider.trim().length === 0) {
    throw new Error(`${field}.provider must be a non-empty string`)
  }
  if (typeof record.model !== 'string' || record.model.trim().length === 0) {
    throw new Error(`${field}.model must be a non-empty string`)
  }
  if ('reasoningEffort' in record && record.reasoningEffort !== undefined) {
    throw new Error(`${field} only accepts { provider, model }`)
  }
  return {
    provider: record.provider.trim(),
    model: record.model.trim(),
  }
}

/** Validate a single config field value by field name. */
export function validateConfigField(field: ConfigFieldName, value: unknown): unknown {
  switch (field) {
    case 'faeTools':
    case 'rookTools':
      return validateExactToolList(value, field)
    case 'faeSkills':
    case 'rookSkills':
      return validateExactSkillList(value, field)
    case 'wopalModel':
    case 'faeModel':
    case 'rookModel':
      return validateModelRoute(value, field)
    case 'compactionModel':
      return validateCompactionModel(value, field)
    case 'ralphEnabled':
    case 'workflowEnabled':
      if (typeof value !== 'boolean') {
        throw new Error(`${field} must be a boolean`)
      }
      return value
  }
}

/** Type guard for ConfigFieldName. */
export function isConfigFieldName(value: string): value is ConfigFieldName {
  return (CONFIG_FIELDS as readonly string[]).includes(value)
}

/** Check whether a model route string pair equals another. */
export function isSameModelRoute(
  a: ModelRouteSelection | null | undefined,
  b: ModelRouteSelection | null | undefined,
): boolean {
  if (!a || !b) return a === b
  return a.provider === b.provider && a.model === b.model && a.reasoningEffort === b.reasoningEffort
}

export const WOPAL_AGENTS_SETTINGS_NS = PLUGIN_ENTRY_ID
export const DEFAULT_PRESET_SETTINGS_NS = 'agent-preset-registry'
