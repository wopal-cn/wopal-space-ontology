/**
 * Minimal Node/Vitest double for `@deepseek-ai/dsh-client-ui-primitives/client`.
 *
 * The real package's `./client` export is a browser-only `window.__ModuleLoader__.load(...)`
 * bundle supplied by DSH Web at runtime. In production (`scripts/build.mjs`), esbuild
 * keeps `@deepseek-ai/dsh-client-ui-primitives/client` external so the browser resolves
 * the real DSH primitives bundle. This file is used exclusively via Vitest alias.
 */
import { createElement, type ReactNode } from 'react'

export function IconAgentPresetOutlineRegular(props: { size?: number; className?: string }): ReactNode {
  return createElement('span', { 'data-icon': 'agent-preset', ...props })
}

export function IconChevronDownOutlineRegular(props: { size?: number; className?: string }): ReactNode {
  return createElement('span', { 'data-icon': 'chevron-down', ...props })
}

export function IconBrowseOutlineRegular(props: { size?: number; className?: string }): ReactNode {
  return createElement('span', { 'data-icon': 'browse', ...props })
}

export function IconPlusOutlineRegular(props: { size?: number; className?: string }): ReactNode {
  return createElement('span', { 'data-icon': 'plus', ...props })
}

export function IconWarningOutlineRegular(props: { size?: number; className?: string }): ReactNode {
  return createElement('span', { 'data-icon': 'warning', ...props })
}

export function Button({
  children,
  onClick,
  disabled,
}: {
  children?: ReactNode
  onClick?: () => void
  disabled?: boolean
  variant?: string
  autoFocus?: boolean
}): ReactNode {
  return createElement('button', { type: 'button', onClick, disabled }, children)
}

export function Tag({ children, tone }: { children?: ReactNode; tone?: string }): ReactNode {
  return createElement('span', { 'data-tag-tone': tone }, children)
}

export function Menu({
  open,
  anchor,
  items,
  selectedId,
  onSelect,
}: {
  open: boolean
  anchor: ReactNode
  items?: ReadonlyArray<{ id: string; label: ReactNode }>
  selectedId?: string
  onSelect?: (id: string) => void
  onClose?: () => void
  align?: string
  side?: string
  portal?: boolean
}): ReactNode {
  return createElement(
    'div',
    { 'data-menu-open': String(open), 'data-selected-id': selectedId ?? '' },
    anchor,
    open && items
      ? createElement(
          'div',
          { role: 'menu' },
          items.map(item =>
            createElement(
              'button',
              {
                key: item.id,
                type: 'button',
                role: 'menuitem',
                'data-item-id': item.id,
                onClick: () => onSelect?.(item.id),
              },
              item.label,
            )),
        )
      : null,
  )
}

export function MenuItemButton({
  children,
  disabled,
  onSelect,
}: {
  children?: ReactNode
  icon?: ReactNode
  disabled?: boolean
  onSelect: () => void
}): ReactNode {
  return createElement('button', { type: 'button', role: 'menuitem', disabled, onClick: onSelect }, children)
}

export function Modal({
  open,
  title,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: string
  closeLabel: string
  children?: ReactNode
  footer?: ReactNode
}): ReactNode {
  if (!open) return null
  return createElement('div', { role: 'dialog', 'aria-label': title }, children, footer)
}

export function Toast({ text }: { text: string; icon?: ReactNode; holdMs?: number; anchor?: Element | null; onDone?: () => void }): ReactNode {
  return createElement('div', { role: 'status', 'data-toast': 'true' }, text)
}
