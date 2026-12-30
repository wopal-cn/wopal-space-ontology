/**
 * Subpath plugin entrypoint (`@wopal/dsh-wopal-agents/ptc-registry`).
 *
 * Thin wrapper around the official `@deepseek-ai/dsh-tool-registry-ptc`
 * `PtcToolRegistry` that mounts the exact same `run_code` root while exposing
 * the official public `.bindings(scope)` method to `list_capabilities('wopal')`
 * (since `ctx.tools.getAll(wopalScope)` only returns `[run_code]` under PTC).
 */
import type { Context } from '@deepseek-ai/cordis'
import { scopeChainOf, scopeOf, type ScopeKey } from '@deepseek-ai/dsh-scope'
import { Config as PtcConfig, PtcToolRegistry } from '@deepseek-ai/dsh-tool-registry-ptc'
import { RUN_CODE_NAME, type ToolDefinition } from '@deepseek-ai/dsh-tools'

type BindingsReader = (scope?: ScopeKey) => readonly ToolDefinition[]

const readersByScope = new Map<ScopeKey, BindingsReader>()

/**
 * Read live PTC program bindings for the nearest owning `wopal` preset scope
 * in `scope`'s ancestry chain. Returns `undefined` when no wrapper is active.
 */
export function readWopalPtcBindings(scope?: ScopeKey): readonly ToolDefinition[] | undefined {
  if (!scope) return undefined
  for (const key of scopeChainOf(scope)) {
    const reader = readersByScope.get(key)
    if (reader) return reader(scope)
  }
  return undefined
}

export const name = 'wopal-ptc-tool-registry'
export const inject = ['tools', 'systemPrompt', 'ptcRuntime']
export const Config = PtcConfig

export function apply(ctx: Context, config: Partial<PtcConfig>): void {
  const registry = new PtcToolRegistry(ctx, {
    name: RUN_CODE_NAME,
    config,
    host: 'bound',
  })
  const ownerKey = scopeOf(ctx)
  const disposeRoot = registry.mountRoot()
  if (ownerKey) {
    readersByScope.set(ownerKey, scope => registry.bindings(scope))
  }
  ctx.effect(() => () => {
    if (ownerKey) {
      readersByScope.delete(ownerKey)
    }
    disposeRoot()
  }, 'wopal-ptc-tool-registry')
}
