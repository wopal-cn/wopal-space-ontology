/**
 * Client-side preset state controllers aligned with DSH 0.3.0-rc.1's official
 * `@deepseek-ai/dsh-client-ui-agent-preset` architecture.
 *
 * - `PresetSeatController`: drives the hero new-session chip and the composer
 *   chip (for started-but-unlocked sessions), filtering out restricted child
 *   roles (`fae`, `rook`) while preserving full Host selection, staging,
 *   blank-session sync, and refusal diagnostics.
 * - `PresetRosterController`: keeps the UNFILTERED roster for read-only
 *   display surfaces (`SessionHeaderPresetLabel` for historical `fae`/`rook`
 *   & child sessions, and `CreatePluginMenuItem` checking `cordis`).
 * - `PresetSectionController`: drives the Settings -> Agent presets page
 *   (default write + blank session sync + read-only YAML viewer + Coding Tools
 *   default reconciliation).
 */
import {
  DEFAULT_PRESET_SETTINGS_NS,
  HIDDEN_MAIN_SESSION_PRESETS,
  type ConfigSnapshot,
  type ModelRouteSelection,
} from '../shared/contract.js'
import {
  requiresCodingTools,
  resolveWopalAgentsApiUrl,
  type RosterPresetLike,
} from './preset-filter.js'

/** Minimal HostObservable / SnapshotStore compatible with `dsh-client-ui-slots`. */
export interface LocalSnapshotStore<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
  set(next: T): void
}

export function createLocalSnapshotStore<T>(initial: T): LocalSnapshotStore<T> {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => value,
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    set(next: T) {
      if (Object.is(value, next)) return
      value = next
      for (const listener of [...listeners]) {
        listener()
      }
    },
  }
}

export interface PresetOption {
  readonly id: string
  readonly name?: string
  readonly description?: string
}

export interface SessionProjectionSummaryLike {
  readonly agentPreset?: unknown
  readonly agentPresetSelectable?: unknown
  readonly sessionListMetadata?: { readonly blank?: unknown }
}

export interface SessionSummaryLike {
  readonly id: string
  readonly parentId?: string
  readonly cwd?: string
  readonly blank?: boolean
  readonly retainedBy?: Readonly<Record<string, number>>
  readonly projectionValues?: SessionProjectionSummaryLike
}

export interface RemoteAgentPresetsLike {
  readonly list?: () => Promise<
    | { ok: true; value?: { presets?: RosterPresetLike[] } }
    | { ok: false; error?: { code?: string; message?: string } }
    | { presets?: RosterPresetLike[] }
    | RosterPresetLike[]
  >
  readonly composed?: (sessionId: string) => Promise<
    | { ok: true; value: string | null }
    | { ok: false; error?: { message?: string } }
  >
  readonly select?: (sessionId: string, presetId: string) => Promise<
    | { ok: true; value: string }
    | { ok: false; error?: { message?: string; details?: Record<string, unknown> } }
  >
  readonly read?: (presetId: string) => Promise<
    | { ok: true; value: { agentPreset: string; content: string; name?: string; description?: string } }
    | { ok: false; error?: { message?: string } }
  >
}

export interface RemoteSettingsLike {
  readonly update?: (
    ns: string,
    patch: Record<string, unknown>,
    expectedRevision?: number,
  ) => Promise<{ ok: boolean; error?: { message: string } }>
}

export interface ClientPresetHostBridge {
  readonly remote?: {
    readonly agentPresets?: RemoteAgentPresetsLike
    readonly settings?: RemoteSettingsLike
  }
  readonly configForms?: {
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
}

export type RosterReadResult =
  | { readonly ok: true; readonly presets: readonly RosterPresetLike[] }
  | { readonly ok: false; readonly error: string }

export async function readHostPresetRoster(bridge: ClientPresetHostBridge): Promise<RosterReadResult> {
  try {
    const raw = await bridge.remote?.agentPresets?.list?.()
    if (!raw) return { ok: true, presets: [] }
    if (Array.isArray(raw)) return { ok: true, presets: raw }
    if ('ok' in raw) {
      if (!raw.ok) {
        if (raw.error?.code === 'gateway/invocation-unavailable') return { ok: true, presets: [] }
        return { ok: false, error: raw.error?.message ?? 'Failed to load agent presets.' }
      }
      return { ok: true, presets: raw.value?.presets ?? [] }
    }
    return { ok: true, presets: raw.presets ?? [] }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) }
  }
}

export async function writeHostDefaultPreset(
  bridge: ClientPresetHostBridge,
  id: string,
  expectedRevision?: number,
): Promise<string | undefined> {
  const response = await bridge.remote?.settings?.update?.(
    DEFAULT_PRESET_SETTINGS_NS,
    { selectedDefault: id },
    expectedRevision,
  )
  if (!response) return 'Settings service unavailable.'
  return response.ok ? undefined : response.error?.message ?? 'Failed to save default preset.'
}

function toPresetOptions(
  presets: readonly RosterPresetLike[],
  excludeRestricted: boolean,
): PresetOption[] {
  return presets
    .filter(preset => preset.broken === undefined && (!excludeRestricted || !HIDDEN_MAIN_SESSION_PRESETS.has(preset.id)))
    .map(preset => ({
      id: preset.id,
      ...(preset.name === undefined ? {} : { name: preset.name }),
      ...(preset.description === undefined ? {} : { description: preset.description }),
    }))
}

export interface PresetSeatState {
  readonly options: readonly PresetOption[]
  readonly current: string
  readonly error: string | { readonly preset: PresetOption; readonly reason: string } | null
  readonly busy: boolean
  readonly introduce: boolean
}

const INITIAL_SEAT_STATE: PresetSeatState = {
  options: [],
  current: '',
  error: null,
  busy: false,
  introduce: false,
}

export interface PresetStage {
  id: string | undefined
  introduce: boolean
}

export type PresetApplyOutcome =
  | { readonly kind: 'applied' | 'staged' | 'unchanged' }
  | { readonly kind: 'refused'; readonly reason: string }

const UNCHANGED: PresetApplyOutcome = { kind: 'unchanged' }

function sessionRecordedPreset(session: SessionSummaryLike | undefined): string | undefined {
  const value = session?.projectionValues?.agentPreset
  return typeof value === 'string' ? value : undefined
}

/**
 * Stages the next session's preset and applies it to blank sessions, or
 * switches an unlocked started session directly — matching DSH's official
 * `AgentPresetSeatController`, while hiding `fae`/`rook` from selection menus.
 */
export class PresetSeatController {
  readonly store: LocalSnapshotStore<PresetSeatState> = createLocalSnapshotStore(INITIAL_SEAT_STATE)
  private fallback = ''
  private composed: { readonly sessionId: string; readonly preset: string } | undefined
  private loadGeneration = 0
  private pendingSelection: Promise<undefined> | undefined

  constructor(
    private readonly bridge: ClientPresetHostBridge,
    private readonly currentSession: () => SessionSummaryLike | undefined,
    private readonly staged: PresetStage = { id: undefined, introduce: false },
  ) {}

  private set(patch: Partial<PresetSeatState>): void {
    this.store.set({ ...this.store.getSnapshot(), ...patch })
  }

  private clearStage(): void {
    this.staged.id = undefined
    this.staged.introduce = false
  }

  async load(): Promise<void> {
    const generation = ++this.loadGeneration
    const roster = await readHostPresetRoster(this.bridge)
    if (generation !== this.loadGeneration) return
    if (!roster.ok) {
      const announced = this.store.getSnapshot().error
      if (typeof announced !== 'object' || announced === null) this.set({ error: roster.error })
      return
    }
    const options = toPresetOptions(roster.presets, true)
    const defaultRow = roster.presets.find(p => p.isDefault && p.broken === undefined && !HIDDEN_MAIN_SESSION_PRESETS.has(p.id))
    this.fallback = defaultRow?.id ?? options[0]?.id ?? ''

    const session = this.currentSession()
    if (session !== undefined && sessionRecordedPreset(session) === undefined) {
      const preset = await this.readComposed(session.id)
      if (generation !== this.loadGeneration) return
      this.composed = preset === undefined ? undefined : { sessionId: session.id, preset }
    }

    const error = this.store.getSnapshot().error
    this.set({
      options,
      current: this.shown(session),
      error: typeof error === 'object' ? error : null,
      introduce: this.staged.introduce,
    })
    await this.apply()
  }

  private async readComposed(sessionId: string): Promise<string | undefined> {
    try {
      const result = await this.bridge.remote?.agentPresets?.composed?.(sessionId)
      return result?.ok && result.value !== null ? result.value : undefined
    } catch {
      return undefined
    }
  }

  private shown(session: SessionSummaryLike | undefined): string {
    return this.staged.id ?? (session === undefined ? this.fallback : this.presetOfSession(session) ?? '')
  }

  private presetOfSession(session: SessionSummaryLike): string | undefined {
    return sessionRecordedPreset(session) ?? (this.composed?.sessionId === session.id ? this.composed.preset : undefined)
  }

  async select(id: string): Promise<PresetApplyOutcome> {
    if (this.store.getSnapshot().busy) return UNCHANGED
    const session = this.currentSession()
    if (session !== undefined && !session.blank) {
      if (session.projectionValues?.agentPresetSelectable !== true || this.presetOfSession(session) === id) {
        return UNCHANGED
      }
      return await this.commit(session, id)
    }
    this.stage(id)
    return await this.apply()
  }

  stage(id: string, introduce = false): void {
    this.staged.id = id
    this.staged.introduce = introduce
    this.set({ current: id, error: null, introduce })
  }

  dismissRefusal(refusal: PresetSeatState['error']): void {
    if (refusal !== null && typeof refusal === 'object' && this.store.getSnapshot().error === refusal) {
      this.set({ error: refusal.reason })
    }
  }

  blankSessionId(): string | undefined {
    const session = this.currentSession()
    return session?.blank === true ? session.id : undefined
  }

  async syncBlankSession(expectedSessionId: string, id: string): Promise<string | undefined> {
    while (this.pendingSelection !== undefined) await this.pendingSelection
    const session = this.currentSession()
    if (session === undefined || !session.blank || session.id !== expectedSessionId) return undefined
    this.stage(id)
    const outcome = await this.apply()
    return outcome.kind === 'refused' ? outcome.reason : undefined
  }

  introduced(): void {
    if (!this.store.getSnapshot().introduce) return
    this.staged.introduce = false
    this.set({ introduce: false })
  }

  async apply(): Promise<PresetApplyOutcome> {
    if (this.store.getSnapshot().busy) return UNCHANGED
    const staged = this.staged.id
    const session = this.currentSession()
    if (staged === undefined) {
      const current = this.shown(session)
      if (current !== this.store.getSnapshot().current) this.set({ current })
      return UNCHANGED
    }
    if (session === undefined) return { kind: 'staged' }
    if (!session.blank || sessionRecordedPreset(session) === staged) {
      this.clearStage()
      return UNCHANGED
    }
    this.clearStage()
    return await this.commit(session, staged)
  }

  private async commit(session: SessionSummaryLike, id: string): Promise<PresetApplyOutcome> {
    let resolveDone!: () => void
    this.pendingSelection = new Promise<undefined>((resolve) => {
      resolveDone = () => resolve(undefined)
    })
    const refuse = (reason: string): PresetApplyOutcome => {
      this.set({
        error: { reason, preset: this.store.getSnapshot().options.find(opt => opt.id === id) ?? { id } },
        current: this.staged.id ?? this.presetOfSession(session) ?? '',
      })
      return { kind: 'refused', reason }
    }
    try {
      this.set({ busy: true, error: null })
      const selectFn = this.bridge.remote?.agentPresets?.select
      if (!selectFn) return refuse('Agent preset selection service is unavailable.')
      const result = await selectFn(session.id, id)
      if (!result.ok) {
        const details = result.error?.details
        const reason = details && typeof details.reason === 'string'
          ? details.reason
          : result.error?.message ?? 'Failed to switch agent preset.'
        return refuse(reason)
      }
      this.composed = { sessionId: session.id, preset: result.value }
      this.set({ current: this.staged.id ?? result.value })
      return result.value === id ? { kind: 'applied' } : UNCHANGED
    } catch (err) {
      return refuse(err instanceof Error ? err.message : String(err))
    } finally {
      this.pendingSelection = undefined
      this.set({ busy: false })
      resolveDone()
    }
  }
}

export interface PresetRosterState {
  readonly status: 'idle' | 'loading' | 'ready' | 'unavailable' | 'error'
  readonly error: string | null
  /** Unfiltered healthy options (including `fae`/`rook`) for read-only labels and Creator checks. */
  readonly options: readonly PresetOption[]
}

const INITIAL_ROSTER_STATE: PresetRosterState = {
  status: 'idle',
  error: null,
  options: [],
}

/** Read-only full roster store for `SessionHeaderPresetLabel` and `CreatePluginMenuItem`. */
export class PresetRosterController {
  readonly store: LocalSnapshotStore<PresetRosterState> = createLocalSnapshotStore(INITIAL_ROSTER_STATE)

  constructor(private readonly bridge: ClientPresetHostBridge) {}

  async load(): Promise<void> {
    const before = this.store.getSnapshot()
    if (before.status === 'loading') return
    this.store.set({ ...before, status: 'loading', error: null })
    const roster = await readHostPresetRoster(this.bridge)
    if (!roster.ok) {
      this.store.set({ ...this.store.getSnapshot(), status: 'error', error: roster.error })
      return
    }
    if (roster.presets.length === 0) {
      this.store.set({ status: 'unavailable', error: null, options: [] })
      return
    }
    this.store.set({
      status: 'ready',
      error: null,
      options: toPresetOptions(roster.presets, false),
    })
  }
}

export interface PresetViewDocument {
  readonly id: string
  readonly title: string
  readonly content: string
}

export interface PresetSectionState {
  readonly status: 'idle' | 'loading' | 'ready' | 'error'
  readonly error: string | null
  readonly saving: boolean
  readonly rows: readonly RosterPresetLike[]
  readonly view: PresetViewDocument | null
}

const INITIAL_SECTION_STATE: PresetSectionState = {
  status: 'idle',
  error: null,
  saving: false,
  rows: [],
  view: null,
}

/** Settings section controller aligned with official `AgentPresetSectionController`. */
export class PresetSectionController {
  readonly store: LocalSnapshotStore<PresetSectionState> = createLocalSnapshotStore(INITIAL_SECTION_STATE)
  private loading: Promise<void> | undefined
  private pendingSave: Promise<void> | undefined
  private viewRequest = 0

  constructor(private readonly bridge: ClientPresetHostBridge) {}

  private set(patch: Partial<PresetSectionState>): void {
    this.store.set({ ...this.store.getSnapshot(), ...patch })
  }

  load(): Promise<void> {
    return this.loading ??= this.readRoster().finally(() => {
      this.loading = undefined
    })
  }

  private async readRoster(): Promise<void> {
    const roster = await readHostPresetRoster(this.bridge)
    if (!roster.ok) {
      this.set({ status: 'error', error: roster.error })
      return
    }
    this.set({ status: 'ready', error: null, rows: roster.presets })
  }

  async view(id: string): Promise<void> {
    const request = ++this.viewRequest
    this.set({ error: null, view: null })
    try {
      const readFn = this.bridge.remote?.agentPresets?.read
      if (!readFn) throw new Error('Preset composition viewer is unavailable.')
      const result = await readFn(id)
      if (request !== this.viewRequest) return
      if (!result.ok) throw new Error(result.error?.message ?? 'Failed to read preset configuration.')
      this.set({
        view: {
          id,
          title: result.value.name ?? id,
          content: result.value.content,
        },
      })
    } catch (err) {
      if (request === this.viewRequest) {
        this.set({ error: err instanceof Error ? err.message : String(err) })
      }
    }
  }

  closeView(): void {
    this.viewRequest += 1
    this.set({ view: null })
  }

  async makeDefault(id: string, sync?: (id: string) => Promise<string | undefined>): Promise<void> {
    await this.save(() => writeHostDefaultPreset(this.bridge, id), sync)
  }

  async reconcileCodingTools(shouldReset: () => boolean): Promise<void> {
    while (this.pendingSave !== undefined) await this.pendingSave
    if (!shouldReset()) return
    const settings = this.bridge.configForms?.get?.(DEFAULT_PRESET_SETTINGS_NS)?.getSnapshot()
    if (!settings || settings.status !== 'ready' || !settings.writable || settings.revision === undefined) return
    await this.load()
    if (!shouldReset() || this.store.getSnapshot().status !== 'ready') return
    const rows = this.store.getSnapshot().rows
    const currentDefault = rows.find(row => row.isDefault)
    if (!currentDefault || !requiresCodingTools(currentDefault)) return
    if (!rows.some(row => row.id === 'standard' && row.broken === undefined)) {
      this.set({ error: 'Standard mode is unavailable. Restore it or choose another available mode.' })
      return
    }
    await this.save(() => writeHostDefaultPreset(this.bridge, 'standard', settings.revision))
  }

  private async save(
    write: () => Promise<string | undefined>,
    sync?: (id: string) => Promise<string | undefined>,
  ): Promise<void> {
    if (this.store.getSnapshot().saving) return
    let resolveSave!: () => void
    this.pendingSave = new Promise<void>((resolve) => {
      resolveSave = resolve
    })
    this.set({ saving: true, error: null })
    try {
      const writeError = await write()
      await this.load()
      if (writeError !== undefined) throw new Error(writeError)
      const selected = this.store.getSnapshot().rows.find(row => row.isDefault)
      if (selected !== undefined) {
        const syncError = await sync?.(selected.id)
        if (syncError !== undefined) throw new Error(syncError)
      }
    } catch (err) {
      this.set({ error: err instanceof Error ? err.message : String(err) })
    } finally {
      this.pendingSave = undefined
      this.set({ saving: false })
      resolveSave()
    }
  }
}

/** Read the effective role default from the existing protected configuration API. */
export class WopalModelDefaultController {
  readonly store: LocalSnapshotStore<ModelRouteSelection | null | undefined> = createLocalSnapshotStore<ModelRouteSelection | null | undefined>(undefined)
  private inflight: Promise<void> | undefined
  private generation = 0

  acceptSnapshot(snapshot: ConfigSnapshot): void {
    this.generation++
    this.store.set(snapshot.effective.wopalModel ?? null)
  }

  load(): Promise<void> {
    return this.inflight ??= this.fetchDefault(this.generation).finally(() => {
      this.inflight = undefined
    })
  }

  private async fetchDefault(generation: number): Promise<void> {
    if (typeof fetch !== 'function') return
    try {
      const res = await fetch(resolveWopalAgentsApiUrl('/config'), { credentials: 'same-origin' })
      if (!res.ok) return
      const snap = await res.json() as ConfigSnapshot
      if (this.generation === generation) this.store.set(snap.effective?.wopalModel ?? null)
    } catch {
      // Keep the last known effective configuration when offline.
    }
  }
}
