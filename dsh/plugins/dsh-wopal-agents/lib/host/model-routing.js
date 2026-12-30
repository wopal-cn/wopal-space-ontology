import { resolveAgentPresetId } from './delegation.js';
export class ModelRoutingError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = 'ModelRoutingError';
    }
}
function sameRoute(a, b) {
    return Boolean(a && b && a.provider === b.provider && a.model === b.model);
}
/** Inspect whether an agent's session already has a pending or used model selection. */
export function hasRecordedModelSelection(ctx, agent) {
    const projections = ctx.get('sessionProjections');
    const snapshot = projections?.getProjections?.(agent.session, ['modelSelection']);
    // A projection transition failure must not let the default overwrite a choice.
    if (snapshot?.meta?.modelSelection?.error)
        return true;
    const selected = snapshot?.values?.modelSelection;
    if (selected && (selected.lastUsed != null || selected.next != null)) {
        return true;
    }
    // Fallback for a Session whose request header exists without the projection unit.
    const headerCfg = agent.session.requestHeader?.()?.config;
    return Boolean(headerCfg?.provider && headerCfg?.model);
}
function toAgentOptions(route) {
    return {
        provider: route.provider,
        model: route.model,
        ...(route.reasoningEffort ? { reasoningEffort: route.reasoningEffort } : {}),
    };
}
/** Use the same live exact-route preflight as official tool-subagent.
 * Do not pin adapter defaults or cache discovery results. */
async function validateChildRoute(ctx, route, signal) {
    const llm = ctx.get('llm');
    if (!llm) {
        throw new ModelRoutingError('MODEL_ROUTE_UNAVAILABLE', 'Cannot validate child model: LLM service is unavailable.');
    }
    await llm.resolveCallConfig({
        provider: route.provider,
        model: route.model,
        ...(route.reasoningEffort ? { reasoningEffort: route.reasoningEffort } : {}),
    }, signal);
    signal?.throwIfAborted();
    return { appliedRoute: route, agentOptions: toAgentOptions(route) };
}
/**
 * Resolve the model route for a delegated Fae/Rook child session using the
 * exact 4-level priority contract:
 * 1. Explicit delegated model (must satisfy official subagentModelSelection authorization)
 * 2. User role-specific default (`faeModel` / `rookModel`)
 * 3. Official `subagentModelSelection.defaultRoute()`
 * 4. Delegating parent's current effective model
 */
export async function resolveRestrictedChildModel(params) {
    const { ctx, role, parent, config, explicit, signal } = params;
    const selectionSettings = ctx.get('subagentModelSelection');
    const parentRoute = parent.model?.current();
    // Level 1: Explicit delegated model (governed by official subagentModelSelection).
    if (explicit) {
        const allowed = selectionSettings?.allowedRoutes?.();
        if (allowed === undefined) {
            // As in official tool-subagent, a missing or disabled policy permits only the parent route.
            if (!sameRoute(explicit, parentRoute)) {
                throw new ModelRoutingError('MODEL_ROUTE_NOT_ALLOWED', `child LLM route "${explicit.provider}/${explicit.model}" is not allowed by the current subagent model selection setting; while subagent model selection is disabled, explicit selection is limited to the parent route`);
            }
        }
        else if (allowed.length === 0) {
            throw new ModelRoutingError('INVALID_MODEL_SELECTION_SETTINGS', 'subagent model selection is enabled with an empty allowed routes list');
        }
        else if (!allowed.some(r => sameRoute(r, explicit))) {
            throw new ModelRoutingError('MODEL_ROUTE_NOT_ALLOWED', `child LLM route "${explicit.provider}/${explicit.model}" is not allowed by the current subagent model selection setting`);
        }
        return validateChildRoute(ctx, explicit, signal);
    }
    // Level 2: Role-specific user default (`faeModel` / `rookModel`).
    const roleDefault = role === 'fae' ? config.faeModel : config.rookModel;
    if (roleDefault) {
        return validateChildRoute(ctx, roleDefault, signal);
    }
    // Level 3: Official subagentModelSelection.defaultRoute().
    const officialDefault = selectionSettings?.defaultRoute?.();
    if (officialDefault) {
        const route = {
            provider: officialDefault.provider,
            model: officialDefault.model,
            ...(officialDefault.reasoningEffort ? { reasoningEffort: officialDefault.reasoningEffort } : {}),
        };
        return validateChildRoute(ctx, route, signal);
    }
    // Level 4: Delegating parent's current effective model.
    if (parentRoute?.provider && parentRoute?.model) {
        const inherited = {
            provider: parentRoute.provider,
            model: parentRoute.model,
            ...(parentRoute.reasoningEffort ? { reasoningEffort: String(parentRoute.reasoningEffort) } : {}),
        };
        return validateChildRoute(ctx, inherited, signal);
    }
    return {};
}
/**
 * Attach the synchronous `agent/inbox/claimed` listener that applies `wopalModel`
 * strictly on the first claimed input of a Wopal session with no recorded route.
 */
export function registerWopalDefaultModelHook(ctx, deps) {
    return ctx.on('agent/inbox/claimed', ({ agent }) => {
        const presetId = resolveAgentPresetId(ctx, agent);
        if (presetId !== 'wopal')
            return;
        // Do not overwrite an explicit user choice or an already-routed session.
        if (hasRecordedModelSelection(ctx, agent))
            return;
        const wopalDefault = deps.getConfig().wopalModel;
        if (!wopalDefault)
            return;
        // This is a non-vetoing notification. Record the complete selection first;
        // the official request preparation resolves the live adapter and rejects
        // invalid routes/efforts. Throwing here would silently keep AgentOptions.
        agent.model.select({
            provider: wopalDefault.provider,
            model: wopalDefault.model,
            ...(wopalDefault.reasoningEffort ? { reasoningEffort: wopalDefault.reasoningEffort } : {}),
        });
    }, { global: true });
}
