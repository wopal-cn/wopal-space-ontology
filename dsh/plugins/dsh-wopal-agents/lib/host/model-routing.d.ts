/**
 * Model routing contract for @wopal/dsh-wopal-agents (AC-7).
 *
 * - Wopal main sessions:
 *   explicit selection > wopalModel role default > official Web Profile default.
 *   Applied ONLY on `agent/inbox/claimed` when preset is `wopal` and the session
 *   has neither `pending` nor `lastUsed` model selection yet. Never writes the
 *   official global default.
 * - Fae/Rook delegated sessions (4-level priority):
 *   1) explicit delegated model (enforcing official subagentModelSelection auth)
 *   2) role-specific default (`faeModel` / `rookModel`)
 *   3) official `subagentModelSelection.defaultRoute()`
 *   4) delegating parent's current effective model
 * - Fork keeps official parent-model inheritance unchanged.
 * - Invalid explicit or configured routes fail explicitly (never silently fall back).
 */
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { ModelRouteSelection, ResolvedWopalAgentsConfig, RestrictedRole } from '../shared/contract.js';
import type { ModelResolutionResult } from './delegation.js';
export declare class ModelRoutingError extends Error {
    readonly code: 'MODEL_ROUTE_UNAVAILABLE' | 'MODEL_ROUTE_NOT_ALLOWED' | 'MODEL_SELECTION_DISABLED' | 'INVALID_MODEL_SELECTION_SETTINGS';
    constructor(code: 'MODEL_ROUTE_UNAVAILABLE' | 'MODEL_ROUTE_NOT_ALLOWED' | 'MODEL_SELECTION_DISABLED' | 'INVALID_MODEL_SELECTION_SETTINGS', message: string);
}
/** Inspect whether an agent's session already has a pending or used model selection. */
export declare function hasRecordedModelSelection(ctx: Context, agent: Agent): boolean;
/**
 * Resolve the model route for a delegated Fae/Rook child session using the
 * exact 4-level priority contract:
 * 1. Explicit delegated model (must satisfy official subagentModelSelection authorization)
 * 2. User role-specific default (`faeModel` / `rookModel`)
 * 3. Official `subagentModelSelection.defaultRoute()`
 * 4. Delegating parent's current effective model
 */
export declare function resolveRestrictedChildModel(params: {
    readonly ctx: Context;
    readonly role: RestrictedRole;
    readonly parent: Agent;
    readonly config: ResolvedWopalAgentsConfig;
    readonly explicit?: ModelRouteSelection;
    readonly signal?: AbortSignal;
}): Promise<ModelResolutionResult>;
/**
 * Attach the synchronous `agent/inbox/claimed` listener that applies `wopalModel`
 * strictly on the first claimed input of a Wopal session with no recorded route.
 */
export declare function registerWopalDefaultModelHook(ctx: Context, deps: {
    readonly getConfig: () => ResolvedWopalAgentsConfig;
}): () => void;
