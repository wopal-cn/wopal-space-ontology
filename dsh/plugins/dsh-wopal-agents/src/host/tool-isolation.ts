/**
 * Agent-scoped tool isolation for restricted roles (`fae` / `rook`).
 *
 * Combines three layers driven by ONE exact allowlist frozen at child creation:
 * 1) `FilteredToolRegistry` attached via `agent.ctx.tools.setRoot(...)`:
 *    filters `get()` and `getAll()` across inherited, same-scope, late-registered,
 *    and on-demand MCP tools registered into the agent scope.
 * 2) `agent.ctx.tools.guard(...)`:
 *    monotonic runtime denial on execute() for any unauthorized or forbidden tool.
 * 3) `system-prompt/assemble` waterfall listener:
 *    removes/blanks direct `ctx.systemPrompt.section()` tool guidance entries
 *    whose underlying tool is not authorized, and trims unauthorized tool lines
 *    from shared context entries.
 *
 * Allows legitimate user-installed plugins to override built-in tools by exact
 * name and allows any non-forbidden third-party/MCP tool registered in the
 * target scope to be granted explicitly.
 */
import type { Context } from '@deepseek-ai/cordis'
import { scopeOf, type ScopeKey } from '@deepseek-ai/dsh-scope'
import type { ToolDefinition, ToolRegistry } from '@deepseek-ai/dsh-tools'
import { isForbiddenRestrictedTool } from '../shared/contract.js'
import type { FrozenToolGrant } from './grants-store.js'

/**
 * ToolRegistry root wrapper that enforces an exact tool-name allowlist
 * across inherited, same-scope, late-registered, and on-demand MCP registrations.
 */
export class FilteredToolRegistry implements ToolRegistry {
  private readonly included = new Set<Pick<ToolRegistry, 'get' | 'getAll'>>()
  private readonly allowedNames = new Set<string>()

  constructor(grants: readonly FrozenToolGrant[]) {
    for (const grant of grants) {
      if (isForbiddenRestrictedTool(grant.name)) continue
      this.allowedNames.add(grant.name)
    }
  }

  /** Direct root registrations are intentionally rejected so all tools pass through ctx.tools. */
  register(tool: ToolDefinition): () => void {
    throw new Error(`FilteredToolRegistry does not accept direct registration of "${tool.name}"`)
  }

  include(registry: Pick<ToolRegistry, 'get' | 'getAll'>): () => void {
    this.included.add(registry)
    return () => {
      this.included.delete(registry)
    }
  }

  private isAllowed(tool: ToolDefinition | undefined): tool is ToolDefinition {
    if (!tool) return false
    if (isForbiddenRestrictedTool(tool.name)) return false
    return this.allowedNames.has(tool.name)
  }

  get(name: string, scope?: ScopeKey): ToolDefinition | undefined {
    if (isForbiddenRestrictedTool(name)) return undefined
    if (!this.allowedNames.has(name)) return undefined
    for (const registry of this.included) {
      const tool = registry.get(name, scope)
      if (tool) {
        return this.isAllowed(tool) ? tool : undefined
      }
    }
    return undefined
  }

  getAll(scope?: ScopeKey): readonly ToolDefinition[] {
    const seen = new Set<string>()
    const result: ToolDefinition[] = []
    for (const registry of this.included) {
      for (const tool of registry.getAll(scope)) {
        if (seen.has(tool.name)) continue
        if (!this.isAllowed(tool)) continue
        seen.add(tool.name)
        result.push(tool)
      }
    }
    return result
  }
}

/** Direct `ctx.systemPrompt.section()` names mapped to their required tool name(s). */
const SECTION_TOOL_REQUIREMENTS: Readonly<Record<string, readonly string[]>> = {
  'tool:bash': ['bash'],
  'tool:pwsh': ['pwsh'],
  'tool:jobs': ['job_list', 'job_output', 'job_kill'],
  'tool:web_search': ['web_search'],
  'tool:web_fetch': ['web_fetch'],
  'tool:workflow': ['workflow'],
  'tool:ralph': ['ralph'],
  'tool:plan-mode': ['exit_plan_mode'],
  'tool:goal': ['goal_create'],
}

/** Check whether a system prompt section should be stripped for the allowed tool set. */
function isSectionDisallowed(sectionName: string, allowedNames: ReadonlySet<string>): boolean {
  const required = SECTION_TOOL_REQUIREMENTS[sectionName]
  if (required) {
    return !required.some(toolName => allowedNames.has(toolName))
  }
  // Hide on-demand MCP loader catalogs unconditionally for restricted roles.
  if (sectionName.startsWith('mcp:') && sectionName.endsWith(':tools')) {
    return true
  }
  // Standard `tool:<name>` guidance sections registered via direct section().
  if (sectionName.startsWith('tool:')) {
    const candidate = sectionName.slice('tool:'.length)
    if (candidate === 'subagent' || isForbiddenRestrictedTool(candidate)) return true
  }
  return false
}

/** Filter hardcoded lines referencing unauthorized tools inside shared contexts (e.g. subagent:identity). */
function filterContextText(name: string, text: string, allowedNames: ReadonlySet<string>): string {
  if (name !== 'subagent:identity') return text
  const lines = text.split('\n')
  const kept = lines.filter((line) => {
    if (line.includes('send_message') && !allowedNames.has('send_message')) return false
    if (line.includes('list_agents') && !allowedNames.has('list_agents')) return false
    if (line.includes('wait_agent') && !allowedNames.has('wait_agent')) return false
    if (line.includes('interrupt_agent') && !allowedNames.has('interrupt_agent')) return false
    return true
  })
  return kept.join('\n')
}

/**
 * Install unified tool & prompt isolation onto a restricted Agent's scoped context.
 * Returns a disposer that tears down all three guards cleanly.
 */
export function installRestrictedAgentIsolation(
  agentCtx: Context,
  grants: readonly FrozenToolGrant[],
): () => void {
  const allowedNames = new Set<string>()
  for (const grant of grants) {
    if (isForbiddenRestrictedTool(grant.name)) continue
    allowedNames.add(grant.name)
  }

  if (scopeOf(agentCtx) === undefined) {
    throw new Error('Cannot install tool isolation on an unscoped context; agent.ctx must carry an Agent scope.')
  }
  const tools = agentCtx.get('tools')
  if (!tools) {
    throw new Error('Cannot install tool isolation: ctx.tools service is unavailable on agent scope.')
  }

  const root = new FilteredToolRegistry(grants)
  const disposeRoot = tools.setRoot(root)
  const disposeGuard = tools.guard((execution) => {
    const toolName = execution.name
    if (isForbiddenRestrictedTool(toolName)) {
      return `Tool "${toolName}" is forbidden for this restricted role.`
    }
    if (!allowedNames.has(toolName)) {
      return `Tool "${toolName}" is not granted to this child session.`
    }
    if (!execution.definition) {
      return `Tool "${toolName}" has no resolved definition.`
    }
    return undefined
  })

  const disposePrompt = agentCtx.on('system-prompt/assemble', async (_assembly, _ctx, next) => {
    const result = await next()
    for (const section of result.sections) {
      if (isSectionDisallowed(section.name, allowedNames)) {
        section.text = ''
      }
    }
    for (const ctxEntry of result.contexts) {
      ctxEntry.text = filterContextText(ctxEntry.name, ctxEntry.text, allowedNames)
    }
    return result
  })

  return () => {
    disposePrompt()
    disposeGuard()
    disposeRoot()
  }
}
