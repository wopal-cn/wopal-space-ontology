import type { ModelRouteSelection } from '../shared/contract.js'
import type { LocalSnapshotStore } from './preset-seat-store.js'
import type { CatalogGroup } from './settings-options.js'

type Observable<T> = Pick<LocalSnapshotStore<T>, 'getSnapshot' | 'subscribe'>

/** Public ModelDirectory store face of the locked DSH client version. */
export interface ModelDirectoryView {
  readonly current: ModelRouteSelection | null
  readonly retainedEffort?: string
  readonly routable: boolean | null
  readonly groups: readonly CatalogGroup[]
  readonly status: 'idle' | 'loading' | 'ready' | 'selecting' | 'error'
  readonly pending: ModelRouteSelection | null
}

export interface ModelDirectoryLike {
  readonly store: LocalSnapshotStore<ModelDirectoryView>
  load(): Promise<unknown>
}

export interface RoleModelViewInputs {
  readonly blank: Observable<{ readonly blank: boolean }>
  readonly preset: Observable<unknown>
  readonly projected: Observable<unknown>
  readonly role: Observable<ModelRouteSelection | null | undefined>
}

export function bindRoleDefaultModelView(
  directory: ModelDirectoryLike, inputs: RoleModelViewInputs,
): () => void {
  // This is an advisory Client view, not a model selection event. In rc.1
  // both native selectors consume the same public writable directory store.
  // Leave the Host projection, native select() and its pending/error state
  // alone. The Host first-input hook remains the authority for actual routing.
  const { store } = directory
  let owned: ModelDirectoryView | undefined
  let native: ModelDirectoryView | undefined
  let writing = false
  let disposed = false
  const sameRoute = (a: ModelRouteSelection | null, b: ModelRouteSelection | null): boolean =>
    a === b || (a !== null && b !== null && a.provider === b.provider && a.model === b.model
      && a.reasoningEffort === b.reasoningEffort)
  const sameView = (a: ModelDirectoryView, b: ModelDirectoryView): boolean =>
    sameRoute(a.current, b.current) && a.routable === b.routable && a.retainedEffort === b.retainedEffort
  const withSelection = (state: ModelDirectoryView, current: ModelRouteSelection | null): ModelDirectoryView => {
    const model = state.groups.find(g => g.id === current?.provider)?.models.find(m => m.id === current?.model)
    const effort = current?.reasoningEffort ?? model?.reasoning?.defaultEffort
    const retainedEffort = effort === undefined ? undefined : model?.reasoning?.efforts.find(e => e.id === effort)?.name ?? effort
    const { retainedEffort: _old, ...rest } = state
    return {
      ...rest, current,
      routable: state.status === 'ready' || state.status === 'selecting' ? model !== undefined : null,
      ...(retainedEffort === undefined ? {} : { retainedEffort }),
    }
  }
  const write = (next: ModelDirectoryView): void => {
    writing = true
    try { store.set(next) } finally { writing = false }
  }
  const projection = () => inputs.projected.getSnapshot() as
    { next?: ModelRouteSelection | null; lastUsed?: ModelRouteSelection | null } | undefined
  const release = (): void => {
    if (owned === undefined) return
    const state = store.getSnapshot()
    const recorded = projection()?.next ?? projection()?.lastUsed
    if (sameRoute(state.current, owned.current)) {
      const next = withSelection(state, recorded ?? native?.current ?? null)
      if (!sameView(state, next)) write(next)
    }
    owned = undefined
    native = undefined
    // Recompute from the native directory's latest catalog/projection, not
    // a stale cached fallback (including on preset switch or hot unload).
    if (!recorded) void directory.load().catch(() => { /* official store surfaces load failures */ })
  }
  const reconcile = (): void => {
    if (disposed || writing) return
    const state = store.getSnapshot()
    const selected = projection()
    const role = inputs.role.getSnapshot()
    if (!inputs.blank.getSnapshot().blank || inputs.preset.getSnapshot() !== 'wopal'
      || !selected || selected.next || selected.lastUsed || role === null) {
      release()
      return
    }
    // Keep the native in-flight selection indicator and let its successful
    // Host projection take precedence. No automatic selectModel RPC.
    if (owned === undefined || !sameRoute(state.current, owned.current)) native = state
    const next = withSelection(state, role ?? null)
    owned = next
    if (!sameView(state, next)) write(next)
  }
  const subscriptions = [store, inputs.blank, inputs.preset, inputs.projected, inputs.role]
    .map(source => source.subscribe(reconcile))
  reconcile()
  return () => {
    if (disposed) return
    disposed = true
    for (const off of subscriptions) off()
    release()
  }
}
