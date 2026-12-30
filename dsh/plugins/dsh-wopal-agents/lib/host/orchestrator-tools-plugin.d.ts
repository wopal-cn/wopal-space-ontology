/**
 * Runtime bridge connecting the top-level `wopal-agents` host plugin to
 * Wopal's preset-scoped orchestrator tools (`subagent_fae`, `subagent_rook`,
 * `wopal_agents`) without exposing those tools to Fae/Rook or the global scope.
 */
import type { Context } from '@deepseek-ai/cordis';
import type { DelegationDeps } from './delegation.js';
import type { ManagementToolDeps } from './management-tool.js';
export interface OrchestratorBridge {
    readonly delegation: DelegationDeps;
    readonly management: ManagementToolDeps;
}
export declare function setOrchestratorBridge(bridge: OrchestratorBridge | undefined): void;
export declare function getOrchestratorBridge(): OrchestratorBridge | undefined;
export declare const name = "wopal-orchestrator-tools";
export declare const inject: string[];
export declare function apply(ctx: Context): void;
