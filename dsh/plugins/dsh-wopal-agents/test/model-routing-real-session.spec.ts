/**
 * Real-entry contract tests for Wopal default model routing (AC-7 / B-04).
 *
 * These tests mount the real DSH runtime (AgentLoop, real Session + official
 * `modelSelection` projection from `ctx.sessionProjections`) and capture the
 * actual first model request through a local in-process LlmAdapter. No paid
 * model or network request is made; the adapter is a test double that records
 * `GenerateOptions.provider/model` and returns a scripted text stream.
 */
import { Context, type Plugin } from '@deepseek-ai/cordis'
import LlmRuntime, {
  LlmAdapter,
  LlmError,
  createUserMessage,
  type GenerateOptions,
  type ReasoningEffortId,
  type StreamChunk,
} from '@deepseek-ai/dsh-llm'
import SessionStore from '@deepseek-ai/dsh-session-store'
import PersistedSessionDataService from '@deepseek-ai/dsh-session-data-persisted'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import * as NativeToolRegistry from '@deepseek-ai/dsh-tool-registry-native'
import AgentRegistry, { type Agent, type AgentHandle } from '@deepseek-ai/dsh-agent'
import AgentLoop from '@deepseek-ai/dsh-agent-loop'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { SessionId } from '@deepseek-ai/dsh-session'
import { describe, expect, it } from 'vitest'
import { buildDefaultConfig, type ModelRouteSelection, type ResolvedWopalAgentsConfig } from '../src/shared/contract.js'
import { registerWopalDefaultModelHook, resolveRestrictedChildModel } from '../src/host/model-routing.js'

const PROVIDER = 'wopal-free'
const MODELS = ['profile-default', 'wopal-default', 'explicit', 'used', 'forked', 'other'] as const

/** Local adapter that records each real loop request without touching a paid provider. */
class CaptureAdapter extends LlmAdapter {
  readonly requests: ModelRouteSelection[] = []
  models: string[] = [...MODELS]

  override async listModels(provider: string) {
    return this.models.map(id => ({ provider, id, name: id }))
  }

  override async resolveModel(provider: string, model: string) {
    if (!this.models.includes(model)) throw new LlmError(`Unknown model: ${model}`, 'UNKNOWN_MODEL')
    return {
      provider, id: model, name: model,
      reasoning: { efforts: ['xhigh', 'max'].map(id => ({ id: brandString<ReasoningEffortId>(id), name: id })) },
    }
  }

  override async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    this.requests.push({
      provider: options.provider, model: options.model,
      ...(options.reasoningEffort === undefined ? {} : { reasoningEffort: options.reasoningEffort }),
    })
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text: 'ok' }
    yield { type: 'block-end', index: 0, block: { type: 'text', text: 'ok' } }
    yield { type: 'usage', usage: { inputTokens: 1, outputTokens: 1 } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
}

interface RealRuntime {
  readonly ctx: Context
  readonly adapter: CaptureAdapter
}

async function createRealRuntime(): Promise<RealRuntime> {
  const ctx = new Context()
  await ctx.plugin(LlmRuntime)
  await ctx.plugin(SessionStore)
  await ctx.plugin(PersistedSessionDataService)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  await ctx.plugin(NativeToolRegistry as unknown as Plugin)
  await ctx.plugin(AgentRegistry)
  await ctx.plugin(AgentLoop, {})
  const adapter = new CaptureAdapter()
  ctx.llm.registerAdapter([PROVIDER], adapter)
  return { ctx, adapter }
}

function userMessage(text: string) {
  return createUserMessage({ content: [{ type: 'text', text }], source: { kind: 'user' } })
}

function wopalConfig(wopalModel: ModelRouteSelection | null): ResolvedWopalAgentsConfig {
  return {
    ...buildDefaultConfig('darwin'),
    wopalModel,
  }
}

async function createWopalAgent(ctx: Context, id: string): Promise<AgentHandle> {
  return ctx.agents.create({
    sessionId: brandString<SessionId>(id),
    agentOptions: { provider: PROVIDER, model: 'profile-default' },
    meta: { agentPreset: 'wopal' },
  })
}

async function runTurn(agent: Agent, text: string): Promise<void> {
  agent.followup(userMessage(text))
  await agent.whenIdle()
}

describe('Wopal default model on a real Session + official modelSelection projection (B-04)', () => {
  it('uses the configured route and max effort when the model appears after host startup', async () => {
    const { ctx, adapter } = await createRealRuntime()
    try {
      adapter.models = ['profile-default']
      const route = { provider: PROVIDER, model: 'wopal-default', reasoningEffort: 'max' }
      registerWopalDefaultModelHook(ctx, { getConfig: () => wopalConfig(route) })
      // The live provider changes independently of plugin configuration.
      adapter.models.push('wopal-default')
      ctx.emit('llm/models-updated', PROVIDER)
      const handle = await createWopalAgent(ctx, 'late-model')
      await runTurn(handle.agent, 'hello')
      expect(adapter.requests).toEqual([route])
      expect(handle.agent.session.requestHeader()?.config).toMatchObject(route)
      expect(ctx.sessionProjections.getProjections(handle.agent.session, ['modelSelection']).values.modelSelection)
        .toEqual({ lastUsed: route, next: route })
    } finally {
      await ctx.fiber.dispose()
    }
  })

  it('replaces the profile effort with max even when provider and model are unchanged', async () => {
    const { ctx, adapter } = await createRealRuntime()
    try {
      const route = { provider: PROVIDER, model: 'wopal-default', reasoningEffort: 'max' }
      registerWopalDefaultModelHook(ctx, { getConfig: () => wopalConfig(route) })
      const handle = await ctx.agents.create({
        sessionId: brandString<SessionId>('same-model-different-effort'),
        agentOptions: {
          provider: PROVIDER, model: route.model,
          reasoningEffort: brandString<ReasoningEffortId>('xhigh'),
        },
        meta: { agentPreset: 'wopal' },
      })
      await runTurn(handle.agent, 'hello')
      expect(adapter.requests).toEqual([route])
      expect(handle.agent.session.requestHeader()?.config).toMatchObject(route)
    } finally {
      await ctx.fiber.dispose()
    }
  })

  it.each([
    { model: 'missing', reasoningEffort: 'max', error: 'UNKNOWN_MODEL' },
    { model: 'wopal-default', reasoningEffort: 'unsupported', error: 'UNSUPPORTED_REASONING_EFFORT' },
  ])('does not fall back when the configured route is rejected: $error', async ({ model, reasoningEffort, error }) => {
    const { ctx, adapter } = await createRealRuntime()
    try {
      const route = { provider: PROVIDER, model, reasoningEffort }
      registerWopalDefaultModelHook(ctx, { getConfig: () => wopalConfig(route) })
      const handle = await createWopalAgent(ctx, 'invalid-route')
      const errors: unknown[] = []
      ctx.on('agent/error', ({ agent, error }) => {
        if (agent === handle.agent) errors.push(error)
      }, { global: true })
      await runTurn(handle.agent, 'hello')
      expect(adapter.requests).toEqual([])
      expect(errors).toContainEqual(expect.objectContaining({ code: error }))
      expect(handle.agent.session.snapshotEvents().filter(event => event.type === 'model/selection'))
        .toEqual([expect.objectContaining({ data: route })])
    } finally {
      await ctx.fiber.dispose()
    }
  })

  it('preflights Fae/Rook routes against the current adapter, including effort, before spawning', async () => {
    const { ctx, adapter } = await createRealRuntime()
    try {
      adapter.models = ['profile-default']
      const parent = await createWopalAgent(ctx, 'delegating-wopal')
      const route = { provider: PROVIDER, model: 'wopal-default', reasoningEffort: 'max' }
      const config = { ...wopalConfig(null), faeModel: route, rookModel: route }
      const resolve = (role: 'fae' | 'rook', configOverride = config) => resolveRestrictedChildModel({
        ctx, role, parent: parent.agent, config: configOverride,
      })
      // The provider can change independently of any Wopal configuration update.
      await expect(resolve('fae')).rejects.toMatchObject({ code: 'UNKNOWN_MODEL' })
      adapter.models.push(route.model)
      ctx.emit('llm/models-updated', PROVIDER)
      // No official allowlist service is installed in this fixture. Its absence
      // must not authorize an explicit model different from the parent's.
      await expect(resolveRestrictedChildModel({
        ctx, role: 'fae', parent: parent.agent, config, explicit: route,
      })).rejects.toMatchObject({ code: 'MODEL_ROUTE_NOT_ALLOWED' })
      for (const role of ['fae', 'rook'] as const) {
        await expect(resolve(role)).resolves.toEqual({ appliedRoute: route, agentOptions: route })
      }
      await expect(resolve('rook', { ...config, rookModel: { ...route, reasoningEffort: 'unsupported' } }))
        .rejects.toMatchObject({ code: 'UNSUPPORTED_REASONING_EFFORT' })
      adapter.models = ['profile-default']
      await expect(resolve('rook')).rejects.toMatchObject({ code: 'UNKNOWN_MODEL' })
      expect(adapter.requests).toEqual([])
    } finally {
      await ctx.fiber.dispose()
    }
  })

  it('applies wopalModel on the first claim of a blank session with no recorded selection', async () => {
    const { ctx, adapter } = await createRealRuntime()
    try {
      registerWopalDefaultModelHook(ctx, {
        getConfig: () => wopalConfig({ provider: PROVIDER, model: 'wopal-default' }),
      })
      const handle = await createWopalAgent(ctx, 'blank-wopal')

      // The locked DSH Session has no ad-hoc projection members; selection lives in ctx.sessionProjections.
      expect((handle.agent.session as unknown as { projectionState?: unknown }).projectionState).toBeUndefined()

      await runTurn(handle.agent, 'hello')

      expect(adapter.requests).toEqual([{ provider: PROVIDER, model: 'wopal-default' }])
      expect(ctx.sessionProjections.getProjections(handle.agent.session, ['modelSelection']).values.modelSelection)
        .toEqual({
          lastUsed: { provider: PROVIDER, model: 'wopal-default' },
          next: { provider: PROVIDER, model: 'wopal-default' },
        })
    } finally {
      await ctx.fiber.dispose()
    }
  })

  it('keeps a pre-sent explicit model selection instead of overwriting it with wopalModel', async () => {
    const { ctx, adapter } = await createRealRuntime()
    try {
      registerWopalDefaultModelHook(ctx, {
        getConfig: () => wopalConfig({ provider: PROVIDER, model: 'wopal-default' }),
      })
      const handle = await createWopalAgent(ctx, 'explicit-wopal')

      // Mirrors the official Web path: the user picks a model before the first message.
      handle.agent.model.select({ provider: PROVIDER, model: 'explicit' })
      expect(ctx.sessionProjections.getProjections(handle.agent.session, ['modelSelection']).values.modelSelection)
        .toEqual({ lastUsed: null, next: { provider: PROVIDER, model: 'explicit' } })

      await runTurn(handle.agent, 'hello')

      expect(adapter.requests).toEqual([{ provider: PROVIDER, model: 'explicit' }])
      expect(handle.agent.session.snapshotEvents().filter(event => event.type === 'model/selection'))
        .toHaveLength(1)
    } finally {
      await ctx.fiber.dispose()
    }
  })

  it('does not overwrite an already-used model route on a later claim', async () => {
    const { ctx, adapter } = await createRealRuntime()
    try {
      let cfg = wopalConfig(null)
      registerWopalDefaultModelHook(ctx, { getConfig: () => cfg })
      const handle = await createWopalAgent(ctx, 'used-wopal')

      handle.agent.model.select({ provider: PROVIDER, model: 'used' })
      await runTurn(handle.agent, 'first')
      expect(adapter.requests.at(-1)).toEqual({ provider: PROVIDER, model: 'used' })
      expect(ctx.sessionProjections.getProjections(handle.agent.session, ['modelSelection']).values.modelSelection)
        .toEqual({ lastUsed: { provider: PROVIDER, model: 'used' }, next: { provider: PROVIDER, model: 'used' } })

      // A later preference change must not replace a route the session already used.
      cfg = wopalConfig({ provider: PROVIDER, model: 'other' })
      await runTurn(handle.agent, 'second')
      expect(adapter.requests.at(-1)).toEqual({ provider: PROVIDER, model: 'used' })
    } finally {
      await ctx.fiber.dispose()
    }
  })

  it('keeps the model inherited from a fork seed instead of applying wopalModel', async () => {
    const { ctx, adapter } = await createRealRuntime()
    try {
      registerWopalDefaultModelHook(ctx, {
        getConfig: () => wopalConfig({ provider: PROVIDER, model: 'wopal-default' }),
      })
      const parent = await createWopalAgent(ctx, 'fork-parent')
      parent.agent.model.select({ provider: PROVIDER, model: 'forked' })
      await runTurn(parent.agent, 'hello')
      expect(adapter.requests.at(-1)).toEqual({ provider: PROVIDER, model: 'forked' })

      // Mirror the official fork seed: inherit the parent's completed log prefix.
      const parentEvents = parent.agent.session.snapshotEvents()
      const forkAt = parentEvents.findLast(event => event.type === 'turn/end')!.seq
      const inheritedEventCount = forkAt + 1
      const child = await ctx.agents.create({
        sessionId: brandString<SessionId>('fork-child'),
        agentOptions: { provider: PROVIDER, model: 'profile-default' },
        meta: { isSeeded: true, agentPreset: 'wopal' },
        seed: parentEvents.slice(0, inheritedEventCount),
        inheritedEventCount,
        parentSource: { sessionId: parent.agent.session.id, endSeq: inheritedEventCount },
      })
      expect(ctx.sessionProjections.getProjections(child.agent.session, ['modelSelection']).values.modelSelection)
        .toEqual({ lastUsed: { provider: PROVIDER, model: 'forked' }, next: { provider: PROVIDER, model: 'forked' } })

      await runTurn(child.agent, 'continue')
      expect(adapter.requests.at(-1)).toEqual({ provider: PROVIDER, model: 'forked' })
    } finally {
      await ctx.fiber.dispose()
    }
  })
})
