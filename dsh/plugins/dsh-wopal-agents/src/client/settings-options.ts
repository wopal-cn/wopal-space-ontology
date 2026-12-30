/** Narrow view of the locked DSH models/catalog remote and role capability reports. */
import { validateExactSkillList, validateExactToolList, type CapabilityEntry, type ModelRouteSelection } from '../shared/contract.js'

export interface CatalogModel {
  readonly id: string
  readonly name: string
  readonly reasoning?: {
    readonly efforts: readonly { readonly id: string; readonly name: string }[]
    readonly defaultEffort?: string
  }
}

export interface CatalogGroup {
  readonly id: string
  readonly name: string
  readonly models: readonly CatalogModel[]
}

export interface ModelCatalogLike {
  readonly groups: readonly CatalogGroup[]
  readonly failures: readonly { readonly id: string; readonly name: string; readonly message: string }[]
}

/** Gateway is a normal DSH provider; other configured providers remain usable. */
export function modelGroups(catalog: ModelCatalogLike | null, query: string): CatalogGroup[] {
  const q = query.trim().toLowerCase()
  return (catalog?.groups ?? []).map(group => ({
    ...group,
    models: group.models.filter(model => `${group.id} ${group.name} ${model.id} ${model.name}`.toLowerCase().includes(q)),
  })).filter(group => group.models.length > 0)
    .sort((a, b) => Number(b.id === 'wopal') - Number(a.id === 'wopal'))
}

/** Preserve a valid effort on the same route, otherwise use its advertised default. */
export function selectModelRoute(
  provider: string,
  model: CatalogModel,
  current: ModelRouteSelection | null,
  withEffort: boolean,
): ModelRouteSelection {
  const route = { provider, model: model.id }
  if (!withEffort) return route
  const efforts = model.reasoning?.efforts ?? []
  const valid = (effort: string | undefined) => effort !== undefined && efforts.some(e => e.id === effort)
  const previous = current?.provider === provider && current.model === model.id ? current.reasoningEffort : undefined
  const effort = valid(previous) ? previous : model.reasoning?.defaultEffort
  return valid(effort) ? { ...route, reasoningEffort: effort } : route
}

/** Keep configured but temporarily unavailable names visible and removable. */
export function capabilityChoices(entries: readonly CapabilityEntry[], selected: readonly string[], kind: CapabilityEntry['kind']) {
  const byName = new Map(entries.filter(e => e.kind === kind).map(e => [e.name, e]))
  for (const name of selected) {
    if (!byName.has(name)) byName.set(name, { kind, name, source: '', available: false, scope: 'restricted-default' })
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name)).map(entry => {
    const checked = selected.includes(entry.name)
    let allowed = entry.available && entry.scope !== 'forbidden' && entry.scope !== 'orchestrator-only'
    try {
      if (kind === 'tool') validateExactToolList([entry.name], 'tools')
      else validateExactSkillList([entry.name], 'skills')
    } catch { allowed = false }
    return { ...entry, selected: checked, canToggle: checked || allowed }
  })
}
