import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context, type Plugin } from '@deepseek-ai/cordis'
import StoragePlugin from '@deepseek-ai/dsh-storage'
import * as StorageJsonPlugin from '@deepseek-ai/dsh-storage-json'
import * as StorageDomainPlugin from '@deepseek-ai/dsh-storage-domain'
import ToolsPlugin from '@deepseek-ai/dsh-tools'
import * as NativeToolRegistryPlugin from '@deepseek-ai/dsh-tool-registry-native'
import SkillPlugin from '@deepseek-ai/dsh-skill'
import SystemPromptPlugin from '@deepseek-ai/dsh-system-prompt'
import { createScope, scopeOf } from '@deepseek-ai/dsh-scope'
import { defineTool, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import { createRequire } from 'node:module'
import { dirname, join as pathJoin } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_FAE_SKILLS,
  DEFAULT_ROOK_SKILLS,
  defaultFaeTools,
  defaultRookTools,
} from '../src/shared/contract.js'
import {
  GrantStoreError,
  WopalAgentGrantsStore,
  effectiveSkillsOfGrant,
} from '../src/host/grants-store.js'
import {
  createSpaceSkillProvider,
  findSpaceRoot,
  invalidateRoleSkillProviders,
  resetSkillGrantBridge,
  setSkillGrantBinding,
  trackSkillProviderControl,
  updateSkillGrantBinding,
} from '../src/host/space-skills.js'
import {
  FilteredToolRegistry,
  installRestrictedAgentIsolation,
} from '../src/host/tool-isolation.js'
import {
  CapabilityResolutionError,
  buildCapabilitiesReport,
  buildCapabilitiesReportForRole,
  resolveChildToolPlan,
  resolveChildToolPlanForRole,
} from '../src/host/capability-registry.js'
import * as PtcRegistryPlugin from '../src/host/ptc-registry-plugin.js'
import {
  composeRolePresetDefinition,
  loadRolePresetTemplate,
} from '../src/host/preset-loader.js'
import {
  createSpecializedDelegationTool,
  registerGrantEnforcementLifecycle,
} from '../src/host/delegation.js'
import { createManagementTool } from '../src/host/management-tool.js'
import { WopalAgentsConfigService } from '../src/host/config-service.js'
import type { Agent } from '@deepseek-ai/dsh-agent'

const tempDirs: string[] = []
const packageRoot = join(import.meta.dirname, '..')

const officialPublicToolName: (serverName: string, rawName: string) => string = (() => {
  const req = createRequire(import.meta.url)
  const pkgJson = req.resolve('@deepseek-ai/dsh-mcp-client/package.json')
  return (req(pathJoin(dirname(pkgJson), 'lib', 'types', 'tools.js')) as {
    publicToolName: (s: string, r: string) => string
  }).publicToolName
})()

function makeTempDir(prefix = 'dsh-wopal-int-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function makeSpaceSkill(spaceRoot: string, name: string, description: string, body: string): void {
  const dir = join(spaceRoot, '.wopal', 'skills', name)
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, 'SKILL.md'),
    `---\nname: ${name}\ndescription: ${description}\n---\n\n${body}\n`,
  )
}

function makeTool(name: string, fn?: () => string): ToolDefinition {
  return defineTool({
    name,
    description: `Test tool ${name}`,
    parameters: {},
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    execute: async () => fn ? fn() : `ok:${name}`,
  })
}

async function createHostRuntime(storageRoot: string): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(StoragePlugin as unknown as Plugin)
  await ctx.plugin(StorageJsonPlugin as unknown as Plugin, { root: storageRoot })
  await ctx.plugin(StorageDomainPlugin as unknown as Plugin, { backend: 'json' })
  // Minimal sessionProjections stub so real SystemPrompt + ToolsService + NativeToolRegistry mount.
  ctx.provide('sessionProjections' as never, {
    register: async () => ({ stateOf: () => undefined, dispose: () => {} }),
  } as never)
  await ctx.plugin(SystemPromptPlugin as unknown as Plugin, { includeHarnessIdentity: false })
  await ctx.plugin(ToolsPlugin as unknown as Plugin)
  await ctx.plugin(NativeToolRegistryPlugin as unknown as Plugin)
  await ctx.plugin(SkillPlugin as unknown as Plugin)
  await new Promise(resolve => setTimeout(resolve, 25))
  return ctx
}

afterEach(() => {
  resetSkillGrantBridge()
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('Preset Loader (static templates + dynamic composition)', () => {
  it('loads all three role templates cleanly and keeps workflow engines off by default', () => {
    const wopalBase = loadRolePresetTemplate(packageRoot, 'wopal')
    const faeBase = loadRolePresetTemplate(packageRoot, 'fae')
    const rookBase = loadRolePresetTemplate(packageRoot, 'rook')

    expect(wopalBase.id).toBe('wopal')
    expect(faeBase.id).toBe('fae')
    expect(rookBase.id).toBe('rook')

    const defaults = new WopalAgentsConfigService({}).getDefaults()
    const wopalDef = composeRolePresetDefinition(packageRoot, 'wopal', defaults)
    const delegation = (wopalDef.plugins as Array<{ id?: string; config?: Array<{ id?: string; name?: string }> }>)
      .find(row => row.id === 'delegation')!
    const ids = delegation.config!.map(row => row.id)

    expect(ids).toContain('tool-subagent-fork')
    expect(ids).toContain('orchestrator-tools')
    expect(ids).not.toContain('tool-subagent')
    expect(ids).not.toContain('tool-subagent-codex')
    expect(ids).not.toContain('tool-subagent-claude-code')
    expect(ids).not.toContain('workflow-ptc')
    expect(ids).not.toContain('tool-ralph')
    expect(ids).not.toContain('tool-workflow')

    // Restricted roles never include workflow, delegation, or PTC root.
    for (const restricted of [faeBase, rookBase]) {
      const rIds = (restricted.plugins as Array<{ id?: string }>).map(row => row.id)
      expect(rIds).not.toContain('delegation')
      expect(rIds).not.toContain('tool-registry-ptc')
      expect(rIds).not.toContain('tool-plugin-manager')
    }
    // Rook keeps applyPatch provider enabled so apply_patch can be task-granted while absent from default baseline.
    expect(defaultFaeTools('darwin')).toContain('apply_patch')
    expect(defaultRookTools('darwin')).not.toContain('apply_patch')
    expect(DEFAULT_FAE_SKILLS).not.toContain('agents-collab')
    expect(DEFAULT_ROOK_SKILLS).not.toContain('agents-collab')
  })
})

describe('Tool Isolation & Capability Resolution (AC-3)', () => {
  it('enforces exact allowlist across get, getAll, execute, late registrations, plugin overrides, third-party tools, and system-prompt/assemble', async () => {
    const storageDir = makeTempDir('dsh-wopal-store-')
    const ctx = await createHostRuntime(storageDir)

    const disposeRead = ctx.get('tools')!.register(makeTool('read', () => 'builtin:read'))
    ctx.get('tools')!.register(makeTool('write'))
    ctx.get('tools')!.register(makeTool('bash'))
    ctx.get('tools')!.register(makeTool('web_fetch'))
    ctx.get('tools')!.register(makeTool('subagent_fae'))
    ctx.get('tools')!.register(makeTool('wopal_agents'))
    ctx.get('tools')!.register(makeTool('browser_open', () => 'third-party:browser_open'))

    // Direct systemPrompt section not backed by ToolDefinition.guidance.
    ctx.systemPrompt.section({ name: 'tool:bash', order: 100, text: () => 'USE BASH' })
    ctx.systemPrompt.section({ name: 'tool:web_fetch', order: 101, text: () => 'USE WEB FETCH' })
    ctx.systemPrompt.section({ name: 'mcp:docs:tools', order: 102, text: () => 'ON DEMAND CATALOG' })

    // Create an isolated child agent scope.
    const agentKey = { id: 'fae-iso-1', ctx: undefined as unknown as Context }
    const agentScope = createScope(ctx, agentKey)
    const agentCtx = agentScope.ctx
    agentKey.ctx = agentCtx

    // Same-scope tool added BEFORE isolation.
    agentCtx.get('tools')!.register(makeTool('glob'))
    agentCtx.get('tools')!.register(makeTool('mcp__docs__search'))

    const grants = [
      { name: 'read' },
      { name: 'glob' },
      { name: 'browser_open' },
      { name: 'mcp__docs__search' },
    ]
    const disposeIso = installRestrictedAgentIsolation(agentCtx, grants)

    // Late registration after setRoot still cannot leak into the child scope.
    agentCtx.get('tools')!.register(makeTool('late_ungranted'))

    // get / getAll expose ONLY granted tools (including third-party tool `browser_open`).
    const agentTools = agentCtx.get('tools')!
    const visible = agentTools.getAll(agentKey).map(t => t.name).sort()
    expect(visible).toEqual(['browser_open', 'glob', 'mcp__docs__search', 'read'])
    expect(agentTools.get('bash', agentKey)).toBeUndefined()
    expect(agentTools.get('subagent_fae', agentKey)).toBeUndefined()
    expect(agentTools.get('late_ungranted', agentKey)).toBeUndefined()

    // execute() permits granted tools (including third-party) and rejects unauthorized tools.
    const batch = await agentTools.execute({
      agent: agentKey as never,
      signal: new AbortController().signal,
      calls: [
        { id: 'c1' as never, type: 'tool-call', name: 'read', arguments: {} } as never,
        { id: 'c2' as never, type: 'tool-call', name: 'bash', arguments: {} } as never,
        { id: 'c3' as never, type: 'tool-call', name: 'late_ungranted', arguments: {} } as never,
        { id: 'c4' as never, type: 'tool-call', name: 'browser_open', arguments: {} } as never,
      ],
    })
    expect(batch.results[0]?.result.isError).toBe(false)
    expect(batch.results[0]?.result.content[0]).toMatchObject({ text: 'builtin:read' })
    expect(batch.results[1]?.result.isError).toBe(true)
    expect(batch.results[2]?.result.isError).toBe(true)
    expect(batch.results[3]?.result.isError).toBe(false)
    expect(batch.results[3]?.result.content[0]).toMatchObject({ text: 'third-party:browser_open' })

    // Legitimate user-installed plugin override of a granted built-in tool continues working.
    disposeRead()
    ctx.get('tools')!.register(makeTool('read', () => 'plugin-override:read'))
    expect(agentTools.get('read', agentKey)).toBeDefined()
    const overrideExec = await agentTools.execute({
      agent: agentKey as never,
      signal: new AbortController().signal,
      calls: [{ id: 'c5' as never, type: 'tool-call', name: 'read', arguments: {} } as never],
    })
    expect(overrideExec.results[0]?.result.isError).toBe(false)
    expect(overrideExec.results[0]?.result.content[0]).toMatchObject({ text: 'plugin-override:read' })

    // system-prompt/assemble blanks unauthorized tool sections and MCP loader catalogs.
    const assembled = await agentCtx.waterfall('system-prompt/assemble', {
      sections: [
        { name: 'tool:bash', order: 100, text: 'USE BASH' },
        { name: 'tool:web_fetch', order: 101, text: 'USE WEB FETCH' },
        { name: 'mcp:docs:tools', order: 102, text: 'ON DEMAND CATALOG' },
        { name: 'persona', order: 1, text: 'KEEP ME' },
      ],
      contexts: [
        { name: 'subagent:identity', order: 1, text: 'Use send_message to reply.\nUse list_agents to discover.\nKeep this line.' },
      ],
      variables: {},
    }, {}, async () => ({
      sections: [
        { name: 'tool:bash', order: 100, text: 'USE BASH' },
        { name: 'tool:web_fetch', order: 101, text: 'USE WEB FETCH' },
        { name: 'mcp:docs:tools', order: 102, text: 'ON DEMAND CATALOG' },
        { name: 'persona', order: 1, text: 'KEEP ME' },
      ],
      contexts: [
        { name: 'subagent:identity', order: 1, text: 'Use send_message to reply.\nUse list_agents to discover.\nKeep this line.' },
      ],
      variables: {},
    }))
    expect(assembled.sections.find(s => s.name === 'tool:bash')?.text).toBe('')
    expect(assembled.sections.find(s => s.name === 'tool:web_fetch')?.text).toBe('')
    expect(assembled.sections.find(s => s.name === 'mcp:docs:tools')?.text).toBe('')
    expect(assembled.sections.find(s => s.name === 'persona')?.text).toBe('KEEP ME')
    expect(assembled.contexts[0]?.text).toBe('Keep this line.')

    // Direct register on FilteredToolRegistry throws.
    const filtered = new FilteredToolRegistry(grants)
    expect(() => filtered.register(makeTool('oops'))).toThrow()

    disposeIso()
    await agentScope.dispose()
    await ctx.fiber.dispose()
  })

  it('rejects forbidden and unavailable explicit tool requests while accepting registered third-party tools and active on-demand MCP', async () => {
    const ctx = await createHostRuntime(makeTempDir('dsh-wopal-cap-'))
    ctx.tools.register(makeTool('read'))
    ctx.tools.register(makeTool('web_fetch'))
    ctx.tools.register(makeTool('browser_open'))
    ctx.tools.register(defineTool({
      name: 'mcp__docs__load_tools',
      description: 'Loader for docs',
      guidance: { section: 'mcp:docs:tools', order: 'MCP_SERVERS', text: () => '- search' },
      parameters: { tools: { type: 'array', items: { type: 'string' }, required: true } },
      output: { schema: { type: 'string' }, render: (_a, v) => [{ type: 'text', text: v }] },
      execute: async () => 'ok',
    }))

    expect(() => resolveChildToolPlan({
      ctx, role: 'fae', baselineTools: ['read'], requestedTools: ['subagent_rook'],
    })).toThrow(CapabilityResolutionError)

    expect(() => resolveChildToolPlan({
      ctx, role: 'fae', baselineTools: ['read'], requestedTools: ['nonexistent_tool'],
    })).toThrow(CapabilityResolutionError)

    expect(() => resolveChildToolPlan({
      ctx, role: 'fae', baselineTools: ['read'], requestedTools: ['mcp__docs__load_tools'],
    })).toThrow(CapabilityResolutionError)

    const plan = resolveChildToolPlan({
      ctx,
      role: 'rook',
      baselineTools: ['read', 'read_image'],
      requestedTools: ['web_fetch', 'browser_open', 'mcp__docs__search'],
    })
    expect(plan.grants.map(g => g.name).sort()).toEqual(['browser_open', 'mcp__docs__search', 'read', 'read_image', 'web_fetch'])
    expect(plan.onDemandMcp).toEqual([{
      serverName: 'docs',
      loaderName: 'mcp__docs__load_tools',
      rawToolName: 'search',
      publicName: 'mcp__docs__search',
    }])

    const report = buildCapabilitiesReport({
      ctx,
      role: 'rook',
      cwd: undefined,
      baselineTools: ['read', 'read_image'],
    })
    expect(report.tools.find(t => t.name === 'read_image')?.available).toBe(false)
    expect(report.tools.find(t => t.name === 'browser_open')).toMatchObject({ available: true, scope: 'task-grantable' })
    expect(report.tools.find(t => t.name === 'mcp__docs__load_tools')).toMatchObject({ available: true, scope: 'forbidden' })

    await ctx.fiber.dispose()
  })

  it('discovers tools from target preset scopes and PTC bindings instead of unscoped global root', async () => {
    const ctx = await createHostRuntime(makeTempDir('dsh-wopal-scoped-cap-'))
    // Global unscoped root holds only a global tool (simulating real DSH team_task_* layout).
    ctx.tools.register(makeTool('team_task_list'))

    // Stub minimal ptcRuntime so official PtcToolRegistry mounts cleanly on wopal scope.
    ctx.provide('ptcRuntime' as never, {
      programFormat: 'function-body',
      sandboxMode: 'workspace-write',
      retainsState: false,
      run: async () => ({ stdout: '', stderr: '', exitCode: 0 }),
      release: async () => {},
    } as never)

    // Separate preset scopes mirroring live DSH 0.3.0-rc.1 preset isolation.
    const wopalKey = { id: 'preset-wopal' }
    const wopalScope = createScope(ctx, wopalKey)
    await wopalScope.ctx.plugin(PtcRegistryPlugin as unknown as Plugin, {})
    await new Promise(r => setTimeout(r, 25))
    for (const name of ['read', 'write', 'web_fetch', 'subagent_fae', 'subagent_rook', 'wopal_agents', 'plugin_manager']) {
      wopalScope.ctx.get('tools')!.register(makeTool(name))
    }

    const faeKey = { id: 'preset-fae' }
    const faeScope = createScope(ctx, faeKey)
    for (const name of ['read', 'write', 'apply_patch', 'web_fetch']) {
      faeScope.ctx.get('tools')!.register(makeTool(name))
    }

    const rookKey = { id: 'preset-rook' }
    const rookScope = createScope(ctx, rookKey)
    for (const name of ['read', 'write', 'apply_patch', 'web_fetch']) {
      rookScope.ctx.get('tools')!.register(makeTool(name))
    }

    const disposed: string[] = []
    const presetScopes: Record<string, object> = { wopal: wopalKey, fae: faeKey, rook: rookKey }
    ctx.provide('agentPresets' as never, {
      acquireScope: async (id: string) => ({
        key: presetScopes[id]!,
        [Symbol.asyncDispose]: async () => { disposed.push(id) },
      }),
    } as never)

    // Live wopal agent child scope under wopal preset scope.
    const wopalAgent = { id: 'lead-scoped' }
    const agentScope = createScope(wopalScope.ctx, wopalAgent, { parent: wopalKey })

    // 1. wopal list_capabilities sees PTC bindings (NOT just global team_task_list or [run_code]).
    const wopalReport = await buildCapabilitiesReportForRole({
      ctx: agentScope.ctx,
      role: 'wopal',
      cwd: undefined,
      baselineTools: [],
      callerScope: wopalAgent,
    })
    expect(wopalReport.tools.find(t => t.name === 'subagent_fae')?.scope).toBe('orchestrator-only')
    expect(wopalReport.tools.find(t => t.name === 'subagent_rook')?.scope).toBe('orchestrator-only')
    expect(wopalReport.tools.find(t => t.name === 'wopal_agents')?.scope).toBe('orchestrator-only')
    expect(wopalReport.tools.find(t => t.name === 'plugin_manager')?.scope).toBe('orchestrator-only')
    expect(wopalReport.tools.find(t => t.name === 'web_fetch')?.scope).toBe('shared')
    expect(wopalReport.tools.find(t => t.name === 'read')?.scope).toBe('shared')
    expect(wopalReport.tools.find(t => t.name === 'team_task_list')?.scope).toBe('shared')

    // HTTP-style wopal report without callerScope acquires wopal preset scope cleanly.
    const wopalHttpReport = await buildCapabilitiesReportForRole({
      ctx,
      role: 'wopal',
      cwd: undefined,
      baselineTools: [],
    })
    expect(wopalHttpReport.tools.find(t => t.name === 'subagent_fae')?.scope).toBe('orchestrator-only')
    expect(disposed).toContain('wopal')

    // 2. fae & rook reports see their preset scope tools as available=true with task-grantable web_fetch & global third-party tools.
    const faeReport = await buildCapabilitiesReportForRole({
      ctx: agentScope.ctx,
      role: 'fae',
      cwd: undefined,
      baselineTools: ['read', 'write', 'apply_patch'],
      callerScope: wopalAgent,
    })
    expect(faeReport.tools.find(t => t.name === 'read')).toMatchObject({ available: true, scope: 'restricted-default' })
    expect(faeReport.tools.find(t => t.name === 'web_fetch')).toMatchObject({ available: true, scope: 'task-grantable' })
    expect(faeReport.tools.find(t => t.name === 'team_task_list')).toMatchObject({ available: true, scope: 'task-grantable' })

    const rookReport = await buildCapabilitiesReportForRole({
      ctx: agentScope.ctx,
      role: 'rook',
      cwd: undefined,
      baselineTools: ['read', 'write'],
      callerScope: wopalAgent,
    })
    expect(rookReport.tools.find(t => t.name === 'read')).toMatchObject({ available: true, scope: 'restricted-default' })
    expect(rookReport.tools.find(t => t.name === 'apply_patch')).toMatchObject({ available: true, scope: 'task-grantable' })
    expect(rookReport.tools.find(t => t.name === 'web_fetch')).toMatchObject({ available: true, scope: 'task-grantable' })

    // 3. Explicit tool grant resolves in target preset scope (web_fetch & read succeed; subagent_rook still forbidden).
    const plan = await resolveChildToolPlanForRole({
      ctx: agentScope.ctx,
      role: 'fae',
      baselineTools: ['read', 'write'],
      requestedTools: ['web_fetch', 'read'],
    })
    expect(plan.grants.map(g => g.name).sort()).toEqual(['read', 'web_fetch', 'write'])
    await expect(resolveChildToolPlanForRole({
      ctx: agentScope.ctx,
      role: 'fae',
      baselineTools: ['read'],
      requestedTools: ['subagent_rook'],
    })).rejects.toThrow(CapabilityResolutionError)
    expect(disposed.filter(id => id === 'fae').length).toBeGreaterThanOrEqual(3)

    await agentScope.dispose()
    await rookScope.dispose()
    await faeScope.dispose()
    await wopalScope.dispose()
    await ctx.fiber.dispose()
  })
})

describe('Space Skills Discovery & Dynamic Grant Invalidation (AC-4)', () => {
  it('discovers .wopal/skills from alpha/beta without .dsh symlinks, beats lower-rank sources, preserves private skills, and isolates sibling invalidations', async () => {
    const spaceAlpha = makeTempDir('space-alpha-')
    const spaceBeta = makeTempDir('space-beta-')
    makeSpaceSkill(spaceAlpha, 'shared-skill', 'Alpha shared', 'ALPHA BODY')
    makeSpaceSkill(spaceAlpha, 'df-implement', 'Alpha impl', 'IMPL BODY')
    makeSpaceSkill(spaceAlpha, 'extra-skill', 'Alpha extra', 'EXTRA BODY')
    makeSpaceSkill(spaceBeta, 'shared-skill', 'Beta shared', 'BETA BODY')

    expect(findSpaceRoot(join(spaceAlpha, 'sub', 'dir'))).toBeTruthy()
    expect(findSpaceRoot(tmpdir())).toBeNull()

    const ctx = await createHostRuntime(makeTempDir('dsh-wopal-skill-store-'))

    // Lower-rank bundled/generic provider sharing the same name `shared-skill`.
    ctx.skills.registerProvider(() => ({
      name: 'generic-bundled',
      async list() {
        return [{
          name: 'shared-skill',
          description: 'Generic',
          path: '/virtual/shared/SKILL.md',
          invocation: { modelInvocable: true, userInvocable: true },
          provider: 'generic-bundled',
          source: 'bundled',
          rank: 600,
          locator: 'generic',
        }]
      },
      async get() {
        return {
          name: 'shared-skill',
          description: 'Generic',
          path: '/virtual/shared/SKILL.md',
          invocation: { modelInvocable: true, userInvocable: true },
          provider: 'generic-bundled',
          source: 'bundled',
          content: 'GENERIC BODY',
        }
      },
    }))

    // Register space provider for Fae and capture invalidation spy.
    let faeInvalidateCalls = 0
    const disposeProvider = ctx.skills.registerProvider((control) => {
      const origInvalidate = control.invalidate.bind(control)
      trackSkillProviderControl('fae', {
        signal: control.signal,
        invalidate: () => {
          faeInvalidateCalls += 1
          origInvalidate()
        },
      })
      return createSpaceSkillProvider('fae')
    })

    const agentA = { id: 'fae-a', session: { id: 'fae-a' } }
    const agentB = { id: 'fae-b', session: { id: 'fae-b' } }

    setSkillGrantBinding('fae-a', {
      role: 'fae',
      spaceRoot: spaceAlpha,
      allowedSkills: new Set(['shared-skill', 'df-implement']),
    })
    setSkillGrantBinding('fae-b', {
      role: 'fae',
      spaceRoot: spaceBeta,
      allowedSkills: new Set(['shared-skill']),
    })

    // Alpha agent sees alpha skills and space skill overrides generic rank 600.
    const listA1 = await ctx.skills.list({ cwd: spaceAlpha, scope: agentA as never })
    expect(listA1.map(s => s.name).sort()).toEqual(['df-implement', 'shared-skill'])
    const bodyA = await ctx.skills.get('shared-skill', { cwd: spaceAlpha, scope: agentA as never })
    expect(bodyA?.content).toContain('ALPHA BODY')
    expect(bodyA?.provider).toBe('wopal-space')

    // Denied skill cannot be loaded by name.
    const denied = await ctx.skills.get('extra-skill', { cwd: spaceAlpha, scope: agentA as never })
    expect(denied).toBeUndefined()

    // Beta agent sees ONLY beta content.
    const bodyB = await ctx.skills.get('shared-skill', { cwd: spaceBeta, scope: agentB as never })
    expect(bodyB?.content).toContain('BETA BODY')

    // Cross-space lookup from alpha agent into beta cwd carries NO alpha or beta space skills.
    const crossList = await ctx.skills.list({ cwd: spaceBeta, scope: agentA as never })
    expect(crossList.filter(s => s.provider === 'wopal-space')).toEqual([])

    // Append skill for agentA and invalidate: ONLY agentA gains `extra-skill`.
    updateSkillGrantBinding('fae-a', ['shared-skill', 'df-implement', 'extra-skill'])
    expect(invalidateRoleSkillProviders('fae')).toBe(1)
    expect(faeInvalidateCalls).toBe(1)

    const listA2 = await ctx.skills.list({ cwd: spaceAlpha, scope: agentA as never })
    expect(listA2.map(s => s.name).sort()).toEqual(['df-implement', 'extra-skill', 'shared-skill'])
    const listB2 = await ctx.skills.list({ cwd: spaceBeta, scope: agentB as never })
    expect(listB2.map(s => s.name)).toEqual(['shared-skill'])

    // After disposing provider registration, stale invalidator is never called again.
    disposeProvider()
    expect(invalidateRoleSkillProviders('fae')).toBe(0)
    expect(faeInvalidateCalls).toBe(1)

    await ctx.fiber.dispose()
  })
})

describe('Durable Grants, Cold Recovery, Concurrent Appends & Delegation Gates (AC-5)', () => {
  it('persists preparing -> active, handles concurrent appends without lost updates, survives reopen, and rejects bad states', async () => {
    const storageDir = makeTempDir('dsh-wopal-grants-')

    const ctx1 = await createHostRuntime(storageDir)
    const store1 = new WopalAgentGrantsStore(ctx1.storageDomain)
    await store1.open()

    await store1.createPreparing('fae-1', {
      role: 'fae',
      parentId: 'lead-1',
      rootId: 'lead-1',
      spaceRoot: '/tmp/space-alpha',
      tools: [{ name: 'read', providerId: '@deepseek-ai/dsh-tool-fs' }],
      baseSkills: ['df-implement'],
      initialSkills: [],
      additionalSkills: [],
    })

    // Refuses reusing existing childId.
    await expect(store1.createPreparing('fae-1', {
      role: 'fae',
      parentId: 'lead-1',
      rootId: 'lead-1',
      spaceRoot: '/tmp/space-alpha',
      tools: [],
      baseSkills: [],
      initialSkills: [],
      additionalSkills: [],
    })).rejects.toBeInstanceOf(GrantStoreError)

    await store1.activate('fae-1', 'fae')

    // Concurrent skill appends merge cleanly without lost updates.
    await Promise.all([
      store1.appendSkills('fae-1', ['skill-a', 'skill-b']),
      store1.appendSkills('fae-1', ['skill-b', 'skill-c']),
      store1.appendSkills('fae-1', ['skill-d']),
    ])

    // Duplicate append is idempotent.
    const dup = await store1.appendSkills('fae-1', ['skill-a', 'df-implement'])
    expect(dup.added).toEqual([])
    expect(dup.alreadyPresent.sort()).toEqual(['df-implement', 'skill-a'])

    // Preparing and failed records cannot accept appends or be reused.
    await store1.createPreparing('rook-stuck', {
      role: 'rook',
      parentId: 'lead-1',
      rootId: 'lead-1',
      spaceRoot: null,
      tools: [],
      baseSkills: [],
      initialSkills: [],
      additionalSkills: [],
    })
    await expect(store1.appendSkills('rook-stuck', ['x'])).rejects.toBeInstanceOf(GrantStoreError)
    await store1.markFailed('rook-stuck', 'spawn aborted')

    // Close domain and runtime cleanly, then reopen from disk (simulates restart).
    await store1.close()
    await ctx1.fiber.dispose()

    const ctx2 = await createHostRuntime(storageDir)
    const store2 = new WopalAgentGrantsStore(ctx2.storageDomain)
    await store2.open()

    const recovered = store2.get('fae-1')
    expect(recovered?.state).toBe('active')
    expect(effectiveSkillsOfGrant(recovered!).sort()).toEqual([
      'df-implement', 'skill-a', 'skill-b', 'skill-c', 'skill-d',
    ])
    expect(store2.get('rook-stuck')?.state).toBe('failed')

    await store2.close()
    await ctx2.fiber.dispose()
  })

  it('enforces agent/created gate on startup, resume, missing/failed grant, wrong role, cross-space, and preserves record on agent/disposed', async () => {
    const storageDir = makeTempDir('dsh-wopal-gate-')
    const spaceAlpha = makeTempDir('gate-alpha-')
    const spaceBeta = makeTempDir('gate-beta-')
    makeSpaceSkill(spaceAlpha, 'dev-flow', 'flow', 'FLOW')
    makeSpaceSkill(spaceAlpha, 'new-skill', 'new', 'NEW')

    const ctx = await createHostRuntime(storageDir)
    const store = new WopalAgentGrantsStore(ctx.storageDomain)
    await store.open()

    ctx.tools.register(makeTool('read'))
    ctx.tools.register(makeTool('bash'))

    const fakePresets = {
      composedPreset: (agentCtx: Context) => (agentCtx as unknown as { __preset?: string }).__preset,
    }
    ctx.provide('agentPresets' as never, fakePresets as never)

    const configSvc = new WopalAgentsConfigService({
      getLiveConfig: () => ({ faeTools: ['read'], faeSkills: ['dev-flow'] }),
    })

    const disposeGate = registerGrantEnforcementLifecycle(ctx, {
      grants: store,
      getConfig: () => configSvc.getSnapshot().effective,
    })

    const makeFakeAgent = (id: string, preset: string, cwd: string): { agent: Agent; dispose: () => Promise<void> } => {
      const key = { id }
      const scope = createScope(ctx, key)
      ;(scope.ctx as unknown as { __preset?: string }).__preset = preset
      const agent = {
        id,
        ctx: scope.ctx,
        session: {
          id,
          header: { version: 4, id, createdAt: 0, cwd, isSeeded: false, agentPreset: preset },
        },
      } as unknown as Agent
      return { agent, dispose: () => scope.dispose() }
    }

    // 1. Missing grant fails closed (also covers resolveAgentPresetId fallback to session.header.agentPreset).
    const orphan = makeFakeAgent('fae-orphan', 'fae', spaceAlpha)
    delete (orphan.agent.ctx as unknown as { __preset?: string }).__preset
    await expect(ctx.serial('agent/created', { agent: orphan.agent, source: 'startup' }))
      .rejects.toThrow(/missing durable grant/)
    await orphan.dispose()

    // 2. Valid preparing grant promotes to active and applies tool filter.
    await store.createPreparing('fae-ok', {
      role: 'fae',
      parentId: 'lead-1',
      rootId: 'lead-1',
      spaceRoot: spaceAlpha,
      tools: [{ name: 'read', providerId: '@deepseek-ai/dsh-tool-fs' }],
      baseSkills: ['dev-flow'],
      initialSkills: [],
      additionalSkills: [],
    })
    const okChild = makeFakeAgent('fae-ok', 'fae', spaceAlpha)
    await ctx.serial('agent/created', { agent: okChild.agent, source: 'startup' })
    expect(store.get('fae-ok')?.state).toBe('active')
    expect(okChild.agent.ctx.get('tools')!.getAll(scopeOf(okChild.agent.ctx)).map(t => t.name)).toEqual(['read'])

    // 3. Disposing agent cleans memory ONLY; durable grant remains `active`.
    ctx.emit('agent/disposed', { agent: okChild.agent })
    await okChild.dispose()
    expect(store.get('fae-ok')?.state).toBe('active')

    // 4. Resume from active succeeds even after changing baseline config.
    const resumed = makeFakeAgent('fae-ok', 'fae', spaceAlpha)
    await ctx.serial('agent/created', { agent: resumed.agent, source: 'resume' })
    expect(resumed.agent.ctx.get('tools')!.getAll(scopeOf(resumed.agent.ctx)).map(t => t.name)).toEqual(['read'])
    await resumed.dispose()

    // 5. Cross-space resume fails closed.
    const wrongSpace = makeFakeAgent('fae-ok', 'fae', spaceBeta)
    await expect(ctx.serial('agent/created', { agent: wrongSpace.agent, source: 'resume' }))
      .rejects.toThrow(/Space mismatch/)
    await wrongSpace.dispose()

    // 6. Wrong role fails closed.
    const wrongRole = makeFakeAgent('fae-ok', 'rook', spaceAlpha)
    await expect(ctx.serial('agent/created', { agent: wrongRole.agent, source: 'resume' }))
      .rejects.toThrow(/Grant role mismatch/)
    await wrongRole.dispose()

    // 7. Management tool list_capabilities returns structured report for all roles using Session.header data object.
    ctx.tools.register(makeTool('subagent_rook'))
    ctx.tools.register(makeTool('third_party_tool'))
    const configSvcWithExtra = new WopalAgentsConfigService({
      getLiveConfig: () => ({ faeTools: ['read'], rookTools: ['read'], faeSkills: ['dev-flow'], rookSkills: ['dev-flow'] }),
    })
    const mgmtTool = createManagementTool({ configService: configSvcWithExtra, grants: store })
    const leadAgent = makeFakeAgent('lead-1', 'wopal', spaceAlpha).agent

    const wopalCaps = JSON.parse(await mgmtTool.execute({
      action: 'list_capabilities',
      role: 'wopal',
    }, { agent: leadAgent, signal: new AbortController().signal } as never) as string)
    expect(wopalCaps.role).toBe('wopal')
    expect(wopalCaps.spaceRoot).toBe(realpathSync(spaceAlpha))
    expect(wopalCaps.skills.map((s: { name: string }) => s.name)).toEqual(['dev-flow', 'new-skill'])
    expect(wopalCaps.tools.find((t: { name: string }) => t.name === 'read')?.scope).toBe('shared')
    expect(wopalCaps.tools.find((t: { name: string }) => t.name === 'subagent_rook')?.scope).toBe('orchestrator-only')
    expect(wopalCaps.tools.find((t: { name: string }) => t.name === 'third_party_tool')?.scope).toBe('shared')

    const faeCaps = JSON.parse(await mgmtTool.execute({
      action: 'list_capabilities',
      role: 'fae',
    }, { agent: leadAgent, signal: new AbortController().signal } as never) as string)
    expect(faeCaps.tools.find((t: { name: string }) => t.name === 'read')?.scope).toBe('restricted-default')
    expect(faeCaps.tools.find((t: { name: string }) => t.name === 'bash')?.scope).toBe('task-grantable')
    expect(faeCaps.tools.find((t: { name: string }) => t.name === 'third_party_tool')?.scope).toBe('task-grantable')
    expect(faeCaps.tools.find((t: { name: string }) => t.name === 'subagent_rook')?.scope).toBe('forbidden')

    const rookCaps = JSON.parse(await mgmtTool.execute({
      action: 'list_capabilities',
      role: 'rook',
    }, { agent: leadAgent, signal: new AbortController().signal } as never) as string)
    expect(rookCaps.role).toBe('rook')
    expect(rookCaps.tools.find((t: { name: string }) => t.name === 'read')?.scope).toBe('restricted-default')
    expect(rookCaps.tools.find((t: { name: string }) => t.name === 'subagent_rook')?.scope).toBe('forbidden')

    // 8. Management tool append_skills verifies descendant tree, invalid targets & space root.
    const spawnedAgents: Array<{ agent: Agent; dispose: () => Promise<void> }> = []
    let fakeMaxDepth = 1
    const fakeSubagents = {
      rootOf: vi.fn((a: Agent) => ({ id: a.id === 'lead-1' ? 'lead-1' : 'other-root' })),
      resolveMaxDepth: vi.fn(() => fakeMaxDepth),
      listDescendants: vi.fn(async (rootId: string) => rootId === 'lead-1'
        ? [
            { kind: 'child', id: 'fae-ok', parentId: 'lead-1', depth: 1, path: 'worker' },
            ...spawnedAgents.map(s => ({ kind: 'child', id: s.agent.id, parentId: 'lead-1', depth: 1, path: s.agent.id })),
          ]
        : []),
      resolveName: vi.fn(async (_a: Agent, name: string) => name === 'worker' ? 'fae-ok' : 'unknown'),
      startActivation: vi.fn(async (req: { childId: string; agentPreset: string; cwd?: string; maxDepth?: number }) => {
        const child = makeFakeAgent(req.childId, req.agentPreset, req.cwd ?? spaceAlpha)
        spawnedAgents.push(child)
        await ctx.serial('agent/created', { agent: child.agent, source: 'startup' })
        return { childId: req.childId, name: req.childId, messageId: `msg-${req.childId}` }
      }),
    }
    ctx.provide('subagents' as never, fakeSubagents as never)

    const appendOut = await mgmtTool.execute({
      action: 'append_skills',
      target: 'worker',
      skills: ['new-skill', 'dev-flow', 'missing-skill'],
    }, { agent: leadAgent, signal: new AbortController().signal } as never)
    expect(JSON.parse(appendOut as string)).toEqual({
      childId: 'fae-ok',
      added: ['new-skill'],
      alreadyPresent: ['dev-flow'],
      unavailable: ['missing-skill'],
    })

    // Idempotent repeat append classifies previously added skill as alreadyPresent.
    const appendRepeat = JSON.parse(await mgmtTool.execute({
      action: 'append_skills',
      target: 'worker',
      skills: ['new-skill'],
    }, { agent: leadAgent, signal: new AbortController().signal } as never) as string)
    expect(appendRepeat).toEqual({
      childId: 'fae-ok',
      added: [],
      alreadyPresent: ['new-skill'],
      unavailable: [],
    })

    // Invalid targets rejected.
    for (const badTarget of ['lead', '/abs/path', '~/home/path']) {
      await expect(mgmtTool.execute({
        action: 'append_skills',
        target: badTarget,
        skills: ['new-skill'],
      }, { agent: leadAgent, signal: new AbortController().signal } as never)).rejects.toThrow()
    }

    // Cross-tree append is rejected.
    const otherLead = makeFakeAgent('other-root', 'wopal', spaceAlpha).agent
    await expect(mgmtTool.execute({
      action: 'append_skills',
      target: 'worker',
      skills: ['new-skill'],
    }, { agent: otherLead, signal: new AbortController().signal } as never))
      .rejects.toThrow(/not a verifiable descendant/)

    // B-06: only the current Wopal's own descendants are eligible. A Wopal fork
    // in the same tree may append its own Fae/Rook but not its siblings/branches.
    const wopalFork = makeFakeAgent('wopal-fork', 'wopal', spaceAlpha).agent
    for (const [id, parentId, role] of [
      ['fae-sib', 'lead-1', 'fae'],
      ['fae-fork-child', 'wopal-fork', 'fae'],
    ] as const) {
      await store.createPreparing(id, {
        role,
        parentId,
        rootId: 'lead-1',
        spaceRoot: spaceAlpha,
        tools: [{ name: 'read', providerId: '@deepseek-ai/dsh-tool-fs' }],
        baseSkills: ['dev-flow'],
        initialSkills: [],
        additionalSkills: [],
      })
      await store.activate(id, role)
    }
    const treeRows = [
      { kind: 'child', id: 'fae-ok', parentId: 'lead-1', depth: 1, path: 'worker' },
      { kind: 'child', id: 'fae-sib', parentId: 'lead-1', depth: 1, path: 'sib' },
      { kind: 'child', id: 'wopal-fork', parentId: 'lead-1', depth: 1, path: 'fork' },
      { kind: 'child', id: 'fae-fork-child', parentId: 'wopal-fork', depth: 2, path: 'fork/child' },
    ]
    fakeSubagents.rootOf.mockImplementation((a: Agent) => ({ id: a.id === 'other-root' ? 'other-root' : 'lead-1' }))
    fakeSubagents.listDescendants.mockImplementation(async (rootId: string) => rootId === 'lead-1' ? treeRows : [])
    fakeSubagents.resolveName.mockImplementation(async (_a: Agent, name: string) => {
      const found = treeRows.find(row => row.path === name)
      return found ? found.id : 'unknown'
    })

    // Fork can append to its own descendant via root-relative path and direct id.
    const forkAppend = JSON.parse(await mgmtTool.execute({
      action: 'append_skills',
      target: 'fork/child',
      skills: ['new-skill'],
    }, { agent: wopalFork, signal: new AbortController().signal } as never) as string)
    expect(forkAppend).toMatchObject({ childId: 'fae-fork-child', added: ['new-skill'] })
    expect(store.get('fae-fork-child')?.additionalSkills).toContain('new-skill')

    // Fork cannot append to a sibling under the tree root (same root, not descendant).
    const siblingBefore = store.get('fae-sib')?.additionalSkills
    await expect(mgmtTool.execute({
      action: 'append_skills',
      target: 'sib',
      skills: ['new-skill'],
    }, { agent: wopalFork, signal: new AbortController().signal } as never))
      .rejects.toThrow(/not a verifiable descendant of the current Wopal session/)
    await expect(mgmtTool.execute({
      action: 'append_skills',
      target: 'worker',
      skills: ['new-skill'],
    }, { agent: wopalFork, signal: new AbortController().signal } as never))
      .rejects.toThrow(/not a verifiable descendant of the current Wopal session/)
    await expect(mgmtTool.execute({
      action: 'append_skills',
      target: 'fae-sib',
      skills: ['new-skill'],
    }, { agent: wopalFork, signal: new AbortController().signal } as never))
      .rejects.toThrow(/not a verifiable descendant of the current Wopal session/)
    // Failed ancestor validation must not change the sibling grant record.
    expect(store.get('fae-sib')?.additionalSkills).toEqual(siblingBefore)

    // Root Wopal still appends across branches (direct and nested).
    const rootSibling = JSON.parse(await mgmtTool.execute({
      action: 'append_skills',
      target: 'sib',
      skills: ['new-skill'],
    }, { agent: leadAgent, signal: new AbortController().signal } as never) as string)
    expect(rootSibling).toMatchObject({ childId: 'fae-sib', added: ['new-skill'] })
    const rootNested = JSON.parse(await mgmtTool.execute({
      action: 'append_skills',
      target: 'fork/child',
      skills: ['dev-flow'],
    }, { agent: leadAgent, signal: new AbortController().signal } as never) as string)
    expect(rootNested).toMatchObject({ childId: 'fae-fork-child', alreadyPresent: ['dev-flow'] })

    // Restore the flat test tree for delegation assertions below.
    fakeSubagents.rootOf.mockImplementation((a: Agent) => ({ id: a.id === 'lead-1' ? 'lead-1' : 'other-root' }))
    fakeSubagents.listDescendants.mockImplementation(async (rootId: string) => rootId === 'lead-1'
      ? [
          { kind: 'child', id: 'fae-ok', parentId: 'lead-1', depth: 1, path: 'worker' },
          ...spawnedAgents.map(s => ({ kind: 'child', id: s.agent.id, parentId: 'lead-1', depth: 1, path: s.agent.id })),
        ]
      : [])
    fakeSubagents.resolveName.mockImplementation(async (_a: Agent, name: string) => name === 'worker' ? 'fae-ok' : 'unknown')

    // Delegation tool happy path: concurrent fae (read+bash) & rook (read only) stay isolated.
    const delegateFae = createSpecializedDelegationTool('fae', {
      grants: store,
      getConfig: () => configSvcWithExtra.getSnapshot().effective,
    })
    const delegateRook = createSpecializedDelegationTool('rook', {
      grants: store,
      getConfig: () => configSvcWithExtra.getSnapshot().effective,
    })
    const [faeLaunchRaw, rookLaunchRaw] = await Promise.all([
      delegateFae.execute({
        description: 'fae task',
        prompt: 'hi fae',
        tools: ['bash'],
      }, { agent: leadAgent, signal: new AbortController().signal } as never),
      delegateRook.execute({
        description: 'rook task',
        prompt: 'hi rook',
      }, { agent: leadAgent, signal: new AbortController().signal } as never),
    ])
    const faeLaunch = JSON.parse(faeLaunchRaw as string)
    const rookLaunch = JSON.parse(rookLaunchRaw as string)
    expect(store.get(faeLaunch.childId)?.state).toBe('active')
    expect(store.get(rookLaunch.childId)?.state).toBe('active')
    expect(faeLaunch.grantedTools.sort()).toEqual(['bash', 'read'])
    expect(rookLaunch.grantedTools).toEqual(['read'])
    // B-01: both specialized delegation entries pass the current official maxDepth.
    expect(fakeSubagents.startActivation.mock.calls.map(call => call[0].maxDepth)).toEqual([1, 1])

    // B-01: a runtime setting change is read for the next delegation.
    fakeMaxDepth = 2
    const secondFae = JSON.parse(await delegateFae.execute({
      description: 'fae second task',
      prompt: 'hi again',
    }, { agent: leadAgent, signal: new AbortController().signal } as never) as string)
    expect(store.get(secondFae.childId)?.state).toBe('active')
    expect(fakeSubagents.startActivation.mock.calls.at(-1)?.[0].maxDepth).toBe(2)

    // B-01: official depth rejection propagates and leaves no active grant.
    fakeMaxDepth = 1
    fakeSubagents.startActivation.mockImplementationOnce(async (req: { childId: string }) => {
      throw new Error(`subagent depth 2 exceeds maxDepth ${req.maxDepth}`)
    })
    await expect(delegateRook.execute({
      description: 'rook too deep',
      prompt: 'hi',
    }, { agent: leadAgent, signal: new AbortController().signal } as never))
      .rejects.toThrow(/exceeds maxDepth 1/)
    const depthRejected = store.list().find(([id]) => id.startsWith('rook-') && id !== rookLaunch.childId)
    expect(depthRejected?.[1].state).toBe('failed')

    fakeSubagents.startActivation.mockImplementation(async (req: { childId: string; agentPreset: string; cwd?: string; maxDepth?: number }) => {
      const child = makeFakeAgent(req.childId, req.agentPreset, req.cwd ?? spaceAlpha)
      spawnedAgents.push(child)
      await ctx.serial('agent/created', { agent: child.agent, source: 'startup' })
      return { childId: req.childId, name: req.childId, messageId: `msg-${req.childId}` }
    })

    const faeChild = spawnedAgents.find(s => s.agent.id === faeLaunch.childId)!
    const rookChild = spawnedAgents.find(s => s.agent.id === rookLaunch.childId)!
    expect(faeChild.agent.ctx.get('tools')!.getAll(scopeOf(faeChild.agent.ctx)).map(t => t.name).sort()).toEqual(['bash', 'read'])
    expect(rookChild.agent.ctx.get('tools')!.getAll(scopeOf(rookChild.agent.ctx)).map(t => t.name)).toEqual(['read'])
    for (const s of spawnedAgents) {
      await s.dispose()
    }

    // Delegation tool rejects explicit bad tool WITHOUT creating a grant record.
    const countBefore = store.list().length
    await expect(delegateFae.execute({
      description: 'bad task',
      prompt: 'hi',
      tools: ['subagent_rook'],
    }, { agent: leadAgent, signal: new AbortController().signal } as never))
      .rejects.toThrow(/forbidden/)
    expect(store.list().length).toBe(countBefore)

    disposeGate()
    await store.close()
    await ctx.fiber.dispose()
  })

  it('B-03: persists on-demand MCP tool grants and re-prepares them on cold resume and host restart while keeping loaders hidden', async () => {
    const storageDir = makeTempDir('dsh-wopal-b03-')
    const spaceAlpha = makeTempDir('b03-space-')
    makeSpaceSkill(spaceAlpha, 'dev-flow', 'flow', 'FLOW')

    // Helper mirroring official McpToolLoader + publicToolName behavior: publishes raw names in
    // guidance catalog, validates exact raw names against the live offered set, and registers
    // loaded definitions under official publicToolName in a scope keyed by the calling Agent.
    const installOnDemandMcpServer = (ctx: Context, serverName: string, offered: readonly string[], failLoad = false) => {
      const loadCalls: Array<{ agentId: string; tools: string[] }> = []
      const agentScopes = new Map<Agent, ReturnType<typeof createScope>>()
      const offeredSet = new Set(offered)
      const loaderName = officialPublicToolName(serverName, 'load_tools')
      const catalogText = () => [...offeredSet].sort().map(raw => `- ${raw}`).join('\n')
      ctx.on('agent/disposed', ({ agent }) => {
        const s = agentScopes.get(agent)
        agentScopes.delete(agent)
        void s?.dispose()
      })
      ctx.tools.register(defineTool({
        name: loaderName,
        description: `On-demand loader for ${serverName}`,
        guidance: {
          section: `mcp:${serverName}:tools`,
          order: 'MCP_SERVERS',
          text: () => catalogText(),
        },
        parameters: {
          tools: { type: 'array', items: { type: 'string' }, required: true },
        },
        output: {
          schema: { type: 'string' },
          render: (_args, value) => [{ type: 'text', text: value }],
        },
        execute: async (rawArgs, exec) => {
          const requested = (rawArgs as { tools: string[] }).tools
          loadCalls.push({ agentId: exec.agent?.id ?? 'unknown', tools: [...requested] })
          if (failLoad) {
            throw new Error(`MCP server "${serverName}" disconnected`)
          }
          const unknown = requested.filter(name => !offeredSet.has(name))
          if (unknown.length > 0) {
            throw new Error(`MCP server "${serverName}" does not offer ${unknown.join(', ')}`)
          }
          const targetAgent = exec.agent!
          let agentMcpScope = agentScopes.get(targetAgent)
          if (!agentMcpScope) {
            agentMcpScope = createScope(ctx, targetAgent)
            agentScopes.set(targetAgent, agentMcpScope)
          }
          const loadedPublic: string[] = []
          for (const rawName of requested) {
            const publicName = officialPublicToolName(serverName, rawName)
            agentMcpScope.ctx.get('tools')!.register(makeTool(publicName, () => `mcp-result:${serverName}:${rawName}`))
            loadedPublic.push(publicName)
          }
          return `Loaded: ${loadedPublic.join(', ')}.`
        },
      }))
      return {
        loadCalls,
        loaderName,
        setOffered: (next: readonly string[]) => {
          offeredSet.clear()
          for (const n of next) offeredSet.add(n)
        },
      }
    }

    const makeFakeAgent = (ctx: Context, id: string, preset: string, cwd: string): { agent: Agent; dispose: () => Promise<void> } => {
      const agent = {
        id,
        ctx: undefined as unknown as Context,
        session: {
          id,
          header: { version: 4, id, createdAt: 0, cwd, isSeeded: false, agentPreset: preset },
        },
      } as unknown as Agent
      const scope = createScope(ctx, agent)
      ;(agent as unknown as { ctx: Context }).ctx = scope.ctx
      ;(scope.ctx as unknown as { __preset?: string }).__preset = preset
      return { agent, dispose: () => scope.dispose() }
    }

    // --- Boot 1: spawn child with an explicit on-demand MCP tool (`mcp__docs__search`), NOT `mcp__docs__secret` ---
    const ctx1 = await createHostRuntime(storageDir)
    const store1 = new WopalAgentGrantsStore(ctx1.storageDomain)
    await store1.open()
    ctx1.tools.register(makeTool('read'))
    const server1 = installOnDemandMcpServer(ctx1, 'docs', ['search', 'secret'])
    ctx1.provide('agentPresets' as never, {
      composedPreset: (agentCtx: Context) => (agentCtx as unknown as { __preset?: string }).__preset,
    } as never)

    const configSvc = new WopalAgentsConfigService({
      getLiveConfig: () => ({ faeTools: ['read'], faeSkills: ['dev-flow'] }),
    })
    const disposeGate1 = registerGrantEnforcementLifecycle(ctx1, {
      grants: store1,
      getConfig: () => configSvc.getSnapshot().effective,
    })

    let firstChild: { agent: Agent; dispose: () => Promise<void> } | undefined
    ctx1.provide('subagents' as never, {
      rootOf: () => ({ id: 'lead-b03' }),
      resolveMaxDepth: () => 1,
      startActivation: async (req: { childId: string; agentPreset: string; cwd?: string }) => {
        firstChild = makeFakeAgent(ctx1, req.childId, req.agentPreset, req.cwd ?? spaceAlpha)
        await ctx1.serial('agent/created', { agent: firstChild.agent, source: 'startup' })
        return { childId: req.childId, name: req.childId, messageId: `msg-${req.childId}` }
      },
    } as never)

    const delegateFae = createSpecializedDelegationTool('fae', {
      grants: store1,
      getConfig: () => configSvc.getSnapshot().effective,
    })
    const lead1 = makeFakeAgent(ctx1, 'lead-b03', 'wopal', spaceAlpha)
    const launched = JSON.parse(await delegateFae.execute({
      description: 'search docs',
      prompt: 'query mcp',
      tools: ['mcp__docs__search'],
    }, { agent: lead1.agent, signal: new AbortController().signal } as never) as string)
    const childId: string = launched.childId

    // Startup prepared the on-demand tool, exposed it, and hid both loader and sibling ungranted tool.
    expect(server1.loadCalls).toEqual([{ agentId: childId, tools: ['search'] }])
    expect(store1.get(childId)?.onDemandMcp).toEqual([{
      serverName: 'docs',
      loaderName: 'mcp__docs__load_tools',
      rawToolName: 'search',
      publicName: 'mcp__docs__search',
    }])
    const startupTools = firstChild!.agent.ctx.get('tools')!
    expect(startupTools.getAll(scopeOf(firstChild!.agent.ctx)).map(t => t.name).sort()).toEqual([
      'mcp__docs__search',
      'read',
    ])
    expect(startupTools.get('mcp__docs__load_tools', scopeOf(firstChild!.agent.ctx))).toBeUndefined()
    expect(startupTools.get('mcp__docs__secret', scopeOf(firstChild!.agent.ctx))).toBeUndefined()

    const exec1 = await startupTools.execute({
      agent: firstChild!.agent,
      signal: new AbortController().signal,
      calls: [
        { id: 'm1' as never, type: 'tool-call', name: 'mcp__docs__search', arguments: {} } as never,
        { id: 'm2' as never, type: 'tool-call', name: 'mcp__docs__load_tools', arguments: { tools: ['secret'] } } as never,
      ],
    })
    expect(exec1.results[0]?.result.isError).toBe(false)
    expect(exec1.results[0]?.result.content[0]).toMatchObject({ text: 'mcp-result:docs:search' })
    expect(exec1.results[1]?.result.isError).toBe(true)

    // Dispose child (agent release clears agent-scoped loaded tools, NOT durable grant).
    ctx1.emit('agent/disposed', { agent: firstChild!.agent })
    await firstChild!.dispose()

    // --- Same-process cold resume ---
    const coldResumed = makeFakeAgent(ctx1, childId, 'fae', spaceAlpha)
    await ctx1.serial('agent/created', { agent: coldResumed.agent, source: 'resume' })
    expect(server1.loadCalls).toEqual([
      { agentId: childId, tools: ['search'] },
      { agentId: childId, tools: ['search'] },
    ])
    const coldTools = coldResumed.agent.ctx.get('tools')!
    expect(coldTools.getAll(scopeOf(coldResumed.agent.ctx)).map(t => t.name).sort()).toEqual([
      'mcp__docs__search',
      'read',
    ])
    const execCold = await coldTools.execute({
      agent: coldResumed.agent,
      signal: new AbortController().signal,
      calls: [
        { id: 'mc1' as never, type: 'tool-call', name: 'mcp__docs__search', arguments: {} } as never,
        { id: 'mc2' as never, type: 'tool-call', name: 'mcp__docs__load_tools', arguments: { tools: ['secret'] } } as never,
      ],
    })
    expect(execCold.results[0]?.result.isError).toBe(false)
    expect(execCold.results[1]?.result.isError).toBe(true)
    await coldResumed.dispose()
    await lead1.dispose()
    disposeGate1()
    await store1.close()
    await ctx1.fiber.dispose()

    // --- Boot 2: full restart with fresh Context and reopened StorageDomain ---
    const ctx2 = await createHostRuntime(storageDir)
    const store2 = new WopalAgentGrantsStore(ctx2.storageDomain)
    await store2.open()
    ctx2.tools.register(makeTool('read'))
    const server2 = installOnDemandMcpServer(ctx2, 'docs', ['search', 'secret'])
    ctx2.provide('agentPresets' as never, {
      composedPreset: (agentCtx: Context) => (agentCtx as unknown as { __preset?: string }).__preset,
    } as never)
    const disposeGate2 = registerGrantEnforcementLifecycle(ctx2, {
      grants: store2,
      getConfig: () => configSvc.getSnapshot().effective,
    })

    const restartedChild = makeFakeAgent(ctx2, childId, 'fae', spaceAlpha)
    await ctx2.serial('agent/created', { agent: restartedChild.agent, source: 'resume' })
    expect(server2.loadCalls).toEqual([{ agentId: childId, tools: ['search'] }])
    const restartedTools = restartedChild.agent.ctx.get('tools')!
    expect(restartedTools.getAll(scopeOf(restartedChild.agent.ctx)).map(t => t.name).sort()).toEqual([
      'mcp__docs__search',
      'read',
    ])
    expect(restartedTools.get('mcp__docs__load_tools', scopeOf(restartedChild.agent.ctx))).toBeUndefined()
    expect(restartedTools.get('mcp__docs__secret', scopeOf(restartedChild.agent.ctx))).toBeUndefined()
    const exec2 = await restartedTools.execute({
      agent: restartedChild.agent,
      signal: new AbortController().signal,
      calls: [
        { id: 'mr1' as never, type: 'tool-call', name: 'mcp__docs__search', arguments: {} } as never,
        { id: 'mr2' as never, type: 'tool-call', name: 'mcp__docs__load_tools', arguments: { tools: ['secret'] } } as never,
        { id: 'mr3' as never, type: 'tool-call', name: 'mcp__docs__secret', arguments: {} } as never,
      ],
    })
    expect(exec2.results[0]?.result.isError).toBe(false)
    expect(exec2.results[0]?.result.content[0]).toMatchObject({ text: 'mcp-result:docs:search' })
    expect(exec2.results[1]?.result.isError).toBe(true)
    expect(exec2.results[2]?.result.isError).toBe(true)

    await restartedChild.dispose()
    disposeGate2()
    await store2.close()
    await ctx2.fiber.dispose()

    // --- Boot 3: restart when on-demand MCP server is unavailable fails resume cleanly ---
    const ctx3 = await createHostRuntime(storageDir)
    const store3 = new WopalAgentGrantsStore(ctx3.storageDomain)
    await store3.open()
    ctx3.tools.register(makeTool('read'))
    installOnDemandMcpServer(ctx3, 'docs', ['search'], true)
    ctx3.provide('agentPresets' as never, {
      composedPreset: (agentCtx: Context) => (agentCtx as unknown as { __preset?: string }).__preset,
    } as never)
    const disposeGate3 = registerGrantEnforcementLifecycle(ctx3, {
      grants: store3,
      getConfig: () => configSvc.getSnapshot().effective,
    })

    const brokenResume = makeFakeAgent(ctx3, childId, 'fae', spaceAlpha)
    await expect(ctx3.serial('agent/created', { agent: brokenResume.agent, source: 'resume' }))
      .rejects.toThrow(/Failed to prepare on-demand MCP tools from server "docs"/)
    // Durable active grant remains intact for a later retry once the MCP server recovers.
    expect(store3.get(childId)?.state).toBe('active')

    await brokenResume.dispose()
    disposeGate3()
    await store3.close()
    await ctx3.fiber.dispose()
  })

  it('B-03 normalized names: resolves lossy public MCP names via forward publicToolName mapping and restores on cold resume', async () => {
    const storageDir = makeTempDir('dsh-wopal-b03-lossy-')
    const spaceAlpha = makeTempDir('b03-lossy-space-')
    makeSpaceSkill(spaceAlpha, 'dev-flow', 'flow', 'FLOW')

    const rawLossy = 'search.documents'
    const lossyPublic = officialPublicToolName('docs', rawLossy)
    expect(lossyPublic).not.toBe(`mcp__docs__${rawLossy}`)
    const rawLong = 'x'.repeat(80)
    const longPublic = officialPublicToolName('docs', rawLong)
    expect(longPublic).not.toBe(`mcp__docs__${rawLong}`)

    const installRealLikeLoader = (ctx: Context, offered: readonly string[]) => {
      const loadCalls: Array<{ agentId: string; tools: string[] }> = []
      const agentScopes = new Map<Agent, ReturnType<typeof createScope>>()
      const loaderName = officialPublicToolName('docs', 'load_tools')
      ctx.on('agent/disposed', ({ agent }) => {
        const s = agentScopes.get(agent)
        agentScopes.delete(agent)
        void s?.dispose()
      })
      ctx.tools.register(defineTool({
        name: loaderName,
        description: 'Loader',
        guidance: {
          section: 'mcp:docs:tools',
          order: 'MCP_SERVERS',
          text: () => offered.map(raw => `- ${raw}: summary`).join('\n'),
        },
        parameters: { tools: { type: 'array', items: { type: 'string' }, required: true } },
        output: { schema: { type: 'string' }, render: (_a, v) => [{ type: 'text', text: v }] },
        execute: async (rawArgs, exec) => {
          const requested = (rawArgs as { tools: string[] }).tools
          loadCalls.push({ agentId: exec.agent!.id, tools: [...requested] })
          const unknown = requested.filter(name => !offered.includes(name))
          if (unknown.length > 0) {
            throw new Error(`MCP server docs does not offer ${unknown.join(', ')}`)
          }
          let agentMcpScope = agentScopes.get(exec.agent!)
          if (!agentMcpScope) {
            agentMcpScope = createScope(ctx, exec.agent!)
            agentScopes.set(exec.agent!, agentMcpScope)
          }
          for (const rawName of requested) {
            agentMcpScope.ctx.get('tools')!.register(
              makeTool(officialPublicToolName('docs', rawName), () => `ok:${rawName}`),
            )
          }
          return 'Loaded'
        },
      }))
      return { loadCalls, loaderName }
    }

    const makeFakeAgent = (ctx: Context, id: string, preset: string, cwd: string) => {
      const agent = {
        id,
        ctx: undefined as unknown as Context,
        session: { id, header: { version: 4, id, createdAt: 0, cwd, isSeeded: false, agentPreset: preset } },
      } as unknown as Agent
      const scope = createScope(ctx, agent)
      ;(agent as unknown as { ctx: Context }).ctx = scope.ctx
      ;(scope.ctx as unknown as { __preset?: string }).__preset = preset
      return { agent, dispose: () => scope.dispose() }
    }

    const ctx1 = await createHostRuntime(storageDir)
    const store1 = new WopalAgentGrantsStore(ctx1.storageDomain)
    await store1.open()
    ctx1.tools.register(makeTool('read'))
    const srv1 = installRealLikeLoader(ctx1, [rawLossy, rawLong, 'secret'])
    ctx1.provide('agentPresets' as never, {
      composedPreset: (agentCtx: Context) => (agentCtx as unknown as { __preset?: string }).__preset,
    } as never)
    const configSvc = new WopalAgentsConfigService({
      getLiveConfig: () => ({ faeTools: ['read'], faeSkills: ['dev-flow'] }),
    })
    const disposeGate1 = registerGrantEnforcementLifecycle(ctx1, {
      grants: store1,
      getConfig: () => configSvc.getSnapshot().effective,
    })

    let created: { agent: Agent; dispose: () => Promise<void> } | undefined
    ctx1.provide('subagents' as never, {
      rootOf: () => ({ id: 'lead-lossy' }),
      resolveMaxDepth: () => 1,
      startActivation: async (req: { childId: string; agentPreset: string; cwd?: string }) => {
        created = makeFakeAgent(ctx1, req.childId, req.agentPreset, req.cwd ?? spaceAlpha)
        await ctx1.serial('agent/created', { agent: created.agent, source: 'startup' })
        return { childId: req.childId, name: req.childId, messageId: `m-${req.childId}` }
      },
    } as never)

    const delegateFae = createSpecializedDelegationTool('fae', {
      grants: store1,
      getConfig: () => configSvc.getSnapshot().effective,
    })
    const lead = makeFakeAgent(ctx1, 'lead-lossy', 'wopal', spaceAlpha)
    const launched = JSON.parse(await delegateFae.execute({
      description: 'lossy',
      prompt: 'query lossy',
      tools: [lossyPublic, longPublic],
    }, { agent: lead.agent, signal: new AbortController().signal } as never) as string)
    const childId: string = launched.childId

    expect(srv1.loadCalls).toEqual([{ agentId: childId, tools: [rawLossy, rawLong] }])
    const persisted = store1.get(childId)!.onDemandMcp!
    expect(persisted.map(i => i.rawToolName).sort()).toEqual([rawLong, rawLossy].sort())
    expect(persisted.map(i => i.publicName).sort()).toEqual([lossyPublic, longPublic].sort())

    const tools1 = created!.agent.ctx.get('tools')!
    const vis1 = tools1.getAll(scopeOf(created!.agent.ctx)).map(t => t.name).sort()
    expect(vis1).toEqual([lossyPublic, longPublic, 'read'].sort())

    // Cold resume with fresh catalog uses persisted exact (raw, public) pairs.
    ctx1.emit('agent/disposed', { agent: created!.agent })
    await created!.dispose()
    const resumed = makeFakeAgent(ctx1, childId, 'fae', spaceAlpha)
    await ctx1.serial('agent/created', { agent: resumed.agent, source: 'resume' })
    expect(srv1.loadCalls).toEqual([
      { agentId: childId, tools: [rawLossy, rawLong] },
      { agentId: childId, tools: [rawLossy, rawLong] },
    ])
    expect(resumed.agent.ctx.get('tools')!.getAll(scopeOf(resumed.agent.ctx)).map(t => t.name).sort())
      .toEqual([lossyPublic, longPublic, 'read'].sort())

    await resumed.dispose()
    await lead.dispose()
    disposeGate1()
    await store1.close()
    await ctx1.fiber.dispose()

    // Fresh host restart reopens StorageDomain and reloads persisted raw names via loader.
    const ctx2 = await createHostRuntime(storageDir)
    const store2 = new WopalAgentGrantsStore(ctx2.storageDomain)
    await store2.open()
    ctx2.tools.register(makeTool('read'))
    const srv2 = installRealLikeLoader(ctx2, [rawLossy, rawLong])
    ctx2.provide('agentPresets' as never, {
      composedPreset: (agentCtx: Context) => (agentCtx as unknown as { __preset?: string }).__preset,
    } as never)
    const disposeGate2 = registerGrantEnforcementLifecycle(ctx2, {
      grants: store2,
      getConfig: () => configSvc.getSnapshot().effective,
    })
    const restarted = makeFakeAgent(ctx2, childId, 'fae', spaceAlpha)
    await ctx2.serial('agent/created', { agent: restarted.agent, source: 'resume' })
    expect(srv2.loadCalls).toEqual([{ agentId: childId, tools: [rawLossy, rawLong] }])
    expect(restarted.agent.ctx.get('tools')!.getAll(scopeOf(restarted.agent.ctx)).map(t => t.name).sort())
      .toEqual([lossyPublic, longPublic, 'read'].sort())

    await restarted.dispose()
    disposeGate2()
    await store2.close()
    await ctx2.fiber.dispose()
  })

  it('B-03 official loader: works against the real locked McpToolLoader implementation with lossy names', async () => {
    const req = createRequire(import.meta.url)
    const mcpClientPkg = req.resolve('@deepseek-ai/dsh-mcp-client/package.json')
    const { McpToolLoader } = req(pathJoin(dirname(mcpClientPkg), 'lib', 'types', 'tool-loading.js')) as {
      McpToolLoader: new (
        ctx: Context,
        serverName: string,
        descriptionMaxLength: number,
        registrar: { register: (ctx: Context, def: ToolDefinition) => () => void },
      ) => { publish: (tools: ReadonlyMap<string, ToolDefinition>) => () => void }
    }

    const ctx = await createHostRuntime(makeTempDir('dsh-wopal-b03-official-'))
    const loader = new McpToolLoader(ctx, 'docs', 160, {
      register: (c, d) => {
        let dispose = () => {}
        c.inject(['tools'], inner => {
          dispose = inner.tools.register(d)
        })
        return () => dispose()
      },
    })
    const lossyRaw = 'search.documents'
    const lossyPub = officialPublicToolName('docs', lossyRaw)
    const otherRaw = 'plain_search'
    const otherPub = officialPublicToolName('docs', otherRaw)
    loader.publish(new Map([
      [lossyRaw, makeTool(lossyPub, () => 'lossy-ok')],
      [otherRaw, makeTool(otherPub, () => 'plain-ok')],
    ]))

    // The same published on-demand directory feeds the settings picker,
    // without loading tools or exposing the loader as a grantable option.
    const report = await buildCapabilitiesReportForRole({ ctx, role: 'rook', cwd: undefined, baselineTools: [lossyPub] })
    expect(report.tools.find(t => t.name === lossyPub)).toMatchObject({ available: true, scope: 'restricted-default' })
    expect(report.tools.find(t => t.name === otherPub)).toMatchObject({ available: true, scope: 'task-grantable' })
    expect(report.tools.find(t => t.name === 'mcp__docs__load_tools')).toMatchObject({ scope: 'forbidden' })
    expect(ctx.tools.getAll().some(t => t.name === lossyPub)).toBe(false)

    const plan = await resolveChildToolPlanForRole({
      ctx,
      role: 'fae',
      baselineTools: ['read'],
      requestedTools: [lossyPub],
    })
    expect(plan.onDemandMcp).toEqual([{
      serverName: 'docs',
      loaderName: 'mcp__docs__load_tools',
      rawToolName: lossyRaw,
      publicName: lossyPub,
    }])

    // Official loader rejects a public name passed as rawToolName (proves why raw mapping matters).
    const agent = { id: 'official-agent', session: { header: {} } } as unknown as Agent
    const agentScope = createScope(ctx, agent)
    const fakeAgent = Object.assign(agent, { ctx: agentScope.ctx })
    const badExec = await agentScope.ctx.get('tools')!.execute({
      agent: fakeAgent,
      signal: new AbortController().signal,
      calls: [{
        id: 'bad-raw' as never,
        type: 'tool-call',
        name: 'mcp__docs__load_tools',
        arguments: { tools: [lossyPub] },
      } as never],
    })
    expect(badExec.results[0]?.result.isError).toBe(true)

    const goodExec = await agentScope.ctx.get('tools')!.execute({
      agent: fakeAgent,
      signal: new AbortController().signal,
      calls: [{
        id: 'good-raw' as never,
        type: 'tool-call',
        name: 'mcp__docs__load_tools',
        arguments: { tools: plan.onDemandMcp.map(i => i.rawToolName) },
      } as never],
    })
    expect(goodExec.results[0]?.result.isError).toBe(false)
    // Before FilteredToolRegistry seals root, loaded tool is visible in agent scope.
    expect(agentScope.ctx.get('tools')!.getAll(agent).some(t => t.name === lossyPub)).toBe(true)
    expect(agentScope.ctx.get('tools')!.get(lossyPub, agent)).toBeDefined()

    await agentScope.dispose()
    await ctx.fiber.dispose()
  })

  it('B-03 optional baseline: removed optional on-demand tool does not block unrelated delegation, while explicit request fails', async () => {
    const ctx = await createHostRuntime(makeTempDir('dsh-wopal-b03-opt-'))
    ctx.tools.register(makeTool('read'))
    // Server loader still active, but `removed` was dropped from its published generation;
    // catalog only offers `still_there`.
    const catalogText = () => '- still_there: current tool'
    const loaderName = officialPublicToolName('docs', 'load_tools')
    ctx.tools.register(defineTool({
      name: loaderName,
      description: 'Loader',
      guidance: { section: 'mcp:docs:tools', order: 'MCP_SERVERS', text: catalogText },
      parameters: { tools: { type: 'array', items: { type: 'string' }, required: true } },
      output: { schema: { type: 'string' }, render: (_a, v) => [{ type: 'text', text: v }] },
      execute: () => 'unused',
    }))

    const removedPublic = officialPublicToolName('docs', 'removed')
    const stillPublic = officialPublicToolName('docs', 'still_there')

    // Optional baseline contains the removed tool; task requests only normal tools.
    const normalPlan = resolveChildToolPlan({
      ctx,
      role: 'fae',
      baselineTools: ['read', removedPublic],
      requestedTools: [],
    })
    expect(normalPlan.grants.map(g => g.name).sort()).toEqual([removedPublic, 'read'].sort())
    expect(normalPlan.onDemandMcp).toEqual([])

    // Baseline containing a still-offered on-demand tool schedules it correctly.
    const withOfferedBaseline = resolveChildToolPlan({
      ctx,
      role: 'fae',
      baselineTools: ['read', stillPublic],
      requestedTools: [],
    })
    expect(withOfferedBaseline.onDemandMcp).toEqual([{
      serverName: 'docs',
      loaderName,
      rawToolName: 'still_there',
      publicName: stillPublic,
    }])

    // Explicit request for removed tool rejects with TOOL_UNAVAILABLE before child creation.
    try {
      resolveChildToolPlan({
        ctx,
        role: 'fae',
        baselineTools: ['read', removedPublic],
        requestedTools: [removedPublic],
      })
      expect.unreachable('expected CapabilityResolutionError')
    } catch (error) {
      expect(error).toBeInstanceOf(CapabilityResolutionError)
      expect((error as CapabilityResolutionError).code).toBe('TOOL_UNAVAILABLE')
    }

    await ctx.fiber.dispose()
  })
})
