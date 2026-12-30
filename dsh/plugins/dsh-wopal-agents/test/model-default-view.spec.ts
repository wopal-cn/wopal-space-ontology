import { describe, expect, it, vi } from 'vitest'
import { createLocalSnapshotStore } from '../src/client/preset-seat-store.js'
import { bindRoleDefaultModelView, type ModelDirectoryView } from '../src/client/model-default-view.js'
import type { ModelRouteSelection } from '../src/shared/contract.js'

const globalModel = { provider: 'global', model: 'gpt' }
const roleModel = { provider: 'wopal', model: 'free', reasoningEffort: 'max' }
const manual = { provider: 'wopal', model: 'free', reasoningEffort: 'low' }
const groups = [
  { id: 'global', name: 'Global', models: [{ id: 'gpt', name: 'GPT' }] },
  { id: 'wopal', name: 'Wopal', models: [{ id: 'free', name: 'Free', reasoning: {
    efforts: [{ id: 'max', name: 'Max' }, { id: 'low', name: 'Low' }],
  } }] },
]

function fixture() {
  const blank = createLocalSnapshotStore({ blank: true })
  const preset = createLocalSnapshotStore<unknown>('wopal')
  const projected = createLocalSnapshotStore<unknown>({ next: null, lastUsed: null })
  const role = createLocalSnapshotStore<ModelRouteSelection | null | undefined>(roleModel)
  const native = (selection = globalModel): ModelDirectoryView => ({
    current: selection, routable: true, groups, status: 'ready', pending: null,
  })
  const store = createLocalSnapshotStore(native())
  const load = vi.fn(async () => { store.set(native()); return store.getSnapshot() })
  const dispose = bindRoleDefaultModelView({ store, load }, { blank, preset, projected, role })
  return { blank, preset, projected, role, store, native, load, dispose }
}

describe('effective model in the official session directory', () => {
  it('projects the role default before first input, including the effort, and restores the native fallback when switching presets', async () => {
    const f = fixture()
    expect(f.store.getSnapshot()).toMatchObject({ current: roleModel, retainedEffort: 'Max', routable: true })
    f.store.set(f.native()) // native catalog refresh must not erase the role default
    expect(f.store.getSnapshot().current).toEqual(roleModel)
    f.preset.set('standard')
    await f.load.mock.results.at(-1)?.value
    expect(f.store.getSnapshot().current).toEqual(globalModel)
    f.preset.set('wopal')
    expect(f.store.getSnapshot().current).toEqual(roleModel)
    f.dispose()
    expect(f.store.getSnapshot().current).toEqual(globalModel)
  })

  it('retains an explicit choice, including while a selection is pending, and never follows role defaults after the first request', () => {
    const f = fixture()
    f.store.set({ ...f.store.getSnapshot(), pending: manual, status: 'selecting' })
    expect(f.store.getSnapshot().pending).toEqual(manual)
    f.projected.set({ next: manual, lastUsed: null })
    f.store.set({ ...f.native(manual), pending: null })
    f.role.set({ ...roleModel, reasoningEffort: 'low' })
    f.preset.set('standard')
    f.preset.set('wopal')
    expect(f.store.getSnapshot().current).toEqual(manual)
    f.blank.set({ blank: false })
    f.projected.set({ next: manual, lastUsed: manual })
    f.role.set(roleModel)
    expect(f.store.getSnapshot().current).toEqual(manual)
    f.dispose()
  })

  it('updates a blank role default and does not silently display another model when the configured one is missing', () => {
    const f = fixture()
    const unavailable = { provider: 'wopal', model: 'missing', reasoningEffort: 'max' }
    f.role.set(unavailable)
    expect(f.store.getSnapshot()).toMatchObject({ current: unavailable, routable: false })
    f.role.set(null)
    expect(f.store.getSnapshot().current).toEqual(globalModel)
    f.dispose()
  })
})
