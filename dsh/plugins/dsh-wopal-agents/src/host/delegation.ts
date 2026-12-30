/**
 * Role-specialized delegation tools (`subagent_fae` / `subagent_rook`) and
 * serial `agent/created` authorization gate.
 *
 * Key invariants:
 * - Never uses a cross-session shared "next delegation" variable. Every spawn
 *   pre-reserves a unique `childId`, writes a `preparing` record into
 *   `wopal_agent_grants`, then invokes `ctx.subagents.startActivation({ childId, agentPreset, ... })`.
 * - On `agent/created` (serial), restricted child sessions fail closed unless a
 *   matching grant exists (`preparing` for startup, `active` for resume) with
 *   matching role, tree root, and space identity.
 * - On-demand MCP tools are persisted in `wopal_agent_grants` and prepared via
 *   `load_tools` before sealing `FilteredToolRegistry` + `tools.guard` +
 *   `system-prompt/assemble` on BOTH initial startup and cold/restart resume.
 */
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type { Agent, AgentOptions } from '@deepseek-ai/dsh-agent'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import {
  isSameModelRoute,
  validateExactSkillList,
  type ModelRouteSelection,
  type ResolvedWopalAgentsConfig,
  type RestrictedRole,
} from '../shared/contract.js'
import { resolveChildToolPlanForRole } from './capability-registry.js'
import {
  WopalAgentGrantsStore,
  effectiveSkillsOfGrant,
  type AgentGrantRecord,
  type OnDemandMcpGrant,
} from './grants-store.js'
import {
  findSpaceRoot,
  isPathInside,
  removeSkillGrantBinding,
  setSkillGrantBinding,
} from './space-skills.js'
import { installRestrictedAgentIsolation } from './tool-isolation.js'

export interface ModelResolutionResult {
  readonly agentOptions?: AgentOptions
  readonly appliedRoute?: ModelRouteSelection
}

export interface DelegationDeps {
  readonly grants: WopalAgentGrantsStore
  readonly getConfig: () => ResolvedWopalAgentsConfig
  readonly resolveChildModel?: (params: {
    readonly ctx: Context
    readonly role: RestrictedRole
    readonly parent: Agent
    readonly explicit?: { provider?: string; model?: string; reasoningEffort?: string }
    readonly signal?: AbortSignal
  }) => Promise<ModelResolutionResult> | ModelResolutionResult
}

/** Resolve the owning preset ID of an Agent using agentPresets service when present. */
export function resolveAgentPresetId(ctx: Context, agent: Agent): string | undefined {
  const presets = ctx.get('agentPresets') as { composedPreset?: (ctx: Context) => string | undefined } | undefined
  if (presets?.composedPreset) {
    try {
      const composed = presets.composedPreset(agent.ctx)
      if (composed) return composed
    } catch {
      // Fallback below.
    }
  }
  const sessionPreset = agent.session.header.agentPreset
  return typeof sessionPreset === 'string' ? sessionPreset : undefined
}

function isRestrictedRole(role: string | undefined): role is RestrictedRole {
  return role === 'fae' || role === 'rook'
}

/**
 * Create the `subagent_fae` or `subagent_rook` tool bound to a fixed target role.
 */
export function createSpecializedDelegationTool(
  role: RestrictedRole,
  deps: DelegationDeps,
): ToolDefinition {
  const toolName = role === 'fae' ? 'subagent_fae' : 'subagent_rook'
  const roleLabel = role === 'fae'
    ? 'Fae (restricted implementer)'
    : 'Rook (restricted independent reviewer)'

  return defineTool({
    name: toolName,
    description: `Delegate a task to ${roleLabel} via official spawn with an explicit pre-turn tool and skill grant. Target preset is fixed to "${role}".`,
    parameters: {
      description: {
        type: 'string',
        required: true,
        description: 'Short label describing the delegated task.',
      },
      prompt: {
        type: 'string',
        required: true,
        description: 'Full task prompt for the child agent.',
      },
      name: {
        type: 'string',
        description: 'Optional agent name matching [a-z][a-z0-9-]*.',
      },
      provider: {
        type: 'string',
        description: 'Optional LLM provider (must be supplied together with model).',
      },
      model: {
        type: 'string',
        description: 'Optional LLM model id (must be supplied together with provider).',
      },
      reasoning_effort: {
        type: 'string',
        description: 'Optional reasoning effort (requires both provider and model).',
      },
      tools: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional exact additional tool names to grant for this task only.',
      },
      skills: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional exact additional skill names to grant for this task only.',
      },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    execute: async (args, exec) => {
      const parent = exec.agent
      if (!parent) {
        throw new Error(`${toolName} requires a live parent agent.`)
      }
      const callerCtx = parent.ctx
      const subagents = callerCtx.get('subagents')
      if (!subagents) {
        throw new Error(`${toolName}: subagents service is unavailable.`)
      }

      // Validate explicit model parameter pairing upfront.
      const hasProvider = args.provider !== undefined
      const hasModel = args.model !== undefined
      const hasEffort = args.reasoning_effort !== undefined
      if (hasProvider !== hasModel) {
        throw new Error('child LLM `provider` and `model` must be supplied together.')
      }
      if (hasEffort && (!hasProvider || !hasModel)) {
        throw new Error('child LLM `reasoning_effort` requires both `provider` and `model`; supply both or omit all three fields.')
      }

      // Validate explicit skill list (exact names only, no paths/wildcards).
      const requestedSkills = args.skills === undefined
        ? []
        : validateExactSkillList(args.skills, 'skills')
      const requestedTools = args.tools === undefined ? [] : args.tools

      const config = deps.getConfig()
      const baselineTools = role === 'fae' ? config.faeTools : config.rookTools
      const baselineSkills = role === 'fae' ? config.faeSkills : config.rookSkills

      // Strictly resolve baseline + explicit tools against live tools in the target role scope before spawning.
      const toolPlan = await resolveChildToolPlanForRole({
        ctx: callerCtx,
        role,
        baselineTools,
        requestedTools,
      })

      // Resolve model route (4-level priority implemented in Batch 5).
      const modelRes = deps.resolveChildModel
        ? await deps.resolveChildModel({
            ctx: callerCtx,
            role,
            parent,
            explicit: hasProvider
              ? {
                  provider: args.provider,
                  model: args.model,
                  reasoningEffort: args.reasoning_effort,
                }
              : undefined,
            signal: exec.signal,
          })
        : defaultPassThroughModel(hasProvider ? { provider: args.provider!, model: args.model!, reasoningEffort: args.reasoning_effort } : undefined)

      // Determine verified tree root, space root, and current official depth cap before reserving a grant.
      const root = subagents.rootOf(parent)
      const parentCwd = parent.session.header.cwd
      const spaceRoot = findSpaceRoot(parentCwd)
      const maxDepth = subagents.resolveMaxDepth()

      // Pre-reserve unique childId (never reuse a prior or failed id).
      const childId = `${role}-${randomUUID()}` as SessionId

      await deps.grants.createPreparing(childId, {
        role,
        parentId: parent.id,
        rootId: root.id,
        spaceRoot,
        tools: toolPlan.grants,
        ...(toolPlan.onDemandMcp.length > 0 ? { onDemandMcp: toolPlan.onDemandMcp } : {}),
        baseSkills: [...baselineSkills],
        initialSkills: [...requestedSkills],
        additionalSkills: [],
      })

      try {
        const activation = await subagents.startActivation({
          childId,
          provider: 'spawn',
          agentPreset: role,
          ...(maxDepth !== undefined ? { maxDepth } : {}),
          label: args.description,
          ...(args.name ? { name: args.name } : {}),
          prompt: [{ type: 'text', text: args.prompt }],
          parent,
          delivery: 'parent',
          signal: exec.signal,
          ...(parentCwd ? { cwd: parentCwd } : {}),
          ...(modelRes.agentOptions ? { agentOptions: modelRes.agentOptions } : {}),
        })

        // Verify grant actually promoted to active before reporting launch success.
        const grantAfter = deps.grants.get(childId)
        if (!grantAfter || grantAfter.state !== 'active') {
          await deps.grants.markFailed(childId, 'Child activation returned without an active grant.')
          throw new Error(`${toolName}: child "${childId}" did not complete grant activation.`)
        }

        return JSON.stringify({
          childId: activation.childId,
          name: activation.name,
          role,
          messageId: activation.messageId,
          grantedTools: grantAfter.tools.map(t => t.name),
          grantedSkills: effectiveSkillsOfGrant(grantAfter),
        })
      } catch (error) {
        const existing = deps.grants.get(childId)
        if (existing && existing.state === 'preparing') {
          await deps.grants.markFailed(
            childId,
            error instanceof Error ? error.message : String(error),
          )
        }
        throw error
      }
    },
  })
}

function defaultPassThroughModel(explicit: ModelRouteSelection | undefined): ModelResolutionResult {
  if (!explicit) return {}
  return {
    appliedRoute: explicit,
    agentOptions: {
      provider: explicit.provider,
      model: explicit.model,
      ...(explicit.reasoningEffort ? { reasoningEffort: explicit.reasoningEffort } : {}),
    } as AgentOptions,
  }
}

/**
 * Prepare explicitly granted on-demand MCP tools by invoking each server's
 * `load_tools` tool inside the child agent's scope BEFORE FilteredToolRegistry
 * seals the root. Runs for both initial startup and cold/restart resume using
 * the durable grant's `onDemandMcp` plan.
 */
async function prepareOnDemandMcpForChild(
  agent: Agent,
  plan: readonly OnDemandMcpGrant[] | undefined,
  signal: AbortSignal,
): Promise<void> {
  if (!plan || plan.length === 0) return

  const byServer = new Map<string, { loaderName: string; rawTools: Set<string> }>()
  for (const item of plan) {
    const entry = byServer.get(item.serverName) ?? { loaderName: item.loaderName, rawTools: new Set<string>() }
    entry.rawTools.add(item.rawToolName)
    byServer.set(item.serverName, entry)
  }

  const tools = agent.ctx.get('tools')
  if (!tools) {
    throw new Error('Cannot prepare on-demand MCP tools: ctx.tools service is unavailable on agent scope.')
  }

  const loaded = await Promise.allSettled(
    [...byServer].map(async ([serverName, req]) => {
      const res = await tools.execute({
        agent,
        signal,
        calls: [{
          id: `prepare-mcp-${serverName}-${randomUUID()}` as never,
          type: 'tool-call',
          name: req.loaderName,
          arguments: { tools: [...req.rawTools] },
        } as never],
      })
      const outcome = res.results[0]?.result
      if (!outcome || ('isError' in outcome && outcome.isError)) {
        const detail = outcome && 'content' in outcome && Array.isArray(outcome.content)
          ? outcome.content.map(c => ('text' in c && typeof c.text === 'string' ? c.text : '')).filter(Boolean).join('; ')
          : ''
        throw new Error(
          `Failed to prepare on-demand MCP tools from server "${serverName}"${detail ? `: ${detail}` : '.'}`,
        )
      }
    }),
  )
  const failed = loaded.find((item): item is PromiseRejectedResult => item.status === 'rejected')
  if (failed) {
    throw failed.reason instanceof Error ? failed.reason : new Error(String(failed.reason))
  }

  // Verify each granted public name actually registered for this Agent before sealing.
  const visibleNames = new Set(tools.getAll(agent).map(t => t.name))
  const missingPublic = plan
    .filter(item => !visibleNames.has(item.publicName))
    .map(item => item.publicName)
  if (missingPublic.length > 0) {
    throw new Error(
      `On-demand MCP preparation did not register authorized tool(s) for child "${agent.id}": ${missingPublic.join(', ')}.`,
    )
  }
}

/**
 * Validate a grant record against the live agent context during `agent/created`.
 */
function verifyGrantIdentity(
  agent: Agent,
  role: RestrictedRole,
  source: string,
  grant: AgentGrantRecord | undefined,
): asserts grant is AgentGrantRecord {
  if (!grant) {
    throw new Error(
      `Refusing to start restricted "${role}" session "${agent.id}": missing durable grant record in wopal_agent_grants.`,
    )
  }
  if (grant.role !== role) {
    throw new Error(
      `Grant role mismatch for "${agent.id}": grant="${grant.role}", preset="${role}".`,
    )
  }
  if (source === 'resume') {
    if (grant.state !== 'active') {
      throw new Error(
        `Refusing to resume "${agent.id}": grant state is "${grant.state}", expected "active".`,
      )
    }
  } else {
    if (grant.state !== 'preparing') {
      throw new Error(
        `Refusing to start "${agent.id}": grant state is "${grant.state}", expected "preparing".`,
      )
    }
  }

  // Space containment check on resume/start.
  const childCwd = agent.session.header.cwd
  if (grant.spaceRoot !== null && childCwd && !isPathInside(grant.spaceRoot, childCwd)) {
    throw new Error(
      `Space mismatch for restricted session "${agent.id}": cwd "${childCwd}" is outside granted space "${grant.spaceRoot}".`,
    )
  }
}

/**
 * Install the serial `agent/created` gate on the host context so every Fae/Rook
 * child session applies its frozen durable grant BEFORE its first model request.
 */
export function registerGrantEnforcementLifecycle(
  ctx: Context,
  deps: DelegationDeps,
): () => void {
  const activeDisposers = new Map<string, () => void>()

  const offCreated = ctx.on('agent/created', async ({ agent, source, signal }) => {
    const presetId = resolveAgentPresetId(ctx, agent)
    if (!isRestrictedRole(presetId)) return

    const childId = agent.id
    try {
      const grant = deps.grants.get(childId)
      verifyGrantIdentity(agent, presetId, source, grant)

      // Prepare granted on-demand MCP tools BEFORE sealing the root on BOTH startup and resume.
      await prepareOnDemandMcpForChild(agent, grant.onDemandMcp, signal ?? new AbortController().signal)

      // Bind skill allowlist & verified space root into the isolated SpaceSkillProvider bridge.
      setSkillGrantBinding(childId, {
        role: presetId,
        spaceRoot: grant.spaceRoot,
        allowedSkills: new Set(effectiveSkillsOfGrant(grant)),
      })

      // Seal tools + guard + system-prompt/assemble on the agent's own scope.
      const disposeIsolation = installRestrictedAgentIsolation(agent.ctx, grant.tools)
      activeDisposers.set(childId, disposeIsolation)

      // Persist `active` state before releasing the agent to its first turn.
      if (source !== 'resume') {
        await deps.grants.activate(childId, presetId)
      }
    } catch (error) {
      removeSkillGrantBinding(childId)
      activeDisposers.get(childId)?.()
      activeDisposers.delete(childId)
      if (source !== 'resume') {
        await deps.grants.markFailed(
          childId,
          error instanceof Error ? error.message : String(error),
        )
      }
      throw error
    }
  }, { global: true })

  // Agent disposal cleans in-memory hooks ONLY — never deletes durable grant records.
  const offDisposed = ctx.on('agent/disposed', ({ agent }) => {
    removeSkillGrantBinding(agent.id)
    activeDisposers.get(agent.id)?.()
    activeDisposers.delete(agent.id)
  }, { global: true })

  return () => {
    offCreated()
    offDisposed()
    for (const dispose of activeDisposers.values()) {
      dispose()
    }
    activeDisposers.clear()
  }
}

export { isSameModelRoute }
