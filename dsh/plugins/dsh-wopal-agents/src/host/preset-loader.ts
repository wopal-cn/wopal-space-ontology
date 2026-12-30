/**
 * Loads `<role>/preset.patch.yml` source files using Include's official YAML
 * parser (preserving `!!js` expression nodes) and composes dynamic Wopal
 * sections (compactionModel, ralphEnabled, workflowEnabled) into
 * PresetDefinition objects for `ctx.agentPresets.register()`.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseEntryYaml } from '@deepseek-ai/cordis-plugin-include'
import type { PresetDefinition } from '@deepseek-ai/dsh-agent-preset-registry'
import type { PluginRole, ResolvedWopalAgentsConfig } from '../shared/contract.js'

type RawPluginRow = Record<string, unknown>

function cloneEntryValue<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map(item => cloneEntryValue(item)) as unknown as T
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) {
    // Preserve `!!js` expression nodes and other class instances verbatim.
    return value
  }
  const out: Record<string, unknown> = proto === null ? Object.create(null) : {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = cloneEntryValue(v)
  }
  return out as T
}

/** Load a raw role PresetDefinition from `<packageRoot>/<role>/preset.patch.yml`. */
export function loadRolePresetTemplate(packageRoot: string, role: PluginRole): PresetDefinition {
  const filePath = join(packageRoot, role, 'preset.patch.yml')
  const rawText = readFileSync(filePath, 'utf8')
  const parsed = parseEntryYaml(rawText)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Invalid preset declaration in ${filePath}: expected an object`)
  }
  const record = parsed as Record<string, unknown>
  if (record.id !== role) {
    throw new Error(`Preset id mismatch in ${filePath}: expected "${role}", got "${String(record.id)}"`)
  }
  if (!Array.isArray(record.plugins)) {
    throw new Error(`Invalid plugins list in ${filePath}: expected an array`)
  }
  return {
    id: role,
    ...(typeof record.name === 'string' ? { name: record.name } : {}),
    ...(typeof record.description === 'string' ? { description: record.description } : {}),
    ...(typeof record.order === 'number' ? { order: record.order } : {}),
    plugins: record.plugins as PresetDefinition['plugins'],
  }
}

/**
 * Compose the effective PresetDefinition for a role given current user config.
 * Only `wopal` receives dynamic compactionModel and experimental Ralph/Workflow
 * rows; `fae` and `rook` never receive workflow or delegation entries.
 */
export function composeRolePresetDefinition(
  packageRoot: string,
  role: PluginRole,
  config: ResolvedWopalAgentsConfig,
): PresetDefinition {
  const base = loadRolePresetTemplate(packageRoot, role)
  const plugins = cloneEntryValue(base.plugins as unknown as RawPluginRow[])

  if (role === 'wopal') {
    // 1. Apply paired compactionModel to compaction-basic when explicitly configured.
    const compactionGroup = plugins.find(row => row.id === 'compaction')
    if (compactionGroup && Array.isArray(compactionGroup.config)) {
      const basicRow = (compactionGroup.config as RawPluginRow[]).find(
        row => row.id === 'compaction-basic',
      )
      if (basicRow) {
        if (config.compactionModel) {
          const existing = (basicRow.config && typeof basicRow.config === 'object' && !Array.isArray(basicRow.config))
            ? basicRow.config as Record<string, unknown>
            : {}
          basicRow.config = {
            ...existing,
            summarizationProvider: config.compactionModel.provider,
            summarizationModel: config.compactionModel.model,
          }
        } else {
          // Leave unset so official recent-answer -> recent-request -> AgentOptions fallback applies.
          delete basicRow.config
        }
      }
    }

    // 2. Compose experimental Ralph & Workflow rows inside the isolated `workflowEngine` group.
    const delegationGroup = plugins.find(row => row.id === 'delegation')
    if (delegationGroup && Array.isArray(delegationGroup.config)) {
      const rows = (delegationGroup.config as RawPluginRow[]).filter(
        row => row.id !== 'workflow-ptc' && row.id !== 'tool-workflow' && row.id !== 'tool-ralph',
      )
      if (config.ralphEnabled || config.workflowEnabled) {
        rows.push({
          id: 'workflow-ptc',
          name: '@deepseek-ai/dsh-workflow-ptc',
          config: { provider: 'spawn' },
        })
      }
      if (config.workflowEnabled) {
        rows.push({
          id: 'tool-workflow',
          name: '@deepseek-ai/dsh-tool-workflow',
        })
      }
      if (config.ralphEnabled) {
        rows.push({
          id: 'tool-ralph',
          name: '@deepseek-ai/dsh-tool-ralph',
          config: {
            subagentProvider: 'spawn',
            maxRounds: 64,
          },
        })
      }
      delegationGroup.config = rows
    }
  }

  return {
    ...base,
    plugins: plugins as unknown as PresetDefinition['plugins'],
  }
}
