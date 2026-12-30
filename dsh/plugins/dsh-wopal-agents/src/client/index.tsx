/**
 * Browser entrypoint for `@wopal/dsh-wopal-agents`.
 *
 * Replaces all four official `ui-agent-preset` surfaces (plus `create-plugin`)
 * disabled by `cordis.patch.yml`, using the exact DSH 0.3.0-rc.1 slot `inject`
 * protocol, per-session seat controllers, and official UI primitives, and mounts
 * the dedicated `wopal-agents` settings section + icon.
 */
import { createElement } from 'react'
import { DEFAULT_PRESET_SETTINGS_NS, PLUGIN_ENTRY_ID } from '../shared/contract.js'
import { WopalAgentsIcon, WopalAgentsSection, type WopalAgentsSectionProps } from './WopalAgentsSection.js'
import type { ModelCatalogLike } from './settings-options.js'
import { bindRoleDefaultModelView, type ModelDirectoryLike } from './model-default-view.js'
import {
  PresetRosterController,
  PresetSeatController,
  PresetSectionController,
  WopalModelDefaultController,
  createLocalSnapshotStore,
  type ClientPresetHostBridge,
  type LocalSnapshotStore,
  type PresetStage,
  type SessionSummaryLike,
} from './preset-seat-store.js'
import {
  AgentPresetsSettingsSection,
  ComposerAgentPresetSeat,
  CreatePluginActionItem,
  HeroAgentPresetSeat,
  SessionHeaderPresetLabel,
} from './preset-surfaces.js'

export const name = PLUGIN_ENTRY_ID

export const inject = [
  'slots',
  'sessions',
  'locale',
  'remote',
  'remote.agentPresets',
  'remote.models',
  'remote.settings',
  'configForms',
  'uiResponsive',
  'uiWorkspace',
]

/** Priority below official `ui-agent-preset` (0) so transient overlap during hot sync never collides. */
const REPLACEMENT_SLOT_PRIORITY = -10

interface SlotsLike {
  inject: (slotName: string, registerFn: () => () => void) => () => void
  register: (options: Record<string, unknown>, component: unknown) => () => void
}

interface SessionBindingLike {
  readonly sessionId: string
  readonly session?: {
    getSnapshot: () => { readonly blank: boolean }
    subscribe: (listener: () => void) => () => void
    projections: {
      faceOf: (key: string) => {
        getSnapshot: () => unknown
        subscribe: (listener: () => void) => () => void
      }
    }
  }
  readonly ctx?: {
    effect?: (fn: () => () => void, label?: string) => () => Promise<void> | void
  }
}

interface ModelDirectoriesLike {
  directoryFor: (sessionId: string) => ModelDirectoryLike
}

interface SessionsServiceLike {
  readonly list?: {
    getSnapshot: () => { byId: Readonly<Record<string, SessionSummaryLike | undefined>> }
    subscribe: (listener: () => void) => () => void
  }
  readonly binding?: (sessionId: string) => SessionBindingLike | undefined
  readonly retainInfo?: (sessionId: string) => {
    getSnapshot: () => { retainedBy?: Readonly<Record<string, number>> }
  }
}

interface ObservableBoolLike {
  getSnapshot: () => boolean
  subscribe: (listener: () => void) => () => void
}

interface ConfigFormsLike {
  readonly developerTools?: {
    readonly enabled?: ObservableBoolLike
  }
  readonly get?: (ns: string) => {
    getSnapshot: () => {
      status?: string
      writable?: boolean
      revision?: number
      value?: Record<string, unknown>
    }
    subscribe?: (listener: () => void) => () => void
  }
}

interface UiWorkspaceLike {
  readonly startSession?: (
    workspace?: unknown,
    opts?: { clearPreviousDraft?: boolean; agentPreset?: string },
  ) => void
}

function readService(ctx: Record<string, unknown>, key: string): unknown {
  const getter = ctx.get
  if (typeof getter === 'function') {
    return (getter as (name: string) => unknown).call(ctx, key)
  }
  return ctx[key]
}

function isZhHostLocale(): boolean {
  if (typeof document !== 'undefined') {
    const lang = document.documentElement?.lang?.toLowerCase()
    if (lang) return lang.startsWith('zh')
  }
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    return navigator.language.toLowerCase().startsWith('zh')
  }
  return true
}

/**
 * Cordis browser plugin entrypoint. Never treat the second argument as a
 * services override because Cordis passes the plugin config object there.
 */
export function apply(ctx: Record<string, unknown>, _config?: unknown): void {
  const slots = readService(ctx, 'slots') as SlotsLike | undefined
  if (!slots) return

  const sessions = readService(ctx, 'sessions') as SessionsServiceLike | undefined
  const remote = readService(ctx, 'remote') as (ClientPresetHostBridge['remote'] & {
    $on?: (event: string, listener: (ns: string) => void) => () => void
    models?: { catalog(): Promise<{ ok: true; value: ModelCatalogLike } | { ok: false; error: { message: string } }> }
  }) | undefined
  const configForms = readService(ctx, 'configForms') as ConfigFormsLike | undefined
  const uiWorkspace = readService(ctx, 'uiWorkspace') as UiWorkspaceLike | undefined
  const hostBridge: ClientPresetHostBridge = { remote, configForms }

  const toolsSettings = configForms?.get?.('ui-settings')
  const presetSettings = configForms?.get?.(DEFAULT_PRESET_SETTINGS_NS)
  const fallbackDevTools: LocalSnapshotStore<boolean> = createLocalSnapshotStore(
    toolsSettings?.getSnapshot?.().value?.enabled !== false,
  )
  const developerTools: ObservableBoolLike = configForms?.developerTools?.enabled ?? fallbackDevTools

  let active = true
  const codingToolsDisabled = (): boolean => active && toolsSettings?.getSnapshot?.().value?.enabled === false

  const rosterController = new PresetRosterController(hostBridge)
  const sectionController = new PresetSectionController(hostBridge)
  const wopalModelController = new WopalModelDefaultController()
  const staged: PresetStage = { id: undefined, introduce: false }

  const seats = new WeakMap<SessionBindingLike, PresetSeatController>()
  const liveSeats = new Set<PresetSeatController>()
  const boundSeatDisposers = new Set<() => Promise<void> | void>()
  const unboundSeat = new PresetSeatController(hostBridge, () => undefined, staged)

  const seatFor = (binding: SessionBindingLike): PresetSeatController => {
    const existing = seats.get(binding)
    if (existing !== undefined) return existing
    const seat = new PresetSeatController(hostBridge, () => {
      if (sessions?.binding?.(binding.sessionId) !== binding) return undefined
      const summary = sessions?.list?.getSnapshot().byId[binding.sessionId]
      const retained = sessions?.retainInfo?.(binding.sessionId)?.getSnapshot().retainedBy?.mainView
      const isMain = retained === undefined ? (summary?.retainedBy?.mainView ?? 0) > 0 : retained > 0
      return summary !== undefined && isMain ? summary : undefined
    }, staged)
    seats.set(binding, seat)
    liveSeats.add(seat)
    const subscribeList = sessions?.list?.subscribe
    if (subscribeList) {
      const stopList = subscribeList(() => { void seat.apply() })
      const cleanup = () => {
        stopList()
        seats.delete(binding)
        liveSeats.delete(seat)
        boundSeatDisposers.delete(disposeRef)
      }
      const disposeRef = binding.ctx?.effect
        ? binding.ctx.effect(() => cleanup, 'wopal-agents:seat-binding')
        : cleanup
      boundSeatDisposers.add(disposeRef)
    }
    return seat
  }

  const mainBlank = (): SessionSummaryLike | undefined => {
    const byId = sessions?.list?.getSnapshot().byId
    if (!byId) return undefined
    return Object.values(byId).find(
      (session): session is SessionSummaryLike =>
        session !== undefined && session.blank === true && (session.retainedBy?.mainView ?? 0) > 0,
    )
  }

  const mainBlankSeat = (): PresetSeatController | undefined => {
    const summary = mainBlank()
    const binding = summary === undefined ? undefined : sessions?.binding?.(summary.id)
    return binding === undefined ? undefined : seatFor(binding)
  }

  const captureBlankSessionSync = (): ((id: string) => Promise<string | undefined>) => {
    const summary = mainBlank()
    const binding = summary === undefined ? undefined : sessions?.binding?.(summary.id)
    const seat = binding === undefined ? undefined : seatFor(binding)
    const sessionId = seat?.blankSessionId()
    return async (id: string) => {
      if (seat === undefined || sessionId === undefined || binding === undefined || seats.get(binding) !== seat) {
        return undefined
      }
      return await seat.syncBlankSession(sessionId, id)
    }
  }

  const startCreatorDraft = uiWorkspace?.startSession
    ? () => {
        const listed = mainBlank()?.projectionValues?.agentPreset
        if (typeof listed !== 'string' || listed === 'cordis') {
          (mainBlankSeat() ?? unboundSeat).stage('cordis', true)
        }
        uiWorkspace.startSession?.(undefined, { clearPreviousDraft: false, agentPreset: 'cordis' })
      }
    : undefined

  // Refresh stores when settings update, Coding Tools toggles, or connection resets.
  const runtimeDisposers: Array<() => void> = []
  // The official composer and /model share modelDirectories. Bind only the
  // current materialized blank main sessions, and release on scope/service
  // disposal. A disabled official model UI must not disable the preset UI.
  const injectServices = ctx.inject
  if (typeof injectServices === 'function') {
    (injectServices as (keys: string[], setup: (scope: Record<string, unknown>) => void) => void).call(
      ctx, ['modelDirectories'], scope => {
        const directories = readService(scope, 'modelDirectories') as ModelDirectoriesLike
        const views = new Map<SessionBindingLike, () => void>()
        const sync = (): void => {
          const wanted = new Set<SessionBindingLike>()
          for (const row of Object.values(sessions?.list?.getSnapshot().byId ?? {})) {
            if (!row?.blank || (row.retainedBy?.mainView ?? 0) === 0 || row.parentId) continue
            const binding = sessions?.binding?.(row.id)
            if (!binding?.session) continue
            wanted.add(binding)
            if (views.has(binding)) continue
            const session = binding.session
            const off = bindRoleDefaultModelView(directories.directoryFor(row.id), {
              blank: session,
              preset: session.projections.faceOf('agentPreset'),
              projected: session.projections.faceOf('modelSelection'),
              role: wopalModelController.store,
            })
            views.set(binding, off)
            void wopalModelController.load()
          }
          for (const [binding, off] of views) {
            if (wanted.has(binding)) continue
            views.delete(binding)
            off()
          }
        }
        const effect = scope.effect as ((fn: () => () => void, label?: string) => void)
        effect.call(scope, () => {
          const offList = sessions?.list?.subscribe(sync)
          sync()
          return () => {
            offList?.()
            for (const off of views.values()) off()
            views.clear()
          }
        }, 'wopal-agents:role-model-view')
      },
    )
  }
  let reconcileRequested = 0
  let reconcilePending: Promise<void> | undefined
  const reconcile = (): void => {
    reconcileRequested += 1
    reconcilePending ??= Promise.resolve().then(async () => {
      try {
        for (;;) {
          const rev = reconcileRequested
          await sectionController.reconcileCodingTools(codingToolsDisabled)
          if (!active || reconcileRequested === rev) return
        }
      } finally {
        reconcilePending = undefined
      }
    })
  }
  const refreshAll = (): void => {
    void rosterController.load()
    if (sectionController.store.getSnapshot().status !== 'idle') void sectionController.load()
    void unboundSeat.load()
    for (const seat of liveSeats) void seat.load()
    void wopalModelController.load()
    reconcile()
  }

  if (developerTools.subscribe) {
    runtimeDisposers.push(developerTools.subscribe(() => {
      if (developerTools.getSnapshot()) return
      staged.id = undefined
      staged.introduce = false
      void unboundSeat.apply()
      for (const seat of liveSeats) void seat.apply()
    }))
  }
  if (toolsSettings?.subscribe) {
    runtimeDisposers.push(toolsSettings.subscribe(() => {
      fallbackDevTools.set(toolsSettings.getSnapshot().value?.enabled !== false)
      reconcile()
    }))
  }
  if (presetSettings?.subscribe) {
    runtimeDisposers.push(presetSettings.subscribe(reconcile))
  }
  if (typeof remote?.$on === 'function') {
    runtimeDisposers.push(remote.$on('settings/document-updated', (ns) => {
      if (ns === DEFAULT_PRESET_SETTINGS_NS) refreshAll()
      else void wopalModelController.load()
    }))
  }
  const onEvent = ctx.on
  if (typeof onEvent === 'function') {
    const offReset = (onEvent as (event: string, listener: () => void) => (() => void) | undefined).call(
      ctx,
      'connection/reset',
      refreshAll,
    )
    if (typeof offReset === 'function') runtimeDisposers.push(offReset)
  }
  reconcile()

  const seatInjected = (sessionId: string | undefined) => {
    const binding = sessionId === undefined ? undefined : sessions?.binding?.(sessionId)
    const seat = binding === undefined ? unboundSeat : seatFor(binding)
    return {
      hooks: {
        agentPresetSeat: seat.store,
        developerTools,
      },
      load: async () => {
        await Promise.all([seat.load(), wopalModelController.load()])
      },
      select: async (id: string) => {
        const outcome = await seat.select(id)
        return outcome.kind === 'refused' ? outcome.reason : undefined
      },
      dismissRefusal: (error: Parameters<PresetSeatController['dismissRefusal']>[0]) => {
        seat.dismissRefusal(error)
      },
    }
  }

  const slotDisposers: Array<() => void> = []

  // 1. Hero new-session preset picker (only picker shown on the new-session screen).
  slotDisposers.push(slots.inject('conversation.hero.agentPreset', () => slots.register({
    name: 'conversation.hero.agentPreset',
    priority: REPLACEMENT_SLOT_PRIORITY,
    inject: seatInjected,
  }, HeroAgentPresetSeat)))

  // 2. Composer preset picker (ONLY rendered for started sessions with unlocked preset).
  slotDisposers.push(slots.inject('conversation.input.left', () => slots.register({
    name: 'conversation.input.left',
    id: 'agent-preset',
    priority: REPLACEMENT_SLOT_PRIORITY,
    inject: (sessionId: string) => seatInjected(sessionId),
  }, ComposerAgentPresetSeat)))

  // 3. Read-only header label (uses unfiltered roster so historical fae/rook keep identity).
  slotDisposers.push(slots.inject('conversation.session.header.actions', () => slots.register({
    name: 'conversation.session.header.actions',
    id: 'agent-preset',
    order: -10,
    priority: REPLACEMENT_SLOT_PRIORITY,
    inject: () => ({
      hooks: { agentPresets: rosterController.store },
      load: () => rosterController.load(),
    }),
  }, SessionHeaderPresetLabel)))

  // 4. Settings -> Agent presets section (id: agent-presets, order: 20).
  slotDisposers.push(slots.inject('settings.section', () => slots.register({
    name: 'settings.section',
    id: 'agent-presets',
    order: 20,
    priority: REPLACEMENT_SLOT_PRIORITY,
    label: () => (isZhHostLocale() ? 'Agent 预设' : 'Agent presets'),
    inject: () => ({
      hooks: {
        agentPresetSection: sectionController.store,
        developerTools,
      },
      load: () => sectionController.load(),
      view: (id: string) => sectionController.view(id),
      closeView: () => { sectionController.closeView() },
      makeDefault: (id: string) => sectionController.makeDefault(id, captureBlankSessionSync()),
      ...(startCreatorDraft === undefined ? {} : { startCreatorDraft }),
    }),
  }, AgentPresetsSettingsSection)))

  // 5. Creator menu entry (`plugins.add.actions`, id: create-plugin).
  slotDisposers.push(slots.inject('plugins.add.actions', () => slots.register({
    name: 'plugins.add.actions',
    id: 'create-plugin',
    priority: REPLACEMENT_SLOT_PRIORITY,
    inject: () => ({
      hooks: { agentPresets: rosterController.store },
      load: () => rosterController.load(),
      startCreatorDraft: startCreatorDraft ?? (() => {}),
    }),
  }, CreatePluginActionItem)))

  // Settings use the official model catalog (including Ellamaka's Gateway adapter),
  // never a direct Gateway client or a separate model store/configuration.
  const settingsProps: WopalAgentsSectionProps = {
    loadModelCatalog: async () => {
      if (!remote?.models) throw new Error('DSH 模型目录服务不可用')
      const response = await remote.models.catalog()
      if (!response.ok) throw new Error(response.error.message)
      return response.value
    },
    subscribeModelCatalog: refresh => {
      const disposers = ['llm/adapters-updated', 'llm/models-updated', 'settings/document-updated', 'credentials/record-updated', 'credentials/reference-updated']
        .map(event => remote?.$on?.(event, refresh)).filter((off): off is () => void => typeof off === 'function')
      if (typeof ctx.on === 'function') {
        const off = (ctx.on as (event: string, listener: () => void) => (() => void) | undefined).call(ctx, 'connection/reset', refresh)
        if (typeof off === 'function') disposers.push(off)
      }
      return () => { for (const off of disposers) off() }
    },
    getCwd: () => {
      const rows = Object.values(sessions?.list?.getSnapshot().byId ?? {}).filter((row): row is SessionSummaryLike => row !== undefined && (row.retainedBy?.mainView ?? 0) > 0)
      return rows.length === 1 ? rows[0]?.cwd : undefined
    },
    onConfigSnapshot: snap => wopalModelController.acceptSnapshot(snap),
  }

  // 6. Dedicated Wopal Agents settings page (`settings.section`, id: wopal-agents, order: 25) + icon.
  slotDisposers.push(slots.inject('settings.section', () => slots.register({
    name: 'settings.section',
    id: 'wopal-agents',
    order: 25,
    label: () => 'Wopal Agents',
  }, () => createElement(WopalAgentsSection, settingsProps))))

  slotDisposers.push(slots.inject('settings.section.icon', () => slots.register({
    name: 'settings.section.icon',
    id: 'wopal-agents',
  }, (props: { size?: number; active?: boolean }) => createElement(WopalAgentsIcon, props))))

  if (typeof ctx.effect === 'function') {
    (ctx as { effect: (fn: () => () => Promise<void> | void, label?: string) => void }).effect(() => async () => {
      active = false
      for (const dispose of slotDisposers) dispose()
      for (const dispose of runtimeDisposers) dispose()
      await Promise.all([...boundSeatDisposers].map(dispose => dispose()))
      await reconcilePending
    }, 'wopal-agents:client-surfaces')
  }
}
