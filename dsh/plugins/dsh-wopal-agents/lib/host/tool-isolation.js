import { scopeOf } from '@deepseek-ai/dsh-scope';
import { isForbiddenRestrictedTool } from '../shared/contract.js';
/**
 * ToolRegistry root wrapper that enforces an exact tool-name allowlist
 * across inherited, same-scope, late-registered, and on-demand MCP registrations.
 */
export class FilteredToolRegistry {
    included = new Set();
    allowedNames = new Set();
    constructor(grants) {
        for (const grant of grants) {
            if (isForbiddenRestrictedTool(grant.name))
                continue;
            this.allowedNames.add(grant.name);
        }
    }
    /** Direct root registrations are intentionally rejected so all tools pass through ctx.tools. */
    register(tool) {
        throw new Error(`FilteredToolRegistry does not accept direct registration of "${tool.name}"`);
    }
    include(registry) {
        this.included.add(registry);
        return () => {
            this.included.delete(registry);
        };
    }
    isAllowed(tool) {
        if (!tool)
            return false;
        if (isForbiddenRestrictedTool(tool.name))
            return false;
        return this.allowedNames.has(tool.name);
    }
    get(name, scope) {
        if (isForbiddenRestrictedTool(name))
            return undefined;
        if (!this.allowedNames.has(name))
            return undefined;
        for (const registry of this.included) {
            const tool = registry.get(name, scope);
            if (tool) {
                return this.isAllowed(tool) ? tool : undefined;
            }
        }
        return undefined;
    }
    getAll(scope) {
        const seen = new Set();
        const result = [];
        for (const registry of this.included) {
            for (const tool of registry.getAll(scope)) {
                if (seen.has(tool.name))
                    continue;
                if (!this.isAllowed(tool))
                    continue;
                seen.add(tool.name);
                result.push(tool);
            }
        }
        return result;
    }
}
/** Direct `ctx.systemPrompt.section()` names mapped to their required tool name(s). */
const SECTION_TOOL_REQUIREMENTS = {
    'tool:bash': ['bash'],
    'tool:pwsh': ['pwsh'],
    'tool:jobs': ['job_list', 'job_output', 'job_kill'],
    'tool:web_search': ['web_search'],
    'tool:web_fetch': ['web_fetch'],
    'tool:workflow': ['workflow'],
    'tool:ralph': ['ralph'],
    'tool:plan-mode': ['exit_plan_mode'],
    'tool:goal': ['goal_create'],
};
/** Check whether a system prompt section should be stripped for the allowed tool set. */
function isSectionDisallowed(sectionName, allowedNames) {
    const required = SECTION_TOOL_REQUIREMENTS[sectionName];
    if (required) {
        return !required.some(toolName => allowedNames.has(toolName));
    }
    // Hide on-demand MCP loader catalogs unconditionally for restricted roles.
    if (sectionName.startsWith('mcp:') && sectionName.endsWith(':tools')) {
        return true;
    }
    // Standard `tool:<name>` guidance sections registered via direct section().
    if (sectionName.startsWith('tool:')) {
        const candidate = sectionName.slice('tool:'.length);
        if (candidate === 'subagent' || isForbiddenRestrictedTool(candidate))
            return true;
    }
    return false;
}
/** Filter hardcoded lines referencing unauthorized tools inside shared contexts (e.g. subagent:identity). */
function filterContextText(name, text, allowedNames) {
    if (name !== 'subagent:identity')
        return text;
    const lines = text.split('\n');
    const kept = lines.filter((line) => {
        if (line.includes('send_message') && !allowedNames.has('send_message'))
            return false;
        if (line.includes('list_agents') && !allowedNames.has('list_agents'))
            return false;
        if (line.includes('wait_agent') && !allowedNames.has('wait_agent'))
            return false;
        if (line.includes('interrupt_agent') && !allowedNames.has('interrupt_agent'))
            return false;
        return true;
    });
    return kept.join('\n');
}
/**
 * Install unified tool & prompt isolation onto a restricted Agent's scoped context.
 * Returns a disposer that tears down all three guards cleanly.
 */
export function installRestrictedAgentIsolation(agentCtx, grants) {
    const allowedNames = new Set();
    for (const grant of grants) {
        if (isForbiddenRestrictedTool(grant.name))
            continue;
        allowedNames.add(grant.name);
    }
    if (scopeOf(agentCtx) === undefined) {
        throw new Error('Cannot install tool isolation on an unscoped context; agent.ctx must carry an Agent scope.');
    }
    const tools = agentCtx.get('tools');
    if (!tools) {
        throw new Error('Cannot install tool isolation: ctx.tools service is unavailable on agent scope.');
    }
    const root = new FilteredToolRegistry(grants);
    const disposeRoot = tools.setRoot(root);
    const disposeGuard = tools.guard((execution) => {
        const toolName = execution.name;
        if (isForbiddenRestrictedTool(toolName)) {
            return `Tool "${toolName}" is forbidden for this restricted role.`;
        }
        if (!allowedNames.has(toolName)) {
            return `Tool "${toolName}" is not granted to this child session.`;
        }
        if (!execution.definition) {
            return `Tool "${toolName}" has no resolved definition.`;
        }
        return undefined;
    });
    const disposePrompt = agentCtx.on('system-prompt/assemble', async (_assembly, _ctx, next) => {
        const result = await next();
        for (const section of result.sections) {
            if (isSectionDisallowed(section.name, allowedNames)) {
                section.text = '';
            }
        }
        for (const ctxEntry of result.contexts) {
            ctxEntry.text = filterContextText(ctxEntry.name, ctxEntry.text, allowedNames);
        }
        return result;
    });
    return () => {
        disposePrompt();
        disposeGuard();
        disposeRoot();
    };
}
