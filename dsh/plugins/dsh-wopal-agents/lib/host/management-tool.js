import { defineTool } from '@deepseek-ai/dsh-tools';
import { validateExactSkillList, } from '../shared/contract.js';
import { buildCapabilitiesReportForRole } from './capability-registry.js';
import { findSpaceRoot, invalidateRoleSkillProviders, isPathInside, listOfficialSkillNamesForRole, scanSpaceSkills, updateSkillGrantBinding, } from './space-skills.js';
const VALID_ROLES = new Set(['wopal', 'fae', 'rook']);
function assertRole(value) {
    if (typeof value !== 'string' || !VALID_ROLES.has(value)) {
        throw new Error(`Invalid role "${String(value)}": expected "wopal", "fae", or "rook".`);
    }
    return value;
}
/**
 * Resolve a descendant target name/path strictly within the calling Wopal's
 * subagent tree. Rejects bare filesystem paths, `lead`, cross-tree IDs, and
 * non-Fae/Rook sessions.
 */
async function resolveVerifiedChildId(callerCtx, caller, target, signal) {
    if (!target || typeof target !== 'string' || target.trim() !== target) {
        throw new Error('append_skills requires a non-empty target agent name or path from list_agents.');
    }
    if (target === 'lead') {
        throw new Error('append_skills cannot target the lead Wopal agent.');
    }
    if (target.startsWith('/') || target.startsWith('.') || target.startsWith('~') || target.includes('\\')) {
        throw new Error(`append_skills does not accept raw filesystem paths: "${target}".`);
    }
    const subagents = callerCtx.get('subagents');
    if (!subagents) {
        throw new Error('subagents service is unavailable.');
    }
    const root = subagents.rootOf(caller);
    const descendants = await subagents.listDescendants(root.id, signal);
    const childrenByParent = new Map();
    const byPath = new Map();
    for (const entry of descendants) {
        if (entry.kind !== 'child')
            continue;
        if (entry.path)
            byPath.set(entry.path, entry.id);
        const siblings = childrenByParent.get(entry.parentId) ?? [];
        siblings.push(entry.id);
        childrenByParent.set(entry.parentId, siblings);
    }
    // Only the calling Wopal's own descendants are eligible; siblings and
    // other branches in the same tree are excluded.
    const verifiedDescendantIds = new Set();
    const pending = [...(childrenByParent.get(caller.id) ?? [])];
    while (pending.length > 0) {
        const id = pending.pop();
        if (id === undefined || verifiedDescendantIds.has(id))
            continue;
        verifiedDescendantIds.add(id);
        pending.push(...(childrenByParent.get(id) ?? []));
    }
    let resolvedId = byPath.get(target);
    if (resolvedId && !verifiedDescendantIds.has(resolvedId)) {
        resolvedId = undefined;
    }
    if (!resolvedId) {
        try {
            const candidate = await subagents.resolveName(caller, target, signal);
            if (candidate && verifiedDescendantIds.has(candidate)) {
                resolvedId = candidate;
            }
        }
        catch {
            resolvedId = undefined;
        }
    }
    if (!resolvedId && verifiedDescendantIds.has(target)) {
        resolvedId = target;
    }
    if (!resolvedId) {
        throw new Error(`Target "${target}" is not a verifiable descendant of the current Wopal session.`);
    }
    return resolvedId;
}
export function createManagementTool(deps) {
    return defineTool({
        name: 'wopal_agents',
        description: 'Manage Wopal Agents capabilities, protected Web Profile preferences, and runtime skill grants for descendant Fae/Rook sessions.',
        parameters: {
            action: {
                type: 'string',
                required: true,
                enum: ['list_capabilities', 'get_config', 'set_config', 'reset_config', 'append_skills'],
                description: 'Management operation to execute.',
            },
            role: {
                type: 'string',
                enum: ['wopal', 'fae', 'rook'],
                description: 'Target role for list_capabilities.',
            },
            field: {
                type: 'string',
                description: 'Config field name for set_config or reset_config.',
            },
            value: {
                type: 'string',
                description: 'JSON-encoded value for set_config (e.g. ["read","grep"], true, or {"provider":"p","model":"m"}).',
            },
            revision: {
                type: 'string',
                description: 'Expected revision token from get_config for set_config or reset_config.',
            },
            target: {
                type: 'string',
                description: 'Descendant agent name or path from list_agents for append_skills.',
            },
            skills: {
                type: 'array',
                items: { type: 'string' },
                description: 'Exact skill names to append for append_skills (append-only, idempotent).',
            },
        },
        output: {
            schema: { type: 'string' },
            render: (_args, value) => [{ type: 'text', text: value }],
        },
        execute: async (args, exec) => {
            const caller = exec.agent;
            const callerCtx = caller?.ctx;
            switch (args.action) {
                case 'list_capabilities': {
                    const role = assertRole(args.role);
                    const cfg = deps.configService.getSnapshot().effective;
                    const baselineTools = role === 'fae'
                        ? cfg.faeTools
                        : role === 'rook'
                            ? cfg.rookTools
                            : [];
                    const cwd = caller?.session.header.cwd;
                    const report = await buildCapabilitiesReportForRole({
                        ctx: callerCtx,
                        role,
                        cwd,
                        baselineTools,
                        callerScope: caller,
                    });
                    return JSON.stringify(report);
                }
                case 'get_config': {
                    return JSON.stringify(deps.configService.getSnapshot());
                }
                case 'set_config': {
                    if (!args.field)
                        throw new Error('set_config requires `field`.');
                    if (!args.revision)
                        throw new Error('set_config requires `revision`.');
                    if (args.value === undefined)
                        throw new Error('set_config requires `value` (JSON-encoded).');
                    let parsed;
                    try {
                        parsed = JSON.parse(args.value);
                    }
                    catch (error) {
                        throw new Error(`set_config value must be valid JSON: ${error instanceof Error ? error.message : String(error)}`);
                    }
                    const updated = await deps.configService.setField(args.field, parsed, args.revision);
                    return JSON.stringify(updated);
                }
                case 'reset_config': {
                    if (!args.field)
                        throw new Error('reset_config requires `field`.');
                    if (!args.revision)
                        throw new Error('reset_config requires `revision`.');
                    const updated = await deps.configService.resetField(args.field, args.revision);
                    return JSON.stringify(updated);
                }
                case 'append_skills': {
                    if (!caller || !callerCtx) {
                        throw new Error('append_skills requires a live Wopal agent.');
                    }
                    if (!args.target)
                        throw new Error('append_skills requires `target`.');
                    const requestedSkills = validateExactSkillList(args.skills, 'skills');
                    const childId = await resolveVerifiedChildId(callerCtx, caller, args.target, exec.signal);
                    const grant = deps.grants.get(childId);
                    if (!grant || grant.state !== 'active') {
                        throw new Error(`Target "${args.target}" (${childId}) does not have an active Fae/Rook grant record.`);
                    }
                    const callerRoot = callerCtx.get('subagents').rootOf(caller);
                    if (grant.rootId !== callerRoot.id) {
                        throw new Error(`Target "${childId}" belongs to another subagent tree.`);
                    }
                    // Reject cross-space appends.
                    const callerCwd = caller.session.header.cwd;
                    if (grant.spaceRoot && callerCwd && !isPathInside(grant.spaceRoot, callerCwd)) {
                        throw new Error(`Cannot append skills across spaces: caller cwd "${callerCwd}" is outside "${grant.spaceRoot}".`);
                    }
                    // Classify requested names against actually discovered space and official role skills.
                    const spaceNames = grant.spaceRoot
                        ? scanSpaceSkills(grant.spaceRoot).map(s => s.name)
                        : [];
                    const officialLookupCwd = grant.spaceRoot !== null
                        ? (callerCwd && isPathInside(grant.spaceRoot, callerCwd) ? callerCwd : grant.spaceRoot)
                        : (callerCwd && findSpaceRoot(callerCwd) === null ? callerCwd : undefined);
                    const officialNames = await listOfficialSkillNamesForRole(grant.role, {
                        cwd: officialLookupCwd,
                        signal: exec.signal,
                    });
                    const availableSet = new Set([...spaceNames, ...officialNames]);
                    const eligible = [];
                    const unavailable = [];
                    for (const skill of requestedSkills) {
                        if (availableSet.has(skill)) {
                            eligible.push(skill);
                        }
                        else {
                            unavailable.push(skill);
                        }
                    }
                    if (eligible.length === 0) {
                        const result = {
                            childId,
                            added: [],
                            alreadyPresent: [],
                            unavailable,
                        };
                        return JSON.stringify(result);
                    }
                    // Persist FIRST; publish in-memory binding + invalidate cache ONLY after durable success.
                    const outcome = await deps.grants.appendSkills(childId, eligible);
                    if (outcome.added.length > 0) {
                        const allAllowed = [
                            ...outcome.record.baseSkills,
                            ...outcome.record.initialSkills,
                            ...outcome.record.additionalSkills,
                        ];
                        updateSkillGrantBinding(childId, allAllowed);
                        invalidateRoleSkillProviders(outcome.record.role);
                    }
                    const result = {
                        childId,
                        added: outcome.added,
                        alreadyPresent: outcome.alreadyPresent,
                        unavailable,
                    };
                    return JSON.stringify(result);
                }
                default:
                    throw new Error(`Unknown wopal_agents action: "${String(args.action)}"`);
            }
        },
    });
}
