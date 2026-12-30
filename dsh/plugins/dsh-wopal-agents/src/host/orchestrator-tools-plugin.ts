/**
 * Runtime bridge connecting the top-level `wopal-agents` host plugin to
 * Wopal's preset-scoped orchestrator tools (`subagent_fae`, `subagent_rook`,
 * `wopal_agents`) without exposing those tools to Fae/Rook or the global scope.
 */
import type { Context } from '@deepseek-ai/cordis'
import type { DelegationDeps } from './delegation.js'
import { createSpecializedDelegationTool } from './delegation.js'
import type { ManagementToolDeps } from './management-tool.js'
import { createManagementTool } from './management-tool.js'

export interface OrchestratorBridge {
  readonly delegation: DelegationDeps
  readonly management: ManagementToolDeps
}

let activeBridge: OrchestratorBridge | undefined

export function setOrchestratorBridge(bridge: OrchestratorBridge | undefined): void {
  activeBridge = bridge
}

export function getOrchestratorBridge(): OrchestratorBridge | undefined {
  return activeBridge
}

export const name = 'wopal-orchestrator-tools'
export const inject = ['tools', 'subagents']

export function apply(ctx: Context): void {
  const bridge = activeBridge
  if (!bridge) {
    throw new Error('wopal-orchestrator-tools requires an active wopal-agents host instance.')
  }
  const disposers = [
    ctx.tools.register(createSpecializedDelegationTool('fae', bridge.delegation)),
    ctx.tools.register(createSpecializedDelegationTool('rook', bridge.delegation)),
    ctx.tools.register(createManagementTool(bridge.management)),
  ]
  ctx.effect(() => () => {
    for (const dispose of disposers) dispose()
  }, 'wopal-orchestrator-tools')
}
