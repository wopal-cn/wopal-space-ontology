/**
 * Official-contract replacement of the four `@deepseek-ai/dsh-client-ui-agent-preset`
 * surfaces (+ `create-plugin`) disabled by `cordis.patch.yml`.
 *
 * Strictly aligns with DSH 0.3.0-rc.1 slot runtime props & visibility rules:
 * 1. `conversation.hero.agentPreset` (`scope: 'session-maybe'`):
 *    The ONLY preset picker on the new-session screen (uses official `Menu`
 *    chip chrome).
 * 2. `conversation.input.left` (`id: 'agent-preset'`, `scope: 'session'`):
 *    Rendered ONLY for started sessions whose preset is still selectable
 *    (`values.sessionListMetadata.blank === false && values.agentPresetSelectable === true && main`),
 *    matching official `AgentPresetComposerSeat`. Returns `null` on normal
 *    new-session hero screens and on locked started sessions.
 * 3. `conversation.session.header.actions` (`id: 'agent-preset'`, `order: -10`):
 *    Read-only session header preset label using the UNFILTERED roster so
 *    historical `fae` / `rook` & child sessions retain their identity.
 * 4. `settings.section` (`id: 'agent-presets'`, `order: 20`):
 *    Built-in / custom preset cards, set-as-default (with blank session sync),
 *    read-only YAML viewer modal, and Creator mode entrypoint.
 * 5. `plugins.add.actions` (`id: 'create-plugin'`):
 *    Creator mode menu item (`MenuItemButton`).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Button,
  IconAgentPresetOutlineRegular,
  IconBrowseOutlineRegular,
  IconChevronDownOutlineRegular,
  IconPlusOutlineRegular,
  IconWarningOutlineRegular,
  Menu,
  MenuItemButton,
  Modal,
  Tag,
  Toast,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import {
  filterSelectablePresets,
  isBuiltInPresetLike,
  requiresCodingTools,
  type RosterPresetLike,
} from './preset-filter.js'
import type {
  PresetOption,
  PresetRosterState,
  PresetSeatState,
  PresetSectionState,
  SessionSummaryLike,
} from './preset-seat-store.js'

const REFUSAL_HOLD_MS = 8000
const STYLE_ELEMENT_ID = 'wopal-agents-preset-surfaces-css'

/** Minimal stylesheet reusing DSH Web design tokens so chips & cards match official chrome. */
const SURFACE_CSS = `
.wa-hero-wrap {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
}
.wa-menu-anchor {
  min-width: 54px;
  max-width: 100%;
}
.wa-seat-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  max-width: min(100%, 240px);
  min-height: 28px;
  padding: 0 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-primary, inherit);
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
.wa-seat-trigger[aria-expanded='true'],
.wa-seat-trigger:not(:disabled):hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
}
.wa-seat-trigger:disabled {
  cursor: default;
  color: var(--dsw-alias-label-quaternary, rgba(128, 128, 128, 0.55));
}
.wa-composer-trigger {
  padding: 0 4px 0 12px;
  max-width: 220px;
  height: 28px;
  color: var(--dsw-alias-label-secondary, inherit);
}
.wa-seat-icon {
  flex: none;
  color: currentColor;
}
.wa-seat-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wa-seat-chevron {
  flex: none;
  color: var(--dsw-alias-label-caption, currentColor);
  opacity: 0.78;
}
.wa-menu-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  max-width: 280px;
}
.wa-menu-item-name {
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary, inherit);
}
.wa-menu-item-desc {
  font-size: 12px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.85));
  white-space: normal;
}
.wa-header-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 180px;
  padding: 0 6px 0 4px;
  height: 22px;
  border-radius: var(--dsw-radius-xs, 4px);
  background: var(--dsw-alias-fill-tsp-secondary, rgba(128, 128, 128, 0.12));
  font-size: 12px;
  line-height: 22px;
  color: var(--dsw-alias-label-tertiary, inherit);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
@container (max-width: 540px) {
  .wa-header-label {
    display: none;
  }
}
.wa-section {
  width: 100%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 8px 0 24px;
  color: var(--dsw-alias-label-primary, inherit);
}
.wa-section-title {
  margin: 0;
  font-size: 18px;
  font-weight: 500;
  line-height: 28px;
}
.wa-section-intro {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary, rgba(128, 128, 128, 0.85));
}
.wa-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.wa-group-head {
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 22px;
  color: var(--dsw-alias-label-primary, inherit);
}
.wa-cards {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.wa-card {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--dsw-alias-settings-card-stroke, rgba(128, 128, 128, 0.25));
  border-radius: var(--dsw-radius-xl, 12px);
  background: var(--dsw-alias-settings-card-fill, transparent);
  overflow: hidden;
}
.wa-card-active {
  border-color: var(--dsw-alias-state-business-primary, rgba(100, 160, 240, 0.85));
}
.wa-card-main {
  width: 100%;
  text-align: left;
  padding: 12px 14px;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.wa-card-main:disabled {
  cursor: default;
}
.wa-card-main:not(:disabled):hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.08));
}
.wa-card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.wa-card-identity {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.wa-card-name {
  font-size: 14px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wa-card-id {
  font-size: 11px;
  opacity: 0.65;
}
.wa-card-desc {
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary, rgba(128, 128, 128, 0.85));
}
.wa-card-foot {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  padding: 4px 10px 8px;
  gap: 6px;
}
.wa-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, inherit);
  cursor: pointer;
}
.wa-icon-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.14));
}
.wa-creator-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 10px 14px;
  border: 1px dashed var(--dsw-alias-settings-card-stroke, rgba(128, 128, 128, 0.35));
  border-radius: var(--dsw-radius-xl, 12px);
  background: transparent;
  color: inherit;
  font-size: 13px;
  cursor: pointer;
}
.wa-creator-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(128, 128, 128, 0.1));
}
.wa-viewer-code {
  margin: 0;
  padding: 12px;
  border-radius: 8px;
  background: var(--dsw-alias-fill-tsp-secondary, rgba(128, 128, 128, 0.12));
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  line-height: 1.5;
  overflow: auto;
  max-height: 60vh;
}
`

let styleMounted = false

export function ensurePresetSurfaceStyles(): void {
  if (styleMounted || typeof document === 'undefined') return
  if (document.getElementById(STYLE_ELEMENT_ID)) {
    styleMounted = true
    return
  }
  const style = document.createElement('style')
  style.id = STYLE_ELEMENT_ID
  style.textContent = SURFACE_CSS
  document.head.appendChild(style)
  styleMounted = true
}

function isZhLocale(): boolean {
  if (typeof document !== 'undefined') {
    const lang = document.documentElement?.lang?.toLowerCase()
    if (lang) return lang.startsWith('zh')
  }
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    return navigator.language.toLowerCase().startsWith('zh')
  }
  return true
}

interface BuiltInCopy {
  readonly name: string
  readonly description: string
}

const BUILT_IN_COPY_ZH: Readonly<Record<string, BuiltInCopy>> = {
  standard: {
    name: '标准模式',
    description: '处理代码、文件和资料，适合大多数任务。Agent 会按需使用检索、编辑和终端等工具。',
  },
  chat: {
    name: '聊天模式',
    description: '按需联网搜索、阅读链接后作答。不读写文件，也不运行命令。',
  },
  ptc: {
    name: 'PTC 模式',
    description: '包含标准模式的所有能力，更适合批量调用工具并筛选、整理、汇总结果。',
  },
  minimal: {
    name: '极简模式',
    description: '仅提供终端与图片读取以及上下文压缩，适合测试和对比基础能力。',
  },
  cordis: {
    name: '创造模式',
    description: '通过对话定制 DSH，让 Agent 编写扩展功能、界面或组合工具与提示词。',
  },
}

const BUILT_IN_COPY_EN: Readonly<Record<string, BuiltInCopy>> = {
  standard: {
    name: 'Standard mode',
    description: 'Work with code, files, and information. Suitable for most tasks.',
  },
  chat: {
    name: 'Chat mode',
    description: 'Searches the web and reads links as needed, without reading or editing files or running commands.',
  },
  ptc: {
    name: 'PTC mode',
    description: 'Includes all Standard mode capabilities, suited to batching and summarizing tool calls.',
  },
  minimal: {
    name: 'Minimal mode',
    description: 'Terminal, image reading, and context compaction for comparing baseline capability.',
  },
  cordis: {
    name: 'Creator mode',
    description: 'Customize DSH through conversation by authoring plugins or custom presets.',
  },
}

/** Resolve display text matching official `presetDisplayText` semantics. */
export function resolvePresetDisplayText(
  preset: Pick<PresetOption, 'id' | 'name' | 'description'>,
  zh = isZhLocale(),
): { readonly name: string; readonly description?: string } {
  if (preset.name === undefined) {
    const table = zh ? BUILT_IN_COPY_ZH : BUILT_IN_COPY_EN
    const builtIn = table[preset.id]
    if (builtIn) return builtIn
  }
  return {
    name: preset.name ?? preset.id,
    ...(preset.description === undefined ? {} : { description: preset.description }),
  }
}

export interface SessionListSnapshotLike {
  readonly byId: Readonly<Record<string, SessionSummaryLike | undefined>>
}

export interface SessionRetainInfoLike {
  readonly retainedBy?: Readonly<Record<string, number>>
}

export type SelectorHook<S> = <R>(selector: (state: S) => R) => R

/** Shared chip rendering (official `Menu` + `Toast` refusal feedback). */
function PresetMenuChip({
  state,
  developerTools,
  select,
  dismissRefusal,
  hint,
  side,
  composer = false,
  zh,
}: {
  readonly state: PresetSeatState
  readonly developerTools: boolean
  readonly select: (id: string) => Promise<string | undefined>
  readonly dismissRefusal: (error: PresetSeatState['error']) => void
  readonly hint: string
  readonly side?: 'top' | 'bottom'
  readonly composer?: boolean
  readonly zh: boolean
}): ReactNode {
  const [open, setOpen] = useState(false)
  const toastSeq = useRef(0)
  const [toast, setToast] = useState<{
    seq: number
    error: Exclude<PresetSeatState['error'], string | null>
  } | null>(null)

  useEffect(() => {
    ensurePresetSurfaceStyles()
  }, [])

  useEffect(() => {
    if (state.error !== null && typeof state.error === 'object') {
      toastSeq.current += 1
      setToast({ seq: toastSeq.current, error: state.error })
    } else {
      setToast(null)
    }
  }, [state.error])

  const options = useMemo(
    () => state.options.filter(option => developerTools || !requiresCodingTools(option)),
    [state.options, developerTools],
  )

  useEffect(() => {
    setOpen(false)
  }, [developerTools, options.length])

  const closeMenu = useCallback(() => {
    setOpen(false)
  }, [])

  const selectPreset = useCallback((id: string) => {
    setOpen(false)
    void select(id)
  }, [select])

  const chosen = state.options.find(option => option.id === state.current)
  const label = chosen ? resolvePresetDisplayText(chosen, zh).name : state.current
  const ready = state.options.length > 0 && state.current !== ''
  const menuOpen = open && options.length > 0

  return (
    <>
      {ready && (
        <Menu
          open={menuOpen}
          onClose={closeMenu}
          items={options.map((option) => {
            const text = resolvePresetDisplayText(option, zh)
            return {
              id: option.id,
              label: (
                <span className="wa-menu-item">
                  <span className="wa-menu-item-name">{text.name}</span>
                  <span className="wa-menu-item-desc">
                    {text.description ?? (zh ? '暂无说明。' : 'No description.')}
                  </span>
                </span>
              ),
            }
          })}
          selectedId={state.current}
          onSelect={selectPreset}
          align="start"
          {...(side === undefined ? {} : { side })}
          portal
          className={composer ? undefined : 'wa-menu-anchor'}
          anchor={(
            <button
              type="button"
              className={composer ? 'wa-seat-trigger wa-composer-trigger' : 'wa-seat-trigger'}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              title={(typeof state.error === 'object' ? state.error?.reason : state.error) ?? hint}
              disabled={state.busy || options.length === 0}
              onClick={() => { setOpen(prev => !prev) }}
            >
              <IconAgentPresetOutlineRegular size={16} className="wa-seat-icon" />
              <span className="wa-seat-label">{label}</span>
              <IconChevronDownOutlineRegular size={14} className="wa-seat-chevron" />
            </button>
          )}
        />
      )}
      {toast !== null && (
        <Toast
          key={toast.seq}
          text={
            zh
              ? `无法切换到 ${resolvePresetDisplayText(toast.error.preset, zh).name}：${toast.error.reason}`
              : `Could not switch to ${resolvePresetDisplayText(toast.error.preset, zh).name}: ${toast.error.reason}`
          }
          icon={<IconWarningOutlineRegular />}
          holdMs={REFUSAL_HOLD_MS}
          anchor={typeof document !== 'undefined' ? document.querySelector<HTMLElement>('[data-composer-card]') : null}
          onDone={() => { dismissRefusal(toast.error) }}
        />
      )}
    </>
  )
}

export interface HeroAgentPresetSeatProps {
  readonly sessionId?: string
  readonly useSessionRetainInfo?: SelectorHook<SessionRetainInfoLike | undefined>
  readonly useAgentPresetSeat: SelectorHook<PresetSeatState>
  readonly useDeveloperTools: SelectorHook<boolean>
  readonly load: () => Promise<void>
  readonly select: (id: string) => Promise<string | undefined>
  readonly dismissRefusal: (error: PresetSeatState['error']) => void
}

/**
 * 1. Hero new-session preset chip (`conversation.hero.agentPreset`).
 * Strictly mirrors official `AgentPresetSeat`. The official model selector
 * displays the effective model; this seat only displays the preset.
 */
export function HeroAgentPresetSeat({
  sessionId,
  useSessionRetainInfo,
  useAgentPresetSeat,
  useDeveloperTools,
  load,
  select,
  dismissRefusal,
}: HeroAgentPresetSeatProps): ReactNode {
  const developerTools = useDeveloperTools(v => v)
  const state = useAgentPresetSeat(s => s)
  const main = useSessionRetainInfo
    ? useSessionRetainInfo(info => sessionId === undefined || (info?.retainedBy?.mainView ?? 0) > 0)
    : true

  useEffect(() => {
    void load()
  }, [load])

  if (!main) return null

  const zh = isZhLocale()

  return (
    <div className="wa-hero-wrap" data-surface="hero-agent-preset">
      <PresetMenuChip
        state={state}
        developerTools={developerTools}
        select={select}
        dismissRefusal={dismissRefusal}
        hint={zh ? '选择新任务使用的 Agent 预设' : 'Choose the agent preset for your new task'}
        zh={zh}
      />
    </div>
  )
}

export interface ComposerAgentPresetSeatProps {
  readonly sessionId: string
  readonly useSessions: SelectorHook<SessionListSnapshotLike>
  readonly useSessionRetainInfo: SelectorHook<SessionRetainInfoLike | undefined>
  readonly useAgentPresetSeat: SelectorHook<PresetSeatState>
  readonly useDeveloperTools: SelectorHook<boolean>
  readonly load: () => Promise<void>
  readonly select: (id: string) => Promise<string | undefined>
  readonly dismissRefusal: (error: PresetSeatState['error']) => void
}

/**
 * 2. Composer preset chip (`conversation.input.left`, id `agent-preset`).
 * Strictly mirrors official `AgentPresetComposerSeat`:
 * - Returns `null` on blank (new-session hero) screens
 * - Returns `null` on started sessions whose preset is already locked
 * - Renders ONLY for started sessions without a locked preset (e.g., imported
 *   conversations where `blank === false && agentPresetSelectable === true`).
 */
export function ComposerAgentPresetSeat({
  sessionId,
  useSessions,
  useSessionRetainInfo,
  useAgentPresetSeat,
  useDeveloperTools,
  load,
  select,
  dismissRefusal,
}: ComposerAgentPresetSeatProps): ReactNode {
  const developerTools = useDeveloperTools(v => v)
  const state = useAgentPresetSeat(s => s)
  const main = useSessionRetainInfo(info => (info?.retainedBy?.mainView ?? 0) > 0)
  const offered = useSessions((sessions) => {
    const values = sessions.byId[sessionId]?.projectionValues
    return values?.sessionListMetadata?.blank === false && values.agentPresetSelectable === true
  }) && main

  useEffect(() => {
    if (offered) void load()
  }, [offered, load])

  if (!offered) return null

  const zh = isZhLocale()
  return (
    <span data-surface="composer-agent-preset">
      <PresetMenuChip
        state={state}
        developerTools={developerTools}
        select={select}
        dismissRefusal={dismissRefusal}
        hint={zh ? '选择继续本任务使用的 Agent 预设' : 'Choose the agent preset this task continues with'}
        side="top"
        composer
        zh={zh}
      />
    </span>
  )
}

export interface SessionHeaderPresetLabelProps {
  readonly sessionId: string
  readonly useSessions: SelectorHook<SessionListSnapshotLike>
  readonly useAgentPresets: SelectorHook<PresetRosterState>
  readonly load: () => Promise<void>
}

/**
 * 3. Read-only session header preset label (`conversation.session.header.actions`, id `agent-preset`).
 * Strictly mirrors official `AgentPresetLabel`: reads `projectionValues.agentPreset`
 * via `useSessions`, stays hidden while the composer chip offers the switch, and
 * resolves display names from the UNFILTERED roster (preserving `fae`/`rook` identity).
 */
export function SessionHeaderPresetLabel({
  sessionId,
  useSessions,
  useAgentPresets,
  load,
}: SessionHeaderPresetLabelProps): ReactNode {
  const preset = useSessions((state) => {
    const values = state.byId[sessionId]?.projectionValues
    if (typeof values?.agentPreset !== 'string') return undefined
    return values.sessionListMetadata?.blank === false && values.agentPresetSelectable === true
      ? undefined
      : values.agentPreset
  })
  const options = useAgentPresets(state => state.options)

  useEffect(() => {
    ensurePresetSurfaceStyles()
  }, [])

  useEffect(() => {
    if (preset !== undefined) void load()
  }, [preset, load])

  if (preset === undefined) return null

  const zh = isZhLocale()
  const option = options.find(entry => entry.id === preset)
  const text = option === undefined ? undefined : resolvePresetDisplayText(option, zh)
  const title = text?.description ?? (zh ? '本任务的 Agent 预设，在任务开始时确定' : 'The agent preset chosen when this task started')

  return (
    <span className="wa-header-label" data-surface="header-agent-preset" title={title}>
      <IconAgentPresetOutlineRegular size={14} className="wa-seat-icon" />
      <span>{text?.name ?? preset}</span>
    </span>
  )
}

export interface AgentPresetsSettingsSectionProps {
  readonly close?: () => void
  readonly useAgentPresetSection: SelectorHook<PresetSectionState>
  readonly useDeveloperTools: SelectorHook<boolean>
  readonly load: () => Promise<void>
  readonly view: (id: string) => Promise<void>
  readonly closeView: () => void
  readonly makeDefault: (id: string) => Promise<void>
  readonly startCreatorDraft?: () => void
}

/**
 * 4. Settings section (`settings.section`, id `agent-presets`, order 20).
 * Filters out `fae` / `rook` while preserving built-in/custom grouping,
 * set-as-default + blank-session sync, read-only YAML viewer, and Creator draft.
 */
export function AgentPresetsSettingsSection({
  close,
  useAgentPresetSection,
  useDeveloperTools,
  load,
  view,
  closeView,
  makeDefault,
  startCreatorDraft,
}: AgentPresetsSettingsSectionProps): ReactNode {
  const state = useAgentPresetSection(v => v)
  const developerTools = useDeveloperTools(v => v)
  const zh = isZhLocale()

  useEffect(() => {
    ensurePresetSurfaceStyles()
    void load()
    return () => { closeView() }
  }, [load, closeView])

  const visible = useMemo(
    () => filterSelectablePresets(state.rows, { codingToolsEnabled: developerTools, includeBroken: true }),
    [state.rows, developerTools],
  )
  const builtIn = visible.filter(row => isBuiltInPresetLike(row))
  const custom = visible.filter(row => !isBuiltInPresetLike(row))
  const hasCreator = startCreatorDraft !== undefined && state.rows.some(row => row.id === 'cordis')

  const renderGroup = (title: string, rows: readonly RosterPresetLike[], showCreator: boolean) => {
    if (rows.length === 0 && !showCreator) return null
    return (
      <section className="wa-group">
        <h3 className="wa-group-head">{title}</h3>
        {rows.length > 0 && (
          <ul className="wa-cards">
            {rows.map((row) => {
              const display = resolvePresetDisplayText(row, zh)
              const isBroken = row.broken !== undefined
              const isCurrent = row.isDefault === true
              const actionLabel = isBroken
                ? (zh ? '加载失败' : 'Failed to load')
                : isCurrent
                  ? (zh ? '新任务默认' : 'New task default')
                  : (zh ? '设为新任务默认' : 'Set as new task default')
              return (
                <li
                  key={row.id}
                  data-agent-preset-id={row.id}
                  className={isCurrent ? 'wa-card wa-card-active' : 'wa-card'}
                >
                  <button
                    type="button"
                    className="wa-card-main"
                    aria-pressed={isCurrent}
                    disabled={isCurrent || (isBroken === false && state.saving)}
                    aria-disabled={isBroken}
                    title={actionLabel}
                    onClick={() => { if (!isBroken) void makeDefault(row.id) }}
                  >
                    <span className="wa-card-head">
                      <span className="wa-card-identity">
                        <span className="wa-card-name">{display.name}</span>
                        <Tag tone={isCurrent ? 'solid' : 'outline'}>
                          {isBroken
                            ? (zh ? '加载失败' : 'Failed to load')
                            : isCurrent
                              ? (zh ? '新任务默认' : 'New task default')
                              : (isBuiltInPresetLike(row) ? (zh ? '内置' : 'Built-in') : (zh ? '自定义' : 'Custom'))}
                        </Tag>
                      </span>
                      <code className="wa-card-id">{row.id}</code>
                    </span>
                    <span className="wa-card-desc">
                      {display.description ?? (zh ? '暂无说明。' : 'No description.')}
                    </span>
                    {isBroken && (
                      <span style={{ fontSize: 12, color: 'var(--dsw-alias-state-error-primary, #d04545)' }} role="alert">
                        {String(row.broken)}
                      </span>
                    )}
                  </button>
                  <div className="wa-card-foot">
                    <button
                      type="button"
                      className="wa-icon-btn"
                      aria-label={`${zh ? '查看配置' : 'View configuration'}: ${display.name}`}
                      title={zh ? '查看配置' : 'View configuration'}
                      onClick={() => { void view(row.id) }}
                    >
                      <IconBrowseOutlineRegular size={15} />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {showCreator && (
          <button
            type="button"
            className="wa-creator-btn"
            disabled={state.saving}
            onClick={() => {
              startCreatorDraft?.()
              close?.()
            }}
          >
            <IconPlusOutlineRegular size={14} />
            <span>{zh ? '让 Agent 帮我创建预设' : 'Let the agent help me create a preset'}</span>
          </button>
        )}
      </section>
    )
  }

  return (
    <section className="wa-section" data-surface="settings-agent-presets">
      <div>
        <h2 className="wa-section-title">{zh ? 'Agent 预设' : 'Agent presets'}</h2>
        <p className="wa-section-intro">
          {zh
            ? '选择 Agent 的工具和工作方式。日常任务可用「wopal(娲婆)」或「标准模式」。'
            : 'Choose the agent’s tools and how it works.'}
        </p>
      </div>

      {state.error !== null && (
        <p style={{ margin: 0, fontSize: 12, color: 'var(--dsw-alias-state-error-primary, #d04545)' }} role="alert">
          {state.error}
        </p>
      )}

      {renderGroup(zh ? '内置' : 'Built-in', builtIn, false)}
      {renderGroup(zh ? '自定义' : 'Custom', custom, hasCreator)}

      <div style={{ fontSize: 12, color: 'var(--dsw-alias-label-tertiary, rgba(128, 128, 128, 0.78))' }}>
        {zh
          ? 'Fae / Rook 为受限子角色，仅由 Wopal 按任务委派，不作为主会话或默认预设候选。'
          : 'Fae and Rook are restricted subagent roles delegated by Wopal and are excluded from main-session defaults.'}
      </div>

      <Modal
        open={state.view !== null}
        onClose={closeView}
        closeLabel={zh ? '关闭' : 'Close'}
        title={state.view === null ? '' : `${zh ? '查看配置' : 'View configuration'} · ${state.view.title}`}
        footer={(
          <Button variant="outline" autoFocus onClick={closeView}>
            {zh ? '关闭' : 'Close'}
          </Button>
        )}
      >
        {state.view !== null && <pre className="wa-viewer-code">{state.view.content}</pre>}
      </Modal>
    </section>
  )
}

export interface CreatePluginMenuItemProps {
  readonly onDismiss?: () => void
  readonly useAgentPresets: SelectorHook<PresetRosterState>
  readonly load: () => Promise<void>
  readonly startCreatorDraft: () => void
}

/** 5. Creator menu entry (`plugins.add.actions`, id `create-plugin`). */
export function CreatePluginActionItem({
  onDismiss,
  useAgentPresets,
  load,
  startCreatorDraft,
}: CreatePluginMenuItemProps): ReactNode {
  const roster = useAgentPresets(s => s)
  const zh = isZhLocale()
  const enabled = roster.status === 'ready' && roster.options.some(option => option.id === 'cordis')

  useEffect(() => {
    void load()
  }, [load])

  const description = roster.status === 'idle' || roster.status === 'loading'
    ? (zh ? '正在检查创造模式是否可用' : 'Checking whether Creator mode is available')
    : roster.status === 'error' || roster.status === 'unavailable'
      ? (zh ? '暂不可用，重新打开菜单可重试' : 'Temporarily unavailable. Reopen this menu to retry')
      : enabled
        ? (zh ? '进入创造模式，制作自己的 DSH 插件' : 'Enter Creator mode and make your own DSH plugin')
        : (zh ? '当前配置未包含创造模式' : 'Creator mode is not included in this configuration')

  return (
    <MenuItemButton
      icon={<IconAgentPresetOutlineRegular size={14} />}
      disabled={!enabled}
      onSelect={() => {
        onDismiss?.()
        startCreatorDraft()
      }}
    >
      <span className="wa-menu-item">
        <span className="wa-menu-item-name">{zh ? '让 Agent 创建插件' : 'Let the agent create a plugin'}</span>
        <span className="wa-menu-item-desc" title={description}>{description}</span>
      </span>
    </MenuItemButton>
  )
}
