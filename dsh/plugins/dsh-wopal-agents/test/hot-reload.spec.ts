import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { describe, expect, it } from 'vitest'
import { parse as parseYaml } from 'yaml'
import * as cordis from '@deepseek-ai/cordis'
import { Context, Service, type Plugin } from '@deepseek-ai/cordis'
import Loader from '@deepseek-ai/cordis-plugin-loader'
import SystemPromptPlugin, { renderPrompt } from '@deepseek-ai/dsh-system-prompt'
import * as hostPlugin from '../src/host/index.js'
import * as clientPlugin from '../src/client/index.js'
import type { WopalAgentsSectionProps } from '../src/client/WopalAgentsSection.js'
import { createLocalSnapshotStore, type SessionSummaryLike } from '../src/client/preset-seat-store.js'
import { buildDefaultConfig } from '../src/shared/contract.js'
import type { ModelDirectoryView } from '../src/client/model-default-view.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PKG_ROOT = resolve(__dirname, '..')
const requireFromPkg = createRequire(resolve(PKG_ROOT, 'package.json'))

function loadClientUmdBundle(pkgSpecifier: string, externals: Record<string, unknown>): Record<string, unknown> {
  const bundlePath = requireFromPkg.resolve(pkgSpecifier)
  const code = readFileSync(bundlePath, 'utf8')
  let registered: { factory: (req: (id: string) => unknown) => Record<string, unknown> } | undefined
  vm.runInNewContext(code, {
    window: {
      __ModuleLoader__: {
        load(reg: { factory: (req: (id: string) => unknown) => Record<string, unknown> }) {
          registered = reg
        },
      },
    },
    console,
    globalThis: {},
    queueMicrotask,
    setTimeout,
    clearTimeout,
  })
  if (!registered) {
    throw new Error(`Bundle ${pkgSpecifier} did not call window.__ModuleLoader__.load`)
  }
  return registered.factory((spec) => (spec in externals ? externals[spec] : {}))
}

describe('Hot-Unload / Hot-Reload Safety', () => {
  it('cordis.patch.yml never patches system-prompt non-volatile config (prevents agentLoop teardown & sidebar session loss)', () => {
    const raw = readFileSync(resolve(PKG_ROOT, 'cordis.patch.yml'), 'utf8')
    const rows = parseYaml(raw) as Array<Record<string, unknown>>
    const systemPromptRow = rows.find(
      row => row.id === 'system-prompt' || row.name === '@deepseek-ai/dsh-system-prompt',
    )
    expect(systemPromptRow).toBeUndefined()
  })

  it('dynamically blanks and restores harness:identity across mount -> unload -> remount without restarting SystemPrompt', async () => {
    const ctx = new Context()
    // Minimal sessionProjections stub so real SystemPrompt mounts cleanly.
    ctx.provide('sessionProjections' as never, {
      register: async () => ({ stateOf: () => undefined, dispose: () => {} }),
    } as never)
    const spFiber = ctx.plugin(SystemPromptPlugin as unknown as Plugin, {
      includeHarnessIdentity: true,
      personaPrefix: 'You are a coding agent powered by the {{model}} model.',
    })
    await spFiber.await()

    let systemPromptDisposals = 0
    spFiber.ctx.effect(() => () => {
      systemPromptDisposals += 1
    }, 'test:watch-system-prompt-restart')

    // Provide minimal peer services required by hostPlugin.
    const fakeRows = new Map<string, unknown>()
    const fakeTable = {
      get: (k: string) => fakeRows.get(k),
      put: async (k: string, v: unknown) => { fakeRows.set(k, v) },
      delete: async (k: string) => { fakeRows.delete(k) },
      all: () => [...fakeRows.values()],
      keys: () => [...fakeRows.keys()],
      entries: () => [...fakeRows.entries()],
      forEach: (fn: (v: unknown, k: string) => void) => fakeRows.forEach(fn),
    }
    ctx.provide('storageDomain' as never, {
      open: async () => ({ table: () => fakeTable, close: async () => {} }),
      get: () => undefined,
    } as never)
    const registeredPresets = new Set<string>()
    ctx.provide('agentPresets' as never, {
      register: async (def: { id: string }) => {
        if (registeredPresets.has(def.id)) {
          throw new Error(`Duplicate agent preset: ${def.id}`)
        }
        registeredPresets.add(def.id)
        return async () => {
          registeredPresets.delete(def.id)
        }
      },
      list: async () => [...registeredPresets].map(id => ({ id })),
    } as never)
    ctx.provide('tools' as never, {
      register: () => () => {},
      getAll: () => [],
      guard: () => () => {},
    } as never)
    ctx.provide('subagents' as never, {} as never)
    ctx.provide('llm' as never, { listModels: async () => [] } as never)

    const assemblePrompt = async () => {
      const assembly = await ctx.systemPrompt.assemble()
      assembly.variables.model = 'test-model'
      return renderPrompt(assembly)
    }

    // 1. Before plugin mount: default DeepSeek Harness identity is present.
    expect(await assemblePrompt()).toContain('DeepSeek Harness')

    // 2. Mount wopal-agents host plugin: harness:identity blanked, SystemPrompt never restarts.
    const fiber1 = ctx.plugin(hostPlugin as unknown as Plugin, {})
    await fiber1.await()
    expect(systemPromptDisposals).toBe(0)
    expect(registeredPresets).toEqual(new Set(['fae', 'rook', 'wopal']))
    const mountedPrompt = await assemblePrompt()
    expect(mountedPrompt).not.toContain('DeepSeek Harness')
    expect(mountedPrompt).toContain('You are a coding agent powered by the test-model model.')

    // 3. Hot-unload wopal-agents: harness:identity restored, presets unregistered, SystemPrompt still untouched.
    await fiber1.dispose()
    expect(systemPromptDisposals).toBe(0)
    expect(registeredPresets.size).toBe(0)
    expect(await assemblePrompt()).toContain('DeepSeek Harness')

    // 4. Hot-reinstall wopal-agents in the same process: succeeds cleanly without duplicate preset errors.
    const fiber2 = ctx.plugin(hostPlugin as unknown as Plugin, {})
    await fiber2.await()
    expect(systemPromptDisposals).toBe(0)
    expect(registeredPresets).toEqual(new Set(['fae', 'rook', 'wopal']))
    expect(await assemblePrompt()).not.toContain('DeepSeek Harness')

    await fiber2.dispose()
    await ctx.fiber.dispose()
  })

  it('client exports stable plugin name, avoids priority collision on transient overlap, and unmounts all slots cleanly', async () => {
    expect(clientPlugin.name).toBe('wopal-agents')

    class FakeComponent {
      props: unknown
      constructor(p: unknown) { this.props = p }
    }
    const fakeReact = {
      Component: FakeComponent,
      createElement: () => null,
      createContext: () => ({ Provider: () => null }),
      useContext: () => null,
      useState: () => [null, () => {}],
      useEffect: () => {},
      useLayoutEffect: () => {},
      useRef: () => ({ current: null }),
      useCallback: <T>(f: T) => f,
      useMemo: <T>(f: () => T) => f(),
      useDebugValue: () => {},
      memo: <T>(x: T) => x,
      Fragment: Symbol('F'),
    }
    const fakeJsx = { jsx: () => null, jsxs: () => null, Fragment: Symbol('F') }
    const baseExt = {
      'react': fakeReact,
      'react/jsx-runtime': fakeJsx,
      '@deepseek-ai/cordis': cordis,
    }
    const slotsPkg = loadClientUmdBundle('@deepseek-ai/dsh-client-ui-slots/client', baseExt)
    const rendererPkg = loadClientUmdBundle('@deepseek-ai/dsh-client-ui-renderer/client', {
      ...baseExt,
      '@deepseek-ai/dsh-client-ui-slots': slotsPkg,
      '@deepseek-ai/dsh-client-ui-slots/client': slotsPkg,
      'react-dom': { flushSync: (fn: () => void) => fn() },
      'react-dom/client': { createRoot: () => ({ render() {}, unmount() {} }) },
    })

    const ctx = new Context()
    await ctx.plugin(rendererPkg.SlotRegistry as unknown as Plugin).await()
    // Use a traced Cordis Service, like the real DSH Client Remote gateway.
    // A plain object bypasses the namespace injection guard and hid the live
    // failure when the settings page called remote.models.catalog().
    const catalog = { groups: [{ id: 'wopal', name: 'Wopal Gateway', models: [
      { id: 'dynamic-model', name: 'Dynamic model', reasoning: { efforts: ['high', 'xhigh'] } },
    ] }], failures: [] }
    let catalogReads = 0
    class FixtureRemote extends Service {
      constructor(c: Context) { super(c, 'remote') }
    }
    // Separate provider fibers are important: root-provided services are
    // inherited and do not reproduce the required injection boundary.
    await ctx.plugin(FixtureRemote).await()
    await ctx.plugin({ name: 'remote.models', apply(c: Context) {
      c.provide('remote.models' as never, {
        catalog: async () => { catalogReads++; return { ok: true, value: catalog } },
      } as never)
    } }).await()
    const preset = createLocalSnapshotStore<unknown>('wopal')
    const projected = createLocalSnapshotStore<unknown>({ next: null, lastUsed: null })
    const blank = createLocalSnapshotStore({ blank: true })
    const binding = { sessionId: 'draft', session: {
      ...blank,
      projections: { faceOf: (key: string) => key === 'agentPreset' ? preset : projected },
    } }
    const list = createLocalSnapshotStore<{ byId: Record<string, SessionSummaryLike> }>({
      byId: { draft: { id: 'draft', blank: true, retainedBy: { mainView: 1 } } },
    })
    ctx.provide('sessions' as never, {
      list, binding: (id: string) => id === 'draft' ? binding : undefined,
    } as never)
    for (const s of [
      'locale', 'remote.agentPresets',
      'remote.settings', 'configForms', 'uiResponsive', 'uiWorkspace',
    ]) {
      ctx.provide(s as never, {} as never)
    }

    const slots = ctx.get('slots' as never) as {
      register: (opts: Record<string, unknown>, comp: unknown) => () => void
      entries: (key: string) => Array<{ options: { id?: string; priority?: number }; registrant?: string; module?: string; component: unknown }>
    }
    slots.register({
      name: 'root',
      children: {
        'conversation.hero.agentPreset': { kind: 'single', scope: 'root' },
        'conversation.input.left': { kind: 'list', scope: 'session' },
        'conversation.session.header.actions': { kind: 'list', scope: 'session' },
        'settings.section': { kind: 'list', scope: 'root' },
        'settings.section.icon': { kind: 'list', scope: 'root' },
        'plugins.add.actions': { kind: 'list', scope: 'root' },
      },
    }, () => null)

    const loaderFiber = ctx.plugin(Loader as unknown as Plugin)
    await loaderFiber.await()

    const fakeOfficialPreset = {
      name: 'ui-agent-preset',
      inject: ['slots'],
      apply(c: Context) {
        const s = c.get('slots' as never) as {
          inject: (k: string, cb: () => () => void) => () => void
          register: (opts: Record<string, unknown>, comp: unknown) => () => void
        }
        s.inject('conversation.hero.agentPreset', () => s.register({ name: 'conversation.hero.agentPreset' }, () => null))
        s.inject('conversation.input.left', () => s.register({ name: 'conversation.input.left', id: 'agent-preset' }, () => null))
        s.inject('conversation.session.header.actions', () => s.register({ name: 'conversation.session.header.actions', id: 'agent-preset', order: -10 }, () => null))
        s.inject('settings.section', () => s.register({ name: 'settings.section', id: 'agent-presets', order: 20 }, () => null))
        s.inject('plugins.add.actions', () => s.register({ name: 'plugins.add.actions', id: 'create-plugin' }, () => null))
      },
    }

    ;(ctx.loader as unknown as { internal: unknown }).internal = {
      version: 'client',
      import(spec: string) {
        if (spec === '@wopal/dsh-wopal-agents') return Promise.resolve(clientPlugin)
        if (spec === '@deepseek-ai/dsh-client-ui-agent-preset') return Promise.resolve(fakeOfficialPreset)
        return Promise.reject(new Error(`unexpected module: ${spec}`))
      },
    }

    // 1. Mount @wopal/dsh-wopal-agents through Loader.
    const wopalOpts = { name: '@wopal/dsh-wopal-agents' }
    const wopalEntryId = ctx.loader.ensureId(wopalOpts)
    await ctx.loader.create(wopalOpts)
    await ctx.loader.await()

    const mountedSections = slots.entries('settings.section')
    expect(mountedSections.map(e => ({
      id: e.options.id,
      priority: e.options.priority,
      registrant: e.registrant,
    }))).toEqual([
      { id: 'agent-presets', priority: -10, registrant: 'wopal-agents' },
      { id: 'wopal-agents', priority: undefined, registrant: 'wopal-agents' },
    ])

    const readMountedCatalog = async () => {
      const entry = slots.entries('settings.section').find(e => e.options.id === 'wopal-agents')!
      const render = entry.component as () => { props: WopalAgentsSectionProps }
      expect(await render().props.loadModelCatalog()).toEqual(catalog)
    }
    await readMountedCatalog()
    expect(catalogReads).toBe(1)

    // The optional official model-directory service may arrive after our client.
    // Verify the actual Cordis injection/lifecycle, not a replacement selector.
    const fallback = { provider: 'global', model: 'default' }
    const role = { provider: 'wopal', model: 'dynamic-model', reasoningEffort: 'high' }
    const native: ModelDirectoryView = {
      current: fallback, routable: true, pending: null, status: 'ready',
      groups: [{ id: 'wopal', name: 'Gateway', models: [{ id: role.model, name: 'Dynamic',
        reasoning: { efforts: [{ id: 'high', name: 'High' }] } }] },
        { id: 'global', name: 'Global', models: [{ id: fallback.model, name: 'Default' }] }],
    }
    const modelStore = createLocalSnapshotStore(native)
    const modelProvider = ctx.plugin({
      name: 'fixture-model-directories',
      apply(c: Context) {
        c.provide('modelDirectories' as never, {
          directoryFor: (id: string) => {
            expect(id).toBe('draft')
            return { store: modelStore, load: async () => { modelStore.set(native) } }
          },
        } as never)
      },
    })
    await modelProvider.await()
    const settingsEntry = slots.entries('settings.section').find(e => e.options.id === 'wopal-agents')!
    const defaults = buildDefaultConfig()
    ;(settingsEntry.component as () => { props: WopalAgentsSectionProps })().props.onConfigSnapshot({
      defaults, effective: { ...defaults, wopalModel: role }, overrides: { wopalModel: role },
      overriddenFields: ['wopalModel'], revision: 'test',
      diagnostic: { status: 'ok', writable: true, sources: [] },
      presetStatus: { wopal: { registered: true }, fae: { registered: true }, rook: { registered: true } },
    })
    expect(modelStore.getSnapshot()).toMatchObject({ current: role, retainedEffort: 'High' })
    preset.set('standard')
    expect(modelStore.getSnapshot().current).toEqual(fallback)
    preset.set('wopal')
    expect(modelStore.getSnapshot().current).toEqual(role)

    // 2. Transient overlap: mounting official ui-agent-preset (priority 0) while wopal-agents
    // is still mounted must NOT throw a priority-0 collision error.
    const officialOpts = { name: '@deepseek-ai/dsh-client-ui-agent-preset' }
    const officialEntryId = ctx.loader.ensureId(officialOpts)
    await ctx.loader.create(officialOpts)
    await ctx.loader.await()
    expect(slots.entries('settings.section').filter(e => e.options.id === 'agent-presets')).toHaveLength(2)

    // 3. Hot-unload @wopal/dsh-wopal-agents: every single slot owned by wopal-agents disappears cleanly.
    const wopalEntry = ctx.loader.resolve(wopalEntryId)
    const wopalFiber = wopalEntry.fiber
    ctx.loader.remove(wopalEntry.id)
    while (wopalFiber?.inertia !== undefined) await wopalFiber.inertia

    expect(slots.entries('settings.section').map(e => ({
      id: e.options.id,
      registrant: e.registrant,
    }))).toEqual([
      { id: 'agent-presets', registrant: 'ui-agent-preset' },
    ])
    expect(slots.entries('settings.section.icon')).toHaveLength(0)
    expect(modelStore.getSnapshot().current).toEqual(fallback)

    // 4. Hot-reinstall @wopal/dsh-wopal-agents after removing official ui-agent-preset.
    const officialEntry = ctx.loader.resolve(officialEntryId)
    const officialFiber = officialEntry.fiber
    ctx.loader.remove(officialEntry.id)
    while (officialFiber?.inertia !== undefined) await officialFiber.inertia

    const wopalOpts2 = { name: '@wopal/dsh-wopal-agents' }
    await ctx.loader.create(wopalOpts2)
    await ctx.loader.await()
    expect(slots.entries('settings.section').map(e => e.options.id)).toEqual(['agent-presets', 'wopal-agents'])
    expect(slots.entries('settings.section.icon').map(e => e.options.id)).toEqual(['wopal-agents'])
    await readMountedCatalog()
    expect(catalogReads).toBe(2)

    await ctx.fiber.dispose()
  })
})
