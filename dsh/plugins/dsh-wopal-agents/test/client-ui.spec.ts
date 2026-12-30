import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  return {
    ...actual,
    useState: <T>(init: T | (() => T)) => [typeof init === 'function' ? (init as () => T)() : init, () => {}],
    useEffect: () => {},
    useLayoutEffect: () => {},
    useMemo: <T>(fn: () => T) => fn(),
    useCallback: <T>(fn: T) => fn,
    useRef: <T>(initial: T) => ({ current: initial }),
  }
})

import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildDefaultConfig, EXPERIMENTAL_WARNING_ZH, type ConfigSnapshot } from '../src/shared/contract.js'
import {
  filterSelectablePresets,
  resolveDisplayedDefaultPreset,
  type RosterPresetLike,
} from '../src/client/preset-filter.js'
import { apply as applyClient } from '../src/client/index.js'
import {
  PresetRosterController,
  PresetSeatController,
  PresetSectionController,
  createLocalSnapshotStore,
  type SessionSummaryLike,
} from '../src/client/preset-seat-store.js'
import {
  AgentPresetsSettingsSection,
  ComposerAgentPresetSeat,
  HeroAgentPresetSeat,
  SessionHeaderPresetLabel,
} from '../src/client/preset-surfaces.js'
import { CONFIG_FIELD_META, ModelRoutePicker, CapabilityPicker, type WopalAgentsSectionProps } from '../src/client/WopalAgentsSection.js'
import { capabilityChoices, modelGroups, selectModelRoute, type ModelCatalogLike } from '../src/client/settings-options.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PKG_ROOT = resolve(__dirname, '..')

/** Recursively expand React elements (including function components) into an inspectable string. */
function renderNode(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(renderNode).join('')
  if (isValidElement(node)) {
    const el = node as ReactElement<Record<string, unknown>>
    if (typeof el.type === 'function') {
      return renderNode((el.type as (props: Record<string, unknown>) => ReactNode)(el.props))
    }
    const tag = typeof el.type === 'string' ? el.type : 'fragment'
    const attrs = Object.entries(el.props)
      .filter(([k, v]) => k !== 'children' && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean'))
      .map(([k, v]) => `${k}="${String(v)}"`)
      .join(' ')
    const children = renderNode(el.props.children as ReactNode)
    return attrs ? `<${tag} ${attrs}>${children}</${tag}>` : `<${tag}>${children}</${tag}>`
  }
  return ''
}

const SAMPLE_ROSTER: RosterPresetLike[] = [
  { id: 'standard', description: 'Standard' },
  { id: 'ptc', description: 'PTC' },
  { id: 'minimal', description: 'Minimal' },
  { id: 'cordis', description: 'Creator' },
  { id: 'wopal', name: 'wopal(娲婆)', description: 'Orchestrator', isDefault: true },
  { id: 'fae', name: 'fae(精怪仙子)', description: 'Implementer' },
  { id: 'rook', name: 'rook(守鸦)', description: 'Reviewer' },
  { id: 'third-party', name: 'Third Party', description: 'Custom' },
  { id: 'broken-one', name: 'Broken', broken: 'missing dep' },
]

function hookOf<S>(value: S) {
  return <R>(selector: (state: S) => R): R => selector(value)
}

describe('Client Preset Filtering & UI Surfaces (AC-2 / AC-6 / AC-7)', () => {
  it('excludes only fae/rook while preserving wopal, official, third-party, and creator presets', () => {
    const picker = filterSelectablePresets(SAMPLE_ROSTER, {
      codingToolsEnabled: true,
      includeBroken: false,
    }).map(p => p.id)

    expect(picker).toContain('wopal')
    expect(picker).toContain('standard')
    expect(picker).toContain('ptc')
    expect(picker).toContain('minimal')
    expect(picker).toContain('cordis')
    expect(picker).toContain('third-party')
    expect(picker).not.toContain('fae')
    expect(picker).not.toContain('rook')
    expect(picker).not.toContain('broken-one')

    const settingsList = filterSelectablePresets(SAMPLE_ROSTER, {
      codingToolsEnabled: true,
      includeBroken: true,
    }).map(p => p.id)
    expect(settingsList).toContain('broken-one')
    expect(settingsList).not.toContain('fae')
    expect(settingsList).not.toContain('rook')
  })

  it('respects Coding Tools preference by hiding built-in ptc/minimal and falling back default to standard', () => {
    const hidden = filterSelectablePresets(SAMPLE_ROSTER, {
      codingToolsEnabled: false,
      includeBroken: true,
    }).map(p => p.id)
    expect(hidden).not.toContain('ptc')
    expect(hidden).not.toContain('minimal')
    expect(hidden).toContain('wopal')
    expect(hidden).toContain('third-party')

    const ptcDefault = SAMPLE_ROSTER.map(r => ({ ...r, isDefault: r.id === 'ptc' }))
    expect(resolveDisplayedDefaultPreset(ptcDefault, false)).toBe('standard')
    expect(resolveDisplayedDefaultPreset(ptcDefault, true)).toBe('ptc')

    const faeDefault = SAMPLE_ROSTER.map(r => ({ ...r, isDefault: r.id === 'fae' }))
    expect(resolveDisplayedDefaultPreset(faeDefault, true)).toBe('standard')
  })

  it('ComposerAgentPresetSeat renders null on blank new-session screens and locked started sessions (no duplicate/stale picker)', () => {
    const seatState = {
      options: [
        { id: 'ptc', description: 'PTC' },
        { id: 'standard', description: 'Standard' },
        { id: 'wopal', name: 'wopal(娲婆)', description: 'Orchestrator' },
      ],
      current: 'wopal',
      error: null,
      busy: false,
      introduce: false,
    }

    // 1. Blank new-session screen: composer slot MUST return null (hero slot owns the only picker).
    const blankNode = ComposerAgentPresetSeat({
      sessionId: 'sess-blank',
      useSessions: hookOf({
        byId: {
          'sess-blank': {
            id: 'sess-blank',
            blank: true,
            projectionValues: {
              agentPreset: 'wopal',
              agentPresetSelectable: true,
              sessionListMetadata: { blank: true },
            },
          },
        },
      }),
      useSessionRetainInfo: hookOf({ retainedBy: { mainView: 1 } }),
      useAgentPresetSeat: hookOf(seatState),
      useDeveloperTools: hookOf(true),
      load: async () => {},
      select: async () => undefined,
      dismissRefusal: () => {},
    })
    expect(blankNode).toBeNull()

    // 2. Normal started & locked session: composer slot MUST return null (never show disabled 'ptc' box).
    const lockedNode = ComposerAgentPresetSeat({
      sessionId: 'sess-locked',
      useSessions: hookOf({
        byId: {
          'sess-locked': {
            id: 'sess-locked',
            blank: false,
            projectionValues: {
              agentPreset: 'wopal',
              agentPresetSelectable: false,
              sessionListMetadata: { blank: false },
            },
          },
        },
      }),
      useSessionRetainInfo: hookOf({ retainedBy: { mainView: 1 } }),
      useAgentPresetSeat: hookOf({ ...seatState, current: 'ptc' }),
      useDeveloperTools: hookOf(true),
      load: async () => {},
      select: async () => undefined,
      dismissRefusal: () => {},
    })
    expect(lockedNode).toBeNull()

    // 3. Imported / unlocked started session (`blank === false && agentPresetSelectable === true`): renders chip.
    const unlockedHtml = renderNode(ComposerAgentPresetSeat({
      sessionId: 'sess-imported',
      useSessions: hookOf({
        byId: {
          'sess-imported': {
            id: 'sess-imported',
            blank: false,
            projectionValues: {
              agentPreset: 'wopal',
              agentPresetSelectable: true,
              sessionListMetadata: { blank: false },
            },
          },
        },
      }),
      useSessionRetainInfo: hookOf({ retainedBy: { mainView: 1 } }),
      useAgentPresetSeat: hookOf(seatState),
      useDeveloperTools: hookOf(true),
      load: async () => {},
      select: async () => undefined,
      dismissRefusal: () => {},
    }))
    expect(unlockedHtml).toContain('data-surface="composer-agent-preset"')
    expect(unlockedHtml).toContain('wopal(娲婆)')
  })

  it('HeroAgentPresetSeat renders only the preset picker, without a second model label', () => {
    const html = renderNode(HeroAgentPresetSeat({
      sessionId: 'sess-blank',
      useSessionRetainInfo: hookOf({ retainedBy: { mainView: 1 } }),
      useAgentPresetSeat: hookOf({
        options: [{ id: 'wopal', name: 'wopal(娲婆)' }],
        current: 'wopal',
        error: null,
        busy: false,
        introduce: false,
      }),
      useDeveloperTools: hookOf(true),
      load: async () => {},
      select: async () => undefined,
      dismissRefusal: () => {},
    }))
    expect(html).toContain('data-surface="hero-agent-preset"')
    expect(html).toContain('wopal(娲婆)')
    expect(html).not.toContain('wopal-default-model-hint')
  })

  it('SessionHeaderPresetLabel shows historical fae/rook/wopal identity from unfiltered roster and yields while composer offers switch', () => {
    const fullRosterState = {
      status: 'ready' as const,
      error: null,
      options: SAMPLE_ROSTER.filter(r => r.broken === undefined),
    }

    const faeHeaderHtml = renderNode(SessionHeaderPresetLabel({
      sessionId: 'sess-fae',
      useSessions: hookOf({
        byId: {
          'sess-fae': {
            id: 'sess-fae',
            blank: false,
            projectionValues: {
              agentPreset: 'fae',
              agentPresetSelectable: false,
              sessionListMetadata: { blank: false },
            },
          },
        },
      }),
      useAgentPresets: hookOf(fullRosterState),
      load: async () => {},
    }))
    expect(faeHeaderHtml).toContain('data-surface="header-agent-preset"')
    expect(faeHeaderHtml).toContain('fae(精怪仙子)')

    const yieldingNode = SessionHeaderPresetLabel({
      sessionId: 'sess-imported',
      useSessions: hookOf({
        byId: {
          'sess-imported': {
            id: 'sess-imported',
            blank: false,
            projectionValues: {
              agentPreset: 'wopal',
              agentPresetSelectable: true,
              sessionListMetadata: { blank: false },
            },
          },
        },
      }),
      useAgentPresets: hookOf(fullRosterState),
      load: async () => {},
    })
    expect(yieldingNode).toBeNull()
  })

  it('PresetSeatController commits blank-session switches to remote.agentPresets.select and excludes fae/rook', async () => {
    const currentSession: SessionSummaryLike = {
      id: 'sess-blank',
      blank: true,
      retainedBy: { mainView: 1 },
      projectionValues: { agentPreset: 'wopal', agentPresetSelectable: true },
    }
    const selectMock = vi.fn(async (_sid: string, presetId: string) => ({ ok: true as const, value: presetId }))
    const bridge = {
      remote: {
        agentPresets: {
          list: vi.fn(async () => ({ ok: true as const, value: { presets: SAMPLE_ROSTER } })),
          select: selectMock,
          composed: vi.fn(async () => ({ ok: true as const, value: 'wopal' })),
          read: vi.fn(async (id: string) => ({ ok: true as const, value: { agentPreset: id, content: '[]\n' } })),
        },
        settings: {
          update: vi.fn(async () => ({ ok: true })),
        },
      },
    }

    const seat = new PresetSeatController(bridge, () => currentSession)
    await seat.load()
    expect(seat.store.getSnapshot().options.map(o => o.id)).not.toContain('fae')
    expect(seat.store.getSnapshot().options.map(o => o.id)).not.toContain('rook')
    expect(seat.store.getSnapshot().current).toBe('wopal')

    const outcome = await seat.select('standard')
    expect(outcome).toEqual({ kind: 'applied' })
    expect(selectMock).toHaveBeenCalledWith('sess-blank', 'standard')
    expect(seat.store.getSnapshot().current).toBe('standard')

    // Roster controller retains unfiltered names for read-only labels.
    const roster = new PresetRosterController(bridge)
    await roster.load()
    expect(roster.store.getSnapshot().options.map(o => o.id)).toContain('fae')
    expect(roster.store.getSnapshot().options.map(o => o.id)).toContain('rook')

    // Settings section filters fae/rook while rendering broken presets and supporting YAML view.
    const section = new PresetSectionController(bridge)
    await section.load()
    const sectionHtml = renderNode(AgentPresetsSettingsSection({
      useAgentPresetSection: hookOf(section.store.getSnapshot()),
      useDeveloperTools: hookOf(true),
      load: async () => {},
      view: async () => {},
      closeView: () => {},
      makeDefault: async () => {},
      startCreatorDraft: () => {},
    }))
    expect(sectionHtml).toContain('wopal(娲婆)')
    expect(sectionHtml).toContain('broken-one')
    expect(sectionHtml).not.toContain('fae(精怪仙子)')
    expect(sectionHtml).not.toContain('rook(守鸦)')

    // Local snapshot store notifies listeners and ignores identical values.
    const store = createLocalSnapshotStore(1)
    const calls: number[] = []
    const unsub = store.subscribe(() => calls.push(store.getSnapshot()))
    store.set(1)
    store.set(2)
    unsub()
    store.set(3)
    expect(calls).toEqual([2])
  })

  it('registers all 4 preset surfaces + create-plugin + wopal-agents settings section/icon with zero duplicate ids and cleans up on dispose', async () => {
    const registered: Array<{ name: string; id?: string; order?: number; inject?: unknown }> = []
    let settingsComponent: (() => ReactElement<WopalAgentsSectionProps>) | undefined
    const liveCatalog: ModelCatalogLike = { groups: [{ id: 'wopal', name: 'Wopal Gateway', models: [{ id: 'dynamic-model', name: 'Dynamic model' }] }], failures: [] }
    const catalogRemote = vi.fn(async () => ({ ok: true as const, value: liveCatalog }))
    const disposed: string[] = []
    const cleanups: Array<() => Promise<void> | void> = []

    const ctx = {
      slots: {
        inject: vi.fn((_slotName: string, fn: () => () => void) => fn()),
        register: vi.fn((opts: { name: string; id?: string; order?: number; inject?: unknown }, component: unknown) => {
          registered.push(opts)
          if (opts.name === 'settings.section' && opts.id === 'wopal-agents') settingsComponent = component as typeof settingsComponent
          const key = `${opts.name}:${opts.id ?? 'default'}`
          return () => { disposed.push(key) }
        }),
      },
      sessions: { list: { getSnapshot: () => ({ byId: { a: { id: 'a', cwd: '/active-space', retainedBy: { mainView: 1 } }, b: { id: 'b', cwd: '/other-space', retainedBy: { mainView: 0 } } } }), subscribe: () => () => {} } },
      remote: {
        models: { catalog: catalogRemote },
        agentPresets: { list: vi.fn(async () => ({ ok: true, value: { presets: SAMPLE_ROSTER } })) },
        settings: { update: vi.fn(async () => ({ ok: true })) },
        $on: vi.fn(() => () => {}),
      },
      configForms: {
        get: vi.fn(() => ({ getSnapshot: () => ({ value: { enabled: true } }), subscribe: () => () => {} })),
      },
      effect: vi.fn((fn: () => () => Promise<void> | void) => {
        cleanups.push(fn())
      }),
    }

    // Cordis passes `{}` as the second parameter (`config`).
    applyClient(ctx, {})

    const keys = registered.map(r => `${r.name}:${r.id ?? 'default'}`)
    expect(keys).toEqual([
      'conversation.hero.agentPreset:default',
      'conversation.input.left:agent-preset',
      'conversation.session.header.actions:agent-preset',
      'settings.section:agent-presets',
      'plugins.add.actions:create-plugin',
      'settings.section:wopal-agents',
      'settings.section.icon:wopal-agents',
    ])
    expect(new Set(keys).size).toBe(keys.length)
    // First 5 official replacement surfaces use slot-level `inject` factories.
    expect(registered.slice(0, 5).every(r => typeof r.inject === 'function')).toBe(true)
    const settings = settingsComponent!().props
    expect(await settings.loadModelCatalog()).toBe(liveCatalog)
    expect(catalogRemote).toHaveBeenCalledOnce()
    expect(settings.getCwd()).toBe('/active-space')
    const unsubscribe = settings.subscribeModelCatalog(() => {})
    expect(ctx.remote.$on).toHaveBeenCalledWith('llm/models-updated', expect.any(Function))
    unsubscribe()

    for (const cleanup of cleanups) await cleanup()
    expect(disposed).toEqual(keys)
  })

  it('built client bundle keeps only declared DSH host/external requires', () => {
    const bundle = readFileSync(resolve(PKG_ROOT, 'lib/client/index.js'), 'utf8')
    const requires = [...bundle.matchAll(/require\(["']([^"']+)["']\)/g)].map(m => m[1])
    expect(new Set(requires)).toEqual(new Set([
      'react',
      'react/jsx-runtime',
      '@deepseek-ai/dsh-client-ui-primitives/client',
    ]))
  })

  it('covers all 10 config fields and keeps the exact required experimental warning text', () => {
    expect(CONFIG_FIELD_META.map(m => m.name)).toEqual([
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
    ])
    expect(EXPERIMENTAL_WARNING_ZH).toBe(
      '实验功能：可能创建 Wopal 子会话，不遵循 Fae/Rook 角色装配及普通委派深度限制',
    )
  })
})


describe('Settings catalog and exact selection', () => {
  const catalog: ModelCatalogLike = {
    groups: [
      { id: 'other', name: 'Other provider', models: [{ id: 'same', name: 'Same name' }] },
      { id: 'wopal', name: 'Wopal Gateway', models: [{ id: 'same', name: 'Same name', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'xhigh', name: 'Extra high' }], defaultEffort: 'low' } }, { id: 'no-effort', name: 'Plain' }] },
    ], failures: [],
  }

  it('prioritizes Gateway, searches the real directory and preserves provider/model identity', () => {
    expect(modelGroups(catalog, '').map(g => g.id)).toEqual(['wopal', 'other'])
    expect(modelGroups(catalog, 'gateway').flatMap(g => g.models.map(m => m.id))).toEqual(['same', 'no-effort'])
    expect(modelGroups(catalog, 'plain').flatMap(g => g.models.map(m => m.id))).toEqual(['no-effort'])
    const model = catalog.groups[1]!.models[0]!
    expect(selectModelRoute('wopal', model, null, true)).toEqual({ provider: 'wopal', model: 'same', reasoningEffort: 'low' })
    expect(selectModelRoute('wopal', model, { provider: 'wopal', model: 'same', reasoningEffort: 'xhigh' }, true)).toEqual({ provider: 'wopal', model: 'same', reasoningEffort: 'xhigh' })
    expect(selectModelRoute('wopal', model, { provider: 'other', model: 'same', reasoningEffort: 'invalid' }, true)).toEqual({ provider: 'wopal', model: 'same', reasoningEffort: 'low' })
    expect(selectModelRoute('wopal', model, null, false)).toEqual({ provider: 'wopal', model: 'same' })
    expect(selectModelRoute('wopal', catalog.groups[1]!.models[1]!, null, true)).toEqual({ provider: 'wopal', model: 'no-effort' })
  })

  it('retains unavailable configured entries without allowing new forbidden grants', () => {
    const rows = capabilityChoices([
      { kind: 'tool', name: 'read', source: 'registered', available: true, scope: 'restricted-default' },
      { kind: 'tool', name: 'run_code', source: 'registered', available: true, scope: 'forbidden' },
      { kind: 'tool', name: 'apply_patch', source: 'registered', available: true, scope: 'task-grantable' },
    ], ['read', 'missing'], 'tool')
    expect(rows.map(r => [r.name, r.available, r.selected, r.canToggle])).toEqual([
      ['apply_patch', true, false, true], ['missing', false, true, true], ['read', true, true, true], ['run_code', true, false, false],
    ])
  })
})


/** Expand the existing Node React double and retain native control props for interaction checks. */
function nativeNodes(node: ReactNode): ReactElement<Record<string, any>>[] {
  if (Array.isArray(node)) return node.flatMap(nativeNodes)
  if (!isValidElement(node)) return []
  const element = node as ReactElement<Record<string, any>>
  if (typeof element.type === 'function') return nativeNodes((element.type as (props: Record<string, unknown>) => ReactNode)(element.props))
  return [element, ...nativeNodes(element.props.children)]
}

describe('Settings picker interactions', () => {
  const defaults = buildDefaultConfig('darwin')
  const snapshot: ConfigSnapshot = {
    effective: { ...defaults, faeModel: { provider: 'wopal', model: 'flash', reasoningEffort: 'high' }, compactionModel: { provider: 'wopal', model: 'flash' }, rookTools: ['read', 'unavailable'] },
    defaults, overrides: {}, overriddenFields: ['faeModel', 'compactionModel', 'rookTools'], revision: 'rev',
    diagnostic: { status: 'ok', writable: true, sources: [] },
    presetStatus: { wopal: { registered: true }, fae: { registered: true }, rook: { registered: true } },
  }
  const catalog: ModelCatalogLike = { groups: [{ id: 'wopal', name: 'Wopal Gateway', models: [
    { id: 'flash', name: 'Flash model', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }] } },
    { id: 'plain', name: 'Plain model' },
  ] }], failures: [] }
  const field = (name: string) => CONFIG_FIELD_META.find(m => m.name === name)!

  it('offers adapter efforts, saves an exact route, and omits effort for compaction', async () => {
    const save = vi.fn(async () => true)
    const reset = vi.fn(async () => true)
    const common = { snapshot, catalog, catalogLoading: false, disabled: false, save, reset }
    const fae = ModelRoutePicker({ meta: field('faeModel'), ...common })
    const nodes = nativeNodes(fae)
    const effort = nodes.find(n => n.type === 'select')!
    expect(effort.props.value).toBe('high')
    expect(nodes.filter(n => n.type === 'option').map(n => n.props.value)).toEqual(['', 'low', 'high'])
    effort.props.onChange({ target: { value: 'low' } })
    expect(save).toHaveBeenLastCalledWith('faeModel', { provider: 'wopal', model: 'flash', reasoningEffort: 'low' })
    const plain = nodes.find(n => n.type === 'button' && renderNode(n.props.children) === 'Plain model')!
    await plain.props.onClick()
    expect(save).toHaveBeenLastCalledWith('faeModel', { provider: 'wopal', model: 'plain' })
    const compaction = nativeNodes(ModelRoutePicker({ meta: field('compactionModel'), ...common }))
    expect(compaction.some(n => n.type === 'select')).toBe(false)
    const resetButton = compaction.find(n => n.type === 'button' && renderNode(n.props.children) === '恢复默认')!
    resetButton.props.onClick()
    expect(reset).toHaveBeenCalledWith('compactionModel')
  })

  it('removes missing entries only on explicit user selection and blocks forbidden entries', () => {
    const save = vi.fn(async () => true)
    const reset = vi.fn(async () => true)
    const report = { role: 'rook' as const, spaceRoot: '/space', skills: [], tools: [
      { kind: 'tool' as const, name: 'read', source: 'registered', available: true, scope: 'restricted-default' as const },
      { kind: 'tool' as const, name: 'apply_patch', source: 'registered', available: true, scope: 'task-grantable' as const },
      { kind: 'tool' as const, name: 'run_code', source: 'registered', available: true, scope: 'forbidden' as const },
    ] }
    const tree = nativeNodes(CapabilityPicker({ meta: field('rookTools'), snapshot, report, disabled: false, save, reset }))
    const checkbox = (name: string) => nativeNodes(tree.find(n => n.type === 'label' && renderNode(n.props.children).includes(name))!).find(n => n.type === 'input' && n.props.type === 'checkbox')!
    expect(checkbox('run_code').props.disabled).toBe(true)
    expect(checkbox('unavailable').props.checked).toBe(true)
    checkbox('apply_patch').props.onChange({ target: { checked: true } })
    expect(save).toHaveBeenLastCalledWith('rookTools', ['read', 'unavailable', 'apply_patch'])
    checkbox('unavailable').props.onChange({ target: { checked: false } })
    expect(save).toHaveBeenLastCalledWith('rookTools', ['read'])
  })
})
