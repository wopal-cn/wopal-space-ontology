import type { Context } from '@deepseek-ai/cordis';
import type { Agent, AgentOptions } from '@deepseek-ai/dsh-agent';
import { type ToolDefinition } from '@deepseek-ai/dsh-tools';
import { isSameModelRoute, type ModelRouteSelection, type ResolvedWopalAgentsConfig, type RestrictedRole } from '../shared/contract.js';
import { WopalAgentGrantsStore } from './grants-store.js';
export interface ModelResolutionResult {
    readonly agentOptions?: AgentOptions;
    readonly appliedRoute?: ModelRouteSelection;
}
export interface DelegationDeps {
    readonly grants: WopalAgentGrantsStore;
    readonly getConfig: () => ResolvedWopalAgentsConfig;
    readonly resolveChildModel?: (params: {
        readonly ctx: Context;
        readonly role: RestrictedRole;
        readonly parent: Agent;
        readonly explicit?: {
            provider?: string;
            model?: string;
            reasoningEffort?: string;
        };
        readonly signal?: AbortSignal;
    }) => Promise<ModelResolutionResult> | ModelResolutionResult;
}
/** Resolve the owning preset ID of an Agent using agentPresets service when present. */
export declare function resolveAgentPresetId(ctx: Context, agent: Agent): string | undefined;
/**
 * Create the `subagent_fae` or `subagent_rook` tool bound to a fixed target role.
 */
export declare function createSpecializedDelegationTool(role: RestrictedRole, deps: DelegationDeps): ToolDefinition;
/**
 * Install the serial `agent/created` gate on the host context so every Fae/Rook
 * child session applies its frozen durable grant BEFORE its first model request.
 */
export declare function registerGrantEnforcementLifecycle(ctx: Context, deps: DelegationDeps): () => void;
export { isSameModelRoute };
