/** User-facing settings; all writes still use the protected single-field API. */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import {
  EXPERIMENTAL_WARNING_ZH,
  type CapabilitiesReport,
  type ConfigFieldName,
  type ConfigSnapshot,
  type ModelRouteSelection,
  type RestrictedRole,
} from '../shared/contract.js'
import { resolveWopalAgentsApiUrl } from './preset-filter.js'
import { capabilityChoices, modelGroups, selectModelRoute, type ModelCatalogLike } from './settings-options.js'

interface FieldMeta {
  readonly name: ConfigFieldName
  readonly label: string
  readonly kind: 'string-array' | 'model-route' | 'compaction-model' | 'boolean'
  readonly scopeNote: string
}

export const CONFIG_FIELD_META: readonly FieldMeta[] = [
  { name: 'faeTools', label: '工具', kind: 'string-array', scopeNote: '仅影响新建 Fae 会话' },
  { name: 'rookTools', label: '工具', kind: 'string-array', scopeNote: '仅影响新建 Rook 会话' },
  { name: 'faeSkills', label: '技能', kind: 'string-array', scopeNote: '仅影响新建 Fae 会话' },
  { name: 'rookSkills', label: '技能', kind: 'string-array', scopeNote: '仅影响新建 Rook 会话' },
  { name: 'wopalModel', label: 'Wopal 默认模型', kind: 'model-route', scopeNote: '新会话未手动选模时生效' },
  { name: 'faeModel', label: 'Fae 默认模型', kind: 'model-route', scopeNote: '新委派未指定模型时生效' },
  { name: 'rookModel', label: 'Rook 默认模型', kind: 'model-route', scopeNote: '新委派未指定模型时生效' },
  { name: 'compactionModel', label: '压缩摘要模型', kind: 'compaction-model', scopeNote: '新 Wopal 会话生效' },
  { name: 'ralphEnabled', label: 'Ralph 循环', kind: 'boolean', scopeNote: '仅 Wopal · 新会话生效' },
  { name: 'workflowEnabled', label: 'Workflow 委派', kind: 'boolean', scopeNote: '仅 Wopal · 新会话生效' },
]

const line: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }
const muted: CSSProperties = { color: 'var(--dsw-alias-label-secondary, inherit)', opacity: 0.8, fontSize: 12, lineHeight: 1.5 }
const edge = '1px solid rgba(128,128,128,.26)'
const input: CSSProperties = { width: '100%', boxSizing: 'border-box', color: 'inherit', background: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.08))', border: edge, borderRadius: 6, padding: '7px 9px', font: 'inherit' }
const button: CSSProperties = { ...input, width: 'auto', cursor: 'pointer', whiteSpace: 'nowrap' }
const panel: CSSProperties = { border: edge, borderRadius: 8, padding: 12, display: 'grid', gap: 12 }
const summary: CSSProperties = { cursor: 'pointer', padding: '6px 0', overflowWrap: 'anywhere' }
const warning: CSSProperties = { border: edge, borderRadius: 6, padding: 10, lineHeight: 1.5, overflowWrap: 'anywhere' }

type Mutate = (field: ConfigFieldName, value: unknown) => Promise<boolean>
type Reset = (field: ConfigFieldName) => Promise<boolean>

function ResetButton({ meta, snapshot, disabled, reset }: { meta: FieldMeta; snapshot: ConfigSnapshot; disabled: boolean; reset: Reset }) {
  if (!snapshot.overriddenFields.includes(meta.name)) return null
  return <button type="button" style={button} disabled={disabled} onClick={() => void reset(meta.name)}>恢复默认</button>
}

function FieldHeading({ meta, snapshot, disabled, reset }: { meta: FieldMeta; snapshot: ConfigSnapshot; disabled: boolean; reset: Reset }) {
  return <div style={line}>
    <div><strong>{meta.label}</strong><div style={muted}>{meta.scopeNote} · {snapshot.overriddenFields.includes(meta.name) ? '自定义' : '继承默认'}</div></div>
    <ResetButton {...{ meta, snapshot, disabled, reset }} />
  </div>
}

function inheritedLabel(field: ConfigFieldName): string {
  if (field === 'compactionModel') return '沿用会话摘要路由'
  if (field === 'wopalModel') return '沿用 DSH 默认模型'
  return '沿用子 Agent 默认路由'
}

export function ModelRoutePicker({ meta, snapshot, catalog, catalogLoading, disabled, save, reset }: {
  meta: FieldMeta; snapshot: ConfigSnapshot; catalog: ModelCatalogLike | null; catalogLoading: boolean; disabled: boolean; save: Mutate; reset: Reset
}) {
  const [query, setQuery] = useState('')
  const details = useRef<HTMLDetailsElement>(null)
  const current = snapshot.effective[meta.name] as ModelRouteSelection | null
  const group = catalog?.groups.find(g => g.id === current?.provider)
  const selected = group?.models.find(m => m.id === current?.model)
  const groups = modelGroups(catalog, query)
  const withEffort = meta.kind === 'model-route'
  const efforts = selected?.reasoning?.efforts ?? []
  const unavailable = current !== null && !selected
  const disabledSelection = disabled || catalogLoading || !catalog
  const choose = async (value: ModelRouteSelection) => {
    if (await save(meta.name, value)) {
      if (details.current) details.current.open = false
      setQuery('')
    }
  }
  const title = current ? selected ? `${selected.name} · ${group!.name}` : `${current.model} · ${current.provider}` : inheritedLabel(meta.name)
  return <div style={{ display: 'grid', gap: 6 }} data-field={meta.name}>
    <FieldHeading {...{ meta, snapshot, disabled, reset }} />
    <details ref={details}>
      <summary style={{ ...summary, ...input }} aria-label={`${meta.label}：${title}`}>{title}{unavailable && !catalogLoading ? '（当前不可用）' : ''}</summary>
      <div style={{ display: 'grid', gap: 8, paddingTop: 8 }}>
        <input type="search" style={input} aria-label={`搜索${meta.label}`} placeholder="搜索模型或供应商" value={query} onChange={e => setQuery(e.target.value)} />
        <div style={{ maxHeight: 260, overflowY: 'auto', display: 'grid', gap: 6 }}>
          <button type="button" style={{ ...button, textAlign: 'left' }} disabled={disabled || current === null} onClick={async () => {
            if (await reset(meta.name)) { if (details.current) details.current.open = false; setQuery('') }
          }}>{current === null ? '✓ ' : ''}{inheritedLabel(meta.name)}</button>
          {catalogLoading ? <span style={muted}>正在获取模型目录…</span> : groups.map(g => <div key={g.id} style={{ display: 'grid', gap: 4 }}>
            <strong style={muted}>{g.name}</strong>
            {g.models.map(model => <button key={model.id} type="button" style={{ ...button, whiteSpace: 'normal', textAlign: 'left', overflowWrap: 'anywhere' }} disabled={disabledSelection} onClick={() => void choose(selectModelRoute(g.id, model, current, withEffort))}>
              {current?.provider === g.id && current.model === model.id ? '✓ ' : ''}{model.name}
            </button>)}
          </div>)}
          {!catalogLoading && groups.length === 0 && <span style={muted}>{catalog ? '没有匹配的可用模型' : '模型目录暂不可用，请刷新重试'}</span>}
        </div>
      </div>
    </details>
    {current && withEffort && (efforts.length > 0 || current.reasoningEffort !== undefined) && <label style={line}>
      <span>思考等级</span>
      <select aria-label={`${meta.label}思考等级`} style={{ ...input, width: 'auto', maxWidth: '100%' }} value={current.reasoningEffort ?? ''} disabled={disabledSelection || !selected} onChange={e => void save(meta.name, {
        provider: current.provider, model: current.model, ...(e.target.value ? { reasoningEffort: e.target.value } : {}),
      })}>
        <option value="">模型默认{selected?.reasoning?.defaultEffort ? `（${selected.reasoning.defaultEffort}）` : ''}</option>
        {current.reasoningEffort && !efforts.some(e => e.id === current.reasoningEffort) && <option value={current.reasoningEffort} disabled>{current.reasoningEffort}（当前不可用）</option>}
        {efforts.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
      </select>
    </label>}
    {current && withEffort && selected && efforts.length === 0 && current.reasoningEffort === undefined && <span style={muted}>此模型未提供可选思考等级。</span>}
  </div>
}

export function CapabilityPicker({ meta, snapshot, report, disabled, save, reset }: {
  meta: FieldMeta; snapshot: ConfigSnapshot; report: CapabilitiesReport | undefined; disabled: boolean; save: Mutate; reset: Reset
}) {
  const [query, setQuery] = useState('')
  const selected = snapshot.effective[meta.name] as readonly string[]
  const kind = meta.name.endsWith('Tools') ? 'tool' : 'skill'
  const rows = capabilityChoices((kind === 'tool' ? report?.tools : report?.skills) ?? [], selected, kind)
  const q = query.trim().toLowerCase()
  const filtered = rows.filter(row => row.name.toLowerCase().includes(q))
  const unavailable = rows.filter(row => row.selected && !row.available).length
  return <details data-field={meta.name}>
    <summary style={summary}>{meta.label} · 已选 {selected.length} 项{unavailable ? `（${unavailable} 项暂不可用）` : ''}</summary>
    <div style={{ display: 'grid', gap: 8, padding: '6px 0 10px' }}>
      <FieldHeading {...{ meta, snapshot, disabled, reset }} />
      {!report && <span style={muted}>能力目录暂不可用。已保存的项目仍保留，可刷新重试。</span>}
      <input style={input} type="search" aria-label={`搜索${meta.name}`} placeholder={`搜索${meta.label}`} value={query} onChange={e => setQuery(e.target.value)} />
      <div style={{ display: 'grid', gap: 5, maxHeight: 240, overflowY: 'auto' }}>
        {filtered.map(row => <label key={row.name} title={row.reason ?? row.source} style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, opacity: row.canToggle ? 1 : 0.55 }}>
          <input type="checkbox" checked={row.selected} disabled={disabled || !row.canToggle} onChange={e => void save(meta.name, e.target.checked ? [...selected, row.name] : selected.filter(name => name !== row.name))} />
          <span style={{ overflowWrap: 'anywhere' }}>{row.name}{!row.available ? '（暂不可用）' : !row.canToggle ? '（不可授权）' : ''}</span>
        </label>)}
        {filtered.length === 0 && <span style={muted}>没有匹配项</span>}
      </div>
    </div>
  </details>
}

export function WopalAgentsIcon({ size = 16 }: { size?: number; active?: boolean }): ReactNode {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 18L12 5L19 18H5Z" strokeLinejoin="round" /><circle cx="12" cy="14" r="2" /></svg>
}

export interface WopalAgentsSectionProps {
  readonly loadModelCatalog: () => Promise<ModelCatalogLike>
  readonly subscribeModelCatalog: (refresh: () => void) => () => void
  readonly getCwd: () => string | undefined
  readonly onConfigSnapshot: (snapshot: ConfigSnapshot) => void
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(resolveWopalAgentsApiUrl(path), { credentials: 'same-origin', ...options })
  const data = await res.json() as T & { error?: string }
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`)
  return data
}

export function WopalAgentsSection({ loadModelCatalog, subscribeModelCatalog, getCwd, onConfigSnapshot }: WopalAgentsSectionProps): ReactNode {
  const [snapshot, setSnapshot] = useState<ConfigSnapshot | null>(null)
  const [catalog, setCatalog] = useState<ModelCatalogLike | null>(null)
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [reports, setReports] = useState<Partial<Record<RestrictedRole, CapabilitiesReport>>>({})
  const [cwd, setCwd] = useState<string | undefined>(undefined)
  const [capError, setCapError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [configLoadFailed, setConfigLoadFailed] = useState(false)
  const [savingField, setSavingField] = useState<ConfigFieldName | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const writing = useRef(false)
  const modelGeneration = useRef(0)
  const refreshGeneration = useRef(0)

  const publish = useCallback((snap: ConfigSnapshot) => { setSnapshot(snap); onConfigSnapshot(snap) }, [onConfigSnapshot])
  const reloadModels = useCallback(async () => {
    const generation = ++modelGeneration.current
    setCatalogLoading(true)
    setCatalogError(null)
    try {
      const next = await loadModelCatalog()
      if (generation === modelGeneration.current) setCatalog(next)
    } catch (err) {
      if (generation === modelGeneration.current) { setCatalog(null); setCatalogError(err instanceof Error ? err.message : String(err)) }
    } finally {
      if (generation === modelGeneration.current) setCatalogLoading(false)
    }
  }, [loadModelCatalog])
  const refresh = useCallback(async () => {
    if (writing.current) return
    const generation = ++refreshGeneration.current
    const activeCwd = getCwd()
    setCwd(activeCwd)
    setLoading(true); setError(null); setNotice(null); setCapError(null); setConfigLoadFailed(false)
    void reloadModels()
    const roles = ['fae', 'rook'] as const
    const tasks = [
      request<ConfigSnapshot>('/config').then(snap => { if (generation === refreshGeneration.current) publish(snap) }).catch(err => {
        if (generation === refreshGeneration.current) { setConfigLoadFailed(true); setError(err instanceof Error ? err.message : String(err)) }
      }),
      Promise.allSettled(roles.map(role => request<CapabilitiesReport>(`/capabilities?${new URLSearchParams({ role, ...(activeCwd ? { cwd: activeCwd } : {}) })}`))).then(results => {
        if (generation !== refreshGeneration.current) return
        const next: Partial<Record<RestrictedRole, CapabilitiesReport>> = {}
        const failures: string[] = []
        results.forEach((r, i) => { if (r.status === 'fulfilled') next[roles[i]!] = r.value; else failures.push(`${roles[i]}: ${String(r.reason)}`) })
        setReports(next); setCapError(failures.length ? failures.join('；') : null)
      }),
    ]
    await Promise.all(tasks)
    if (generation === refreshGeneration.current) setLoading(false)
  }, [getCwd, publish, reloadModels])

  useEffect(() => {
    void refresh()
    const unsubscribe = subscribeModelCatalog(() => void reloadModels())
    return () => { unsubscribe(); modelGeneration.current++; refreshGeneration.current++ }
  }, [refresh, reloadModels, subscribeModelCatalog])

  const mutate = useCallback(async (field: ConfigFieldName, operation: 'set' | 'reset', value?: unknown): Promise<boolean> => {
    if (!snapshot || loading || configLoadFailed || !snapshot.diagnostic.writable || writing.current) return false
    writing.current = true
    setSavingField(field); setError(null); setNotice(null)
    try {
      const next = await request<ConfigSnapshot>(`/config/${operation}`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ field, revision: snapshot.revision, ...(operation === 'set' ? { value } : {}) }),
      })
      publish(next)
      setNotice(operation === 'set' ? '已保存' : '已恢复默认')
      return true
    } catch (err) {
      setConfigLoadFailed(true)
      setError(`保存未完成：${err instanceof Error ? err.message : String(err)}。请刷新配置后重试。`)
      return false
    } finally {
      writing.current = false; setSavingField(null)
    }
  }, [snapshot, loading, configLoadFailed, publish])
  const save: Mutate = (field, value) => mutate(field, 'set', value)
  const reset: Reset = field => mutate(field, 'reset')
  const disabled = loading || configLoadFailed || savingField !== null || snapshot?.diagnostic.writable !== true
  const meta = (name: ConfigFieldName) => CONFIG_FIELD_META.find(f => f.name === name)!

  return <div style={{ display: 'grid', gap: 16, padding: '8px 0 24px', color: 'inherit', fontSize: 13 }}>
    <div style={line}><h3 style={{ margin: 0 }}>Wopal Agents</h3><button type="button" style={button} disabled={loading || savingField !== null} onClick={() => void refresh()}>刷新</button></div>
    {loading && !snapshot && <span style={muted}>正在加载设置…</span>}
    {error && <div role="alert" style={warning}>{error}</div>}
    {notice && <div role="status" style={muted}>{notice}</div>}
    {savingField !== null && <div role="status" style={muted}>正在保存…</div>}
    {snapshot && <>
      <div style={muted}>{(['wopal', 'fae', 'rook'] as const).map(role => {
        const st = snapshot.presetStatus[role]
        return <span key={role} style={{ marginRight: 14 }}>{role} {st.registered && !st.broken ? '✓ 已就绪' : '· 未就绪'}</span>
      })}</div>
      {!snapshot.diagnostic.writable && <div role="alert" style={warning}>当前配置只读，无法保存或恢复默认。{snapshot.diagnostic.reason}（详情见高级配置与诊断）</div>}
      <section style={panel}>
        <strong>模型设置</strong><div style={muted}>从已连接的模型供应商自动获取目录。角色默认配置不会覆盖你在会话中的手动选择。</div>
        {catalogError && <div role="alert" style={warning}>模型目录加载失败：{catalogError}</div>}
        {catalog?.failures.map(f => <div key={f.id} style={muted}>{f.name}：暂不可用（{f.message}）</div>)}
        {(['wopalModel', 'faeModel', 'rookModel', 'compactionModel'] as const).map(name => <ModelRoutePicker key={name} meta={meta(name)} {...{ snapshot, catalog, catalogLoading, disabled, save, reset }} />)}
      </section>
      <section style={panel}>
        <strong>角色能力</strong><div style={muted}>选择后自动保存，仅影响之后新建的子会话。</div>
        <div style={muted}>{reports.fae?.spaceRoot ?? reports.rook?.spaceRoot ?? (cwd ? '当前会话不在可识别空间内' : '未选择空间会话；打开对应空间的会话可发现其技能')}</div>
        {capError && <div role="alert" style={warning}>能力目录加载失败：{capError}</div>}
        {(['fae', 'rook'] as const).map(role => <div key={role} style={{ borderTop: edge, paddingTop: 8 }}>
          <strong>{role === 'fae' ? 'Fae · 执行' : 'Rook · 审查'}</strong>
          {([`${role}Tools`, `${role}Skills`] as const).map(name => <CapabilityPicker key={name} meta={meta(name)} report={reports[role]} {...{ snapshot, disabled, save, reset }} />)}
        </div>)}
      </section>
      <details style={{ borderTop: edge, paddingTop: 8 }} data-section="experimental">
        <summary style={summary}><strong>高级实验功能</strong></summary>
        <div style={{ display: 'grid', gap: 12, padding: '8px 0' }}>
          <div style={warning}>{EXPERIMENTAL_WARNING_ZH}</div>
          {(['ralphEnabled', 'workflowEnabled'] as const).map(name => <div key={name} data-field={name}>
            <FieldHeading meta={meta(name)} {...{ snapshot, disabled, reset }} />
            <label style={line}><span>实际激活：{snapshot.presetStatus.wopal.experimental?.[name === 'ralphEnabled' ? 'ralphActive' : 'workflowActive'] === true ? '是' : '否'}</span><span><input type="checkbox" role="switch" checked={snapshot.effective[name]} disabled={disabled} onChange={e => void save(name, e.target.checked)} /> {snapshot.effective[name] ? '已开启' : '已关闭'}</span></label>
          </div>)}
        </div>
      </details>
      <details style={{ borderTop: edge, paddingTop: 8 }} data-section="diagnostics">
        <summary style={summary}>高级配置与诊断</summary>
        <div style={{ ...muted, overflowWrap: 'anywhere' }}>
          <div>配置条目：wopal-agents · Web Profile 单字段覆盖</div><div>修订：{snapshot.revision}</div><div>状态：{snapshot.diagnostic.status}</div>
          <div>覆盖字段：{snapshot.overriddenFields.join(', ') || '无'}</div>
          {snapshot.diagnostic.sources.map(source => <div key={source}>{source}</div>)}
          {snapshot.diagnostic.reason && <div>{snapshot.diagnostic.reason}</div>}
          {(['wopal', 'fae', 'rook'] as const).map(role => snapshot.presetStatus[role].broken ? <div key={role}>{role}: {snapshot.presetStatus[role].broken}</div> : null)}
        </div>
      </details>
    </>}
  </div>
}
