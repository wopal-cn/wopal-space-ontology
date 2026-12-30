import { isForbiddenRestrictedTool, } from '../shared/contract.js';
import { buildOnDemandMcpCatalog, probeOnDemandMcpRawNames, } from './mcp-catalog.js';
import { readWopalPtcBindings } from './ptc-registry-plugin.js';
import { findSpaceRoot, listOfficialSkillSummariesForRole, scanSpaceSkills, } from './space-skills.js';
/**
 * Acquire a target preset's live scope when `agentPresets.acquireScope` is
 * available, ensuring disposal even when the callback throws. Falls back to
 * `fallbackScope` in minimal unit-test hosts without `agentPresets`.
 */
export async function withRoleInspectionScope(ctx, role, fallbackScope, fn) {
    const presets = ctx.get('agentPresets');
    if (!presets?.acquireScope) {
        return fn(fallbackScope);
    }
    const lease = await presets.acquireScope(role);
    try {
        return await fn(lease.key);
    }
    finally {
        await lease[Symbol.asyncDispose]();
    }
}
function readToolsForRole(ctx, role, scope) {
    if (role === 'wopal') {
        const ptcBindings = readWopalPtcBindings(scope);
        if (ptcBindings)
            return ptcBindings;
    }
    const tools = ctx.get('tools');
    return tools ? tools.getAll(scope) : [];
}
export class CapabilityResolutionError extends Error {
    code;
    constructor(code, message) {
        super(message);
        this.code = code;
        this.name = 'CapabilityResolutionError';
    }
}
/** Describe a human-readable runtime source label for capability listings. */
function describeToolSource(toolName) {
    const match = /^mcp__([A-Za-z0-9_-]{1,32})__(.+)$/.exec(toolName);
    return match?.[1] ? `mcp:${match[1]}` : 'registered';
}
export function resolveChildToolPlan(params) {
    const { ctx, role, baselineTools, requestedTools, scope } = params;
    const toolsSvc = ctx.get('tools');
    const availableNames = new Set();
    if (toolsSvc) {
        // Collect live registered tools visible inside the target role scope.
        for (const def of toolsSvc.getAll(scope)) {
            availableNames.add(def.name);
        }
    }
    const onDemandCatalog = params.onDemandCatalog ?? buildOnDemandMcpCatalog(ctx, scope);
    const grantsByName = new Map();
    const onDemandByPublicName = new Map();
    // 1. Freeze baseline tools by exact name. Optional baseline tools stay allowed
    //    even when absent right now; only schedule pre-turn on-demand loads for
    //    tools the server's own catalog actually offers (never block unrelated
    //    delegations on a removed optional baseline tool).
    for (const name of baselineTools) {
        if (isForbiddenRestrictedTool(name))
            continue;
        grantsByName.set(name, { name });
        if (!availableNames.has(name)) {
            for (const entry of onDemandCatalog.values()) {
                const rawToolName = entry.rawByPublicName.get(name);
                if (rawToolName !== undefined) {
                    onDemandByPublicName.set(name, {
                        serverName: entry.serverName,
                        loaderName: entry.loaderName,
                        rawToolName,
                        publicName: name,
                    });
                    break;
                }
            }
        }
    }
    // 2. Validate and merge explicit task-requested tools (strict fail-closed on forbidden or missing tools).
    for (const name of requestedTools) {
        if (typeof name !== 'string' || !name.trim() || name.trim() !== name || name.includes('*')) {
            throw new CapabilityResolutionError('TOOL_FORBIDDEN', `Invalid explicit tool name "${String(name)}" for ${role}: exact non-wildcard names are required.`);
        }
        if (isForbiddenRestrictedTool(name)) {
            throw new CapabilityResolutionError('TOOL_FORBIDDEN', `Tool "${name}" is forbidden for restricted role "${role}".`);
        }
        if (availableNames.has(name)) {
            grantsByName.set(name, { name });
            continue;
        }
        // Not eagerly registered: admit only exact public names verified in an active
        // on-demand server's catalog mapping (never guess raw names from prefixes).
        let matched = false;
        for (const entry of onDemandCatalog.values()) {
            const rawToolName = entry.rawByPublicName.get(name);
            if (rawToolName !== undefined) {
                grantsByName.set(name, { name });
                onDemandByPublicName.set(name, {
                    serverName: entry.serverName,
                    loaderName: entry.loaderName,
                    rawToolName,
                    publicName: name,
                });
                matched = true;
                break;
            }
        }
        if (matched)
            continue;
        throw new CapabilityResolutionError('TOOL_UNAVAILABLE', `Requested tool "${name}" is not available from any active shared provider for "${role}".`);
    }
    return {
        grants: [...grantsByName.values()],
        onDemandMcp: [...onDemandByPublicName.values()],
    };
}
/** Resolve a restricted child tool plan inside the target role's live preset scope. */
export async function resolveChildToolPlanForRole(params) {
    return withRoleInspectionScope(params.ctx, params.role, undefined, async (scope) => {
        const initialCatalog = buildOnDemandMcpCatalog(params.ctx, scope);
        const hasUnresolvedRequest = [...params.baselineTools, ...params.requestedTools].some(name => {
            if (isForbiddenRestrictedTool(name))
                return false;
            const registered = params.ctx.get('tools')?.getAll(scope).some(def => def.name === name);
            if (registered)
                return false;
            for (const entry of initialCatalog.values()) {
                if (entry.rawByPublicName.has(name))
                    return false;
            }
            return /^mcp__/.test(name);
        });
        const catalog = hasUnresolvedRequest
            ? buildOnDemandMcpCatalog(params.ctx, scope, await probeOnDemandMcpRawNames(params.ctx, scope, initialCatalog))
            : initialCatalog;
        return resolveChildToolPlan({ ...params, scope, onDemandCatalog: catalog });
    });
}
/** Build a live capability discovery report for a role (`wopal` / `fae` / `rook`). */
export function buildCapabilitiesReport(params) {
    const { ctx, role, cwd, baselineTools, scope, toolsOverride, extraSkills } = params;
    const liveTools = toolsOverride ?? readToolsForRole(ctx, role, scope);
    const toolEntries = [];
    const seenTools = new Set();
    const baselineSet = new Set(baselineTools);
    for (const def of liveTools) {
        if (seenTools.has(def.name))
            continue;
        seenTools.add(def.name);
        const source = describeToolSource(def.name);
        const forbidden = isForbiddenRestrictedTool(def.name);
        let toolScope;
        if (role === 'wopal') {
            toolScope = forbidden ? 'orchestrator-only' : 'shared';
        }
        else if (forbidden) {
            toolScope = 'forbidden';
        }
        else if (baselineSet.has(def.name)) {
            toolScope = 'restricted-default';
        }
        else {
            toolScope = 'task-grantable';
        }
        toolEntries.push({
            kind: 'tool',
            name: def.name,
            source,
            available: true,
            scope: toolScope,
        });
    }
    // The settings picker must also expose names already published by active
    // on-demand MCP loaders. Discovery is read-only; actual loading and scope
    // enforcement still happen at delegation, never in the settings page.
    if (role !== 'wopal') {
        for (const server of buildOnDemandMcpCatalog(ctx, scope).values()) {
            for (const name of server.rawByPublicName.keys()) {
                if (seenTools.has(name) || isForbiddenRestrictedTool(name))
                    continue;
                seenTools.add(name);
                toolEntries.push({
                    kind: 'tool', name, source: describeToolSource(name), available: true,
                    scope: baselineSet.has(name) ? 'restricted-default' : 'task-grantable',
                    reason: 'Published by an active on-demand MCP loader; verified and loaded at delegation.',
                });
            }
        }
    }
    // Include baseline tools that are currently absent so management queries reflect real availability.
    if (role !== 'wopal') {
        for (const name of baselineTools) {
            if (seenTools.has(name))
                continue;
            seenTools.add(name);
            const source = describeToolSource(name);
            toolEntries.push({
                kind: 'tool',
                name,
                source,
                available: false,
                scope: 'restricted-default',
                reason: 'Configured in baseline, but not currently registered in this role scope.',
            });
        }
    }
    const spaceRoot = findSpaceRoot(cwd);
    const skillMap = new Map();
    if (spaceRoot) {
        for (const skill of scanSpaceSkills(spaceRoot)) {
            skillMap.set(skill.name, {
                kind: 'skill',
                name: skill.name,
                source: skill.skillDir,
                providerId: 'wopal-space',
                available: true,
                scope: role === 'wopal' ? 'shared' : 'task-grantable',
            });
        }
    }
    if (extraSkills) {
        for (const skill of extraSkills) {
            if (skillMap.has(skill.name))
                continue;
            skillMap.set(skill.name, {
                kind: 'skill',
                name: skill.name,
                source: skill.path ?? skill.source,
                providerId: skill.provider,
                available: true,
                scope: role === 'wopal' ? 'shared' : 'task-grantable',
            });
        }
    }
    const skillEntries = [...skillMap.values()];
    return {
        role,
        spaceRoot,
        tools: toolEntries.sort((a, b) => a.name.localeCompare(b.name)),
        skills: skillEntries.sort((a, b) => a.name.localeCompare(b.name)),
    };
}
async function discoverExtraSkillsForRole(ctx, role, cwd, scope) {
    if (role === 'wopal') {
        const skillsSvc = ctx.get('skills');
        if (!skillsSvc)
            return [];
        try {
            const list = await skillsSvc.list({ cwd, scope });
            return list
                .filter(item => item.provider !== 'wopal-space')
                .map(item => ({
                name: item.name,
                source: item.source,
                provider: item.provider,
                ...(item.path ? { path: item.path } : {}),
            }));
        }
        catch {
            return [];
        }
    }
    return listOfficialSkillSummariesForRole(role, { cwd });
}
/** Build a capability report inside the target role's live preset scope (or caller scope for live Wopal). */
export async function buildCapabilitiesReportForRole(params) {
    if (params.role === 'wopal' && params.callerScope) {
        const extraSkills = await discoverExtraSkillsForRole(params.ctx, 'wopal', params.cwd, params.callerScope);
        return buildCapabilitiesReport({
            ...params,
            scope: params.callerScope,
            toolsOverride: readToolsForRole(params.ctx, 'wopal', params.callerScope),
            extraSkills,
        });
    }
    return withRoleInspectionScope(params.ctx, params.role, params.callerScope, async (scope) => {
        const extraSkills = await discoverExtraSkillsForRole(params.ctx, params.role, params.cwd, scope);
        return buildCapabilitiesReport({
            ...params,
            scope,
            toolsOverride: readToolsForRole(params.ctx, params.role, scope),
            extraSkills,
        });
    });
}
