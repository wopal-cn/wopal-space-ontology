import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { createScope } from '@deepseek-ai/dsh-scope'
import { describe, expect, it, vi } from 'vitest'
import { buildDefaultConfig, type ResolvedWopalAgentsConfig } from '../src/shared/contract.js'
import {
  ModelRoutingError,
  registerWopalDefaultModelHook,
  resolveRestrictedChildModel,
} from '../src/host/model-routing.js'
import { composeRolePresetDefinition } from '../src/host/preset-loader.js'
import type { Agent } from '@deepseek-ai/dsh-agent'

const packageRoot = join(import.meta.dirname, '..')

/** Per-session `modelSelection` projection value served by the mock `sessionProjections`. */
interface ModelSelectionView {
  lastUsed: { provider: string; model: string } | null
  next: { provider: string; model: string } | null
}

const mockSelectionViews = new WeakMap<object, ModelSelectionView>()

function makeMockCtx(options: {
  providers: Array<{ id: string; models: string[] }>
  officialDefault?: { provider: string; model: string; reasoningEffort?: string }
  allowedRoutes?: Array<{ provider: string; model: string }> | undefined
  presetMap?: WeakMap<object, string>
}): Context {
  const ctx = new Context()
  ctx.provide('llm' as never, {
    resolveCallConfig: async (route: { provider: string; model: string; reasoningEffort?: string }) => {
      if (!options.providers.some(p => p.id === route.provider && p.models.includes(route.model))) {
        throw new Error(`Unknown model: ${route.provider}/${route.model}`)
      }
      return route
    },
  } as never)
  ctx.provide('subagentModelSelection' as never, {
    defaultRoute: () => options.officialDefault,
    allowedRoutes: () => options.allowedRoutes,
  } as never)
  ctx.provide('agentPresets' as never, {
    composedPreset: (agentCtx: Context) => (agentCtx as unknown as { __preset?: string }).__preset,
  } as never)
  ctx.provide('sessionProjections' as never, {
    getProjections: (session: object, keys?: readonly string[]) => {
      if (keys !== undefined && !keys.includes('modelSelection')) {
        return { asOfSeq: -1, values: {}, meta: {} }
      }
      const view = mockSelectionViews.get(session) ?? { lastUsed: null, next: null }
      return {
        asOfSeq: -1,
        values: { modelSelection: view },
        meta: { modelSelection: { seq: -1, stateVersion: 3, registered: true, error: false } },
      }
    },
  } as never)
  return ctx
}

function makeFakeAgent(ctx: Context, preset: string, opts?: {
  current?: { provider: string; model: string; reasoningEffort?: string }
  lastUsed?: { provider: string; model: string } | null
  pending?: { provider: string; model: string } | null
  requestHeader?: { config?: { provider?: string; model?: string } }
}) {
  const state: ModelSelectionView = {
    lastUsed: opts?.lastUsed ?? null,
    next: opts?.pending ?? null,
  }
  const select = vi.fn((sel: { provider: string; model: string; reasoningEffort?: string }) => {
    state.next = { provider: sel.provider, model: sel.model }
  })
  const key = { id: `agent-${preset}-${Math.random().toString(36).slice(2, 6)}` }
  const scope = createScope(ctx, key)
  ;(scope.ctx as unknown as { __preset?: string }).__preset = preset
  const session = {
    id: key.id,
    header: { version: 4, id: key.id, createdAt: 0, isSeeded: false, agentPreset: preset },
    requestHeader: () => opts?.requestHeader,
  }
  mockSelectionViews.set(session, state)
  const agent = {
    id: key.id,
    ctx: scope.ctx,
    model: {
      current: () => opts?.current,
      select,
    },
    session,
  } as unknown as Agent
  return { agent, select, state, dispose: () => scope.dispose() }
}

describe('Model Routing Contract (AC-7)', () => {
  it('applies wopalModel only on first claim of a blank wopal session without overwriting explicit or switched sessions', async () => {
    const ctx = makeMockCtx({
      providers: [{ id: 'wopal-free', models: ['deepseek-v4.1-flash-free', 'qwen-3.8-flash-free'] }],
    })

    let cfg: ResolvedWopalAgentsConfig = {
      ...buildDefaultConfig('darwin'),
      wopalModel: { provider: 'wopal-free', model: 'deepseek-v4.1-flash-free', reasoningEffort: 'medium' },
    }
    const dispose = registerWopalDefaultModelHook(ctx, { getConfig: () => cfg })

    // 1. Blank wopal session gets role default on first claim.
    const a1 = makeFakeAgent(ctx, 'wopal')
    ctx.emit('agent/inbox/claimed', { agent: a1.agent, message: {} as never, turn: 1 })
    expect(a1.select).toHaveBeenCalledTimes(1)
    expect(a1.select).toHaveBeenCalledWith({
      provider: 'wopal-free',
      model: 'deepseek-v4.1-flash-free',
      reasoningEffort: 'medium',
    })

    // 2. Subsequent claim or preference change never overwrites already-selected model.
    cfg = { ...cfg, wopalModel: { provider: 'wopal-free', model: 'qwen-3.8-flash-free' } }
    ctx.emit('agent/inbox/claimed', { agent: a1.agent, message: {} as never, turn: 2 })
    expect(a1.select).toHaveBeenCalledTimes(1)

    // 3. Explicit user choice stays untouched.
    const a2 = makeFakeAgent(ctx, 'wopal', {
      pending: { provider: 'wopal-free', model: 'deepseek-v4.1-flash-free' },
    })
    ctx.emit('agent/inbox/claimed', { agent: a2.agent, message: {} as never, turn: 1 })
    expect(a2.select).not.toHaveBeenCalled()

    // 4. Switching away from wopal to another preset before first input leaves NO wopal default.
    const a3 = makeFakeAgent(ctx, 'standard')
    ctx.emit('agent/inbox/claimed', { agent: a3.agent, message: {} as never, turn: 1 })
    expect(a3.select).not.toHaveBeenCalled()

    // Invalid configured routes are tested through real request preparation
    // (model-routing-real-session.spec.ts), not a throwing notification mock.

    dispose()
    await Promise.all([a1.dispose(), a2.dispose(), a3.dispose()])
  })

  it('enforces the exact 4-level priority and official authorization for Fae/Rook delegation', async () => {
    const ctx = makeMockCtx({
      providers: [{ id: 'p1', models: ['explicit-ok', 'explicit-denied', 'role-default', 'official-default', 'parent-model'] }],
      officialDefault: { provider: 'p1', model: 'official-default' },
      allowedRoutes: [{ provider: 'p1', model: 'explicit-ok' }],
    })
    const parent = makeFakeAgent(ctx, 'wopal', { current: { provider: 'p1', model: 'parent-model' } })

    const baseCfg = buildDefaultConfig('darwin')

    // Level 1: explicit allowed wins over role default, official default, and parent.
    const r1 = await resolveRestrictedChildModel({
      ctx,
      role: 'fae',
      parent: parent.agent,
      config: { ...baseCfg, faeModel: { provider: 'p1', model: 'role-default' } },
      explicit: { provider: 'p1', model: 'explicit-ok' },
    })
    expect(r1.appliedRoute?.model).toBe('explicit-ok')

    // Level 1 negative: explicit route denied by official subagentModelSelection fails closed.
    await expect(resolveRestrictedChildModel({
      ctx,
      role: 'fae',
      parent: parent.agent,
      config: baseCfg,
      explicit: { provider: 'p1', model: 'explicit-denied' },
    })).rejects.toThrow(ModelRoutingError)

    // Level 2: role default beats official default.
    const r2 = await resolveRestrictedChildModel({
      ctx,
      role: 'rook',
      parent: parent.agent,
      config: { ...baseCfg, rookModel: { provider: 'p1', model: 'role-default' } },
    })
    expect(r2.appliedRoute?.model).toBe('role-default')

    // Level 2 negative: unavailable role default throws explicitly.
    await expect(resolveRestrictedChildModel({
      ctx,
      role: 'rook',
      parent: parent.agent,
      config: { ...baseCfg, rookModel: { provider: 'p1', model: 'missing-model' } },
    })).rejects.toThrow(/missing-model/)

    // Level 3: official subagentModelSelection.defaultRoute() beats parent model.
    const r3 = await resolveRestrictedChildModel({
      ctx,
      role: 'fae',
      parent: parent.agent,
      config: baseCfg,
    })
    expect(r3.appliedRoute?.model).toBe('official-default')

    // Level 4: falls back to parent model when neither role default nor official default is set.
    const ctxNoDefault = makeMockCtx({
      providers: [{ id: 'p1', models: ['parent-model', 'other'] }],
      officialDefault: undefined,
      allowedRoutes: undefined,
    })
    const r4 = await resolveRestrictedChildModel({
      ctx: ctxNoDefault,
      role: 'fae',
      parent: parent.agent,
      config: baseCfg,
    })
    expect(r4.appliedRoute?.model).toBe('parent-model')

    // When model selection is disabled, explicit model != parent route is refused.
    await expect(resolveRestrictedChildModel({
      ctx: ctxNoDefault,
      role: 'fae',
      parent: parent.agent,
      config: baseCfg,
      explicit: { provider: 'p1', model: 'other' },
    })).rejects.toThrow(/limited to the parent route/)

    await parent.dispose()
  })
})

describe('Experimental Workflow Toggles & Compaction Pairing', () => {
  const getDelegationIds = (cfg: ResolvedWopalAgentsConfig): string[] => {
    const def = composeRolePresetDefinition(packageRoot, 'wopal', cfg)
    const grp = (def.plugins as Array<{ id?: string; config?: Array<{ id?: string }> }>)
      .find(row => row.id === 'delegation')!
    return grp.config!.map(row => row.id!)
  }

  it('cycles through all 5 toggle states cleanly without affecting Fae/Rook', () => {
    const base = buildDefaultConfig('darwin')

    // 1. Default both off -> no workflow-ptc, no tool-ralph, no tool-workflow.
    const s1 = getDelegationIds({ ...base, ralphEnabled: false, workflowEnabled: false })
    expect(s1).not.toContain('workflow-ptc')
    expect(s1).not.toContain('tool-ralph')
    expect(s1).not.toContain('tool-workflow')

    // 2. Ralph only -> workflow-ptc + tool-ralph.
    const s2 = getDelegationIds({ ...base, ralphEnabled: true, workflowEnabled: false })
    expect(s2).toContain('workflow-ptc')
    expect(s2).toContain('tool-ralph')
    expect(s2).not.toContain('tool-workflow')

    // 3. Both on -> workflow-ptc + tool-ralph + tool-workflow.
    const s3 = getDelegationIds({ ...base, ralphEnabled: true, workflowEnabled: true })
    expect(s3).toContain('workflow-ptc')
    expect(s3).toContain('tool-ralph')
    expect(s3).toContain('tool-workflow')

    // 4. Workflow only -> workflow-ptc + tool-workflow.
    const s4 = getDelegationIds({ ...base, ralphEnabled: false, workflowEnabled: true })
    expect(s4).toContain('workflow-ptc')
    expect(s4).toContain('tool-workflow')
    expect(s4).not.toContain('tool-ralph')

    // 5. Both off again -> workflow-ptc removed cleanly.
    const s5 = getDelegationIds({ ...base, ralphEnabled: false, workflowEnabled: false })
    expect(s5).not.toContain('workflow-ptc')
    expect(s5).not.toContain('tool-ralph')
    expect(s5).not.toContain('tool-workflow')

    // Fae/Rook never gain workflow engines even when both switches are true.
    for (const role of ['fae', 'rook'] as const) {
      const def = composeRolePresetDefinition(packageRoot, role, {
        ...base,
        ralphEnabled: true,
        workflowEnabled: true,
      })
      const ids = (def.plugins as Array<{ id?: string }>).map(row => row.id)
      expect(ids).not.toContain('delegation')
      expect(ids).not.toContain('workflow-ptc')
      expect(ids).not.toContain('tool-ralph')
      expect(ids).not.toContain('tool-workflow')
    }
  })

  it('pairs compactionModel into compaction-basic or leaves both unset when null', () => {
    const base = buildDefaultConfig('darwin')
    const getBasicConfig = (cfg: ResolvedWopalAgentsConfig) => {
      const def = composeRolePresetDefinition(packageRoot, 'wopal', cfg)
      const grp = (def.plugins as Array<{ id?: string; config?: Array<{ id?: string; config?: unknown }> }>)
        .find(row => row.id === 'compaction')!
      return grp.config!.find(row => row.id === 'compaction-basic')!.config
    }

    expect(getBasicConfig({ ...base, compactionModel: null })).toBeUndefined()
    expect(getBasicConfig({
      ...base,
      compactionModel: { provider: 'wopal-free', model: 'qwen-3.8-flash-free' },
    })).toEqual({
      summarizationProvider: 'wopal-free',
      summarizationModel: 'qwen-3.8-flash-free',
    })
  })
})
