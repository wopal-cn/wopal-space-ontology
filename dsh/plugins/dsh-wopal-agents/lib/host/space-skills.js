/**
 * Space `.wopal/skills` discovery and per-agent skill grant enforcement.
 *
 * - Discovers skills directly from `<spaceRoot>/.wopal/skills/` resolved from the
 *   session cwd (no `.dsh/skills` symlink dependency, no machine-specific paths).
 * - Uses rank 50 (< official project-dsh rank 100) so space skills win over
 *   other general sources of the same name while keeping plugin-private sources
 *   separate.
 * - For restricted roles (`fae` / `rook`), tracks each live registration's
 *   `SkillProviderControl.invalidate` callback so skill appends invalidate the
 *   owning SkillRegistry cache without calling stale callbacks or mutating
 *   sibling agents' grants.
 */
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
export const WOPAL_SPACE_SKILL_PROVIDER = 'wopal-space';
export const WOPAL_SPACE_SKILL_SOURCE = 'project-wopal';
export const WOPAL_SPACE_SKILL_RANK = 50;
const agentBindings = new Map();
const liveInvalidators = new Set();
const liveOfficialProviders = new Set();
/** Bind or refresh the effective skill grant for a live restricted child agent. */
export function setSkillGrantBinding(agentId, binding) {
    agentBindings.set(agentId, binding);
}
/** Update allowed skills for an already bound child agent and return whether it changed. */
export function updateSkillGrantBinding(agentId, allowedSkills) {
    const existing = agentBindings.get(agentId);
    if (!existing)
        return false;
    existing.allowedSkills = new Set(allowedSkills);
    return true;
}
/** Read current skill grant binding for an agent id. */
export function getSkillGrantBinding(agentId) {
    return agentBindings.get(agentId);
}
/** Remove an agent's in-memory binding on disposal (does NOT touch durable grant storage). */
export function removeSkillGrantBinding(agentId) {
    agentBindings.delete(agentId);
}
/** Clear all in-memory bindings, invalidators, and official providers (for test teardown). */
export function resetSkillGrantBridge() {
    agentBindings.clear();
    liveInvalidators.clear();
    liveOfficialProviders.clear();
}
/** Track one live official SkillProvider for a restricted role so management checks use the same roots. */
export function trackOfficialSkillProvider(role, provider, control) {
    let disposed = false;
    const entry = {
        role,
        provider,
        active: () => !disposed && !control.signal.aborted,
    };
    liveOfficialProviders.add(entry);
    const cleanup = () => {
        disposed = true;
        liveOfficialProviders.delete(entry);
    };
    control.signal.addEventListener('abort', cleanup, { once: true });
    return cleanup;
}
/**
 * List verified official filesystem skill summaries currently discoverable for a restricted role.
 * Queries the role's live registered official provider(s) directly so management queries and
 * `append_skills` validate against the exact same roots that the role can actually load.
 */
export async function listOfficialSkillSummariesForRole(role, options) {
    const byName = new Map();
    for (const entry of [...liveOfficialProviders]) {
        if (!entry.active()) {
            liveOfficialProviders.delete(entry);
            continue;
        }
        if (entry.role !== role)
            continue;
        options.signal?.throwIfAborted();
        const raw = await entry.provider.list(options);
        const candidates = Array.isArray(raw) ? raw : raw.candidates;
        for (const candidate of candidates) {
            if (candidate.provider !== entry.provider.name)
                continue;
            if (candidate.source === WOPAL_SPACE_SKILL_SOURCE)
                continue;
            const existing = byName.get(candidate.name);
            if (!existing || candidate.rank < existing.rank) {
                byName.set(candidate.name, {
                    rank: candidate.rank,
                    summary: {
                        name: candidate.name,
                        source: candidate.source,
                        provider: candidate.provider,
                        ...(candidate.path ? { path: candidate.path } : {}),
                    },
                });
            }
        }
    }
    return [...byName.values()]
        .map(item => item.summary)
        .sort((a, b) => a.name.localeCompare(b.name));
}
/**
 * List verified official filesystem skill names currently discoverable for a restricted role.
 */
export async function listOfficialSkillNamesForRole(role, options) {
    const summaries = await listOfficialSkillSummariesForRole(role, options);
    return summaries.map(item => item.name);
}
/** Register one live SkillProviderControl.invalidate callback and return its disposer. */
export function trackSkillProviderControl(role, control) {
    let disposed = false;
    const entry = {
        role,
        invalidate: () => {
            if (disposed || control.signal.aborted)
                return;
            control.invalidate();
        },
        active: () => !disposed && !control.signal.aborted,
    };
    liveInvalidators.add(entry);
    const cleanup = () => {
        disposed = true;
        liveInvalidators.delete(entry);
    };
    control.signal.addEventListener('abort', cleanup, { once: true });
    return cleanup;
}
/** Trigger cache invalidation on all active provider registrations for a given role. */
export function invalidateRoleSkillProviders(role) {
    let called = 0;
    for (const entry of [...liveInvalidators]) {
        if (!entry.active()) {
            liveInvalidators.delete(entry);
            continue;
        }
        if (entry.role === role) {
            entry.invalidate();
            called += 1;
        }
    }
    return called;
}
/** Check whether `target` is equal to or nested inside `root`. */
export function isPathInside(root, target) {
    const normRoot = safeRealpath(root);
    const normTarget = safeRealpath(target);
    const rel = relative(normRoot, normTarget);
    return rel === '' || (!rel.startsWith('..') && !rel.startsWith('/'));
}
function safeRealpath(pathValue) {
    try {
        return realpathSync(pathValue);
    }
    catch {
        return resolve(pathValue);
    }
}
/**
 * Walk upward from `cwd` to locate the nearest directory containing `.wopal/skills/`.
 * Returns null when `cwd` is empty or outside any WopalSpace.
 */
export function findSpaceRoot(cwd) {
    if (!cwd)
        return null;
    let dir = resolve(cwd);
    while (true) {
        const candidate = join(dir, '.wopal', 'skills');
        if (existsSync(candidate)) {
            try {
                if (statSync(candidate).isDirectory())
                    return safeRealpath(dir);
            }
            catch {
                // Ignore unreadable candidates and keep walking.
            }
        }
        const parent = dirname(dir);
        if (parent === dir)
            return null;
        dir = parent;
    }
}
function parseSkillMarkdown(raw, fallbackName) {
    const normalized = raw.replace(/\r\n/g, '\n');
    if (!normalized.startsWith('---\n')) {
        return undefined;
    }
    const endIdx = normalized.indexOf('\n---', 4);
    if (endIdx === -1)
        return undefined;
    const frontmatterRaw = normalized.slice(4, endIdx);
    const bodyStart = normalized.indexOf('\n', endIdx + 4);
    const body = bodyStart === -1 ? '' : normalized.slice(bodyStart + 1).trimStart();
    let parsed;
    try {
        parsed = parseYaml(frontmatterRaw);
    }
    catch {
        return undefined;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
        return undefined;
    const fm = parsed;
    const name = typeof fm.name === 'string' && fm.name.trim() ? fm.name.trim() : fallbackName;
    const description = typeof fm.description === 'string' ? fm.description.trim() : '';
    const metadata = fm.metadata && typeof fm.metadata === 'object' && !Array.isArray(fm.metadata)
        ? fm.metadata
        : undefined;
    return {
        name,
        description,
        body,
        ...(metadata ? { metadata } : {}),
    };
}
/** Discover all valid SKILL.md entries inside `<spaceRoot>/.wopal/skills/`. */
export function scanSpaceSkills(spaceRoot) {
    const skillsDir = join(spaceRoot, '.wopal', 'skills');
    if (!existsSync(skillsDir))
        return [];
    let entries;
    try {
        entries = readdirSync(skillsDir);
    }
    catch {
        return [];
    }
    const results = [];
    for (const entry of entries.sort()) {
        if (entry.startsWith('.'))
            continue;
        const skillDir = join(skillsDir, entry);
        const skillFile = join(skillDir, 'SKILL.md');
        try {
            if (!statSync(skillDir).isDirectory() || !existsSync(skillFile))
                continue;
            const parsed = parseSkillMarkdown(readFileSync(skillFile, 'utf8'), entry);
            if (!parsed)
                continue;
            results.push({
                name: parsed.name,
                description: parsed.description,
                skillDir: safeRealpath(skillDir),
                skillFile: safeRealpath(skillFile),
                ...(parsed.metadata ? { metadata: parsed.metadata } : {}),
            });
        }
        catch {
            // Skip unreadable entries without blocking skill discovery.
        }
    }
    return results;
}
function scopeAgentId(options) {
    const scope = options.scope;
    if (!scope)
        return undefined;
    if (typeof scope.id === 'string' && scope.id.length > 0)
        return scope.id;
    if (typeof scope.session?.id === 'string' && scope.session.id.length > 0)
        return scope.session.id;
    return undefined;
}
/** Resolve the permitted space root for a lookup, respecting restricted role space pinning. */
function resolveAuthorizedSpaceRoot(role, options) {
    const currentSpace = findSpaceRoot(options.cwd);
    if (role === 'wopal') {
        return { spaceRoot: currentSpace, allowedSkills: null };
    }
    const agentId = scopeAgentId(options);
    if (!agentId) {
        // Fail closed when lookup lacks a verifiable restricted agent identity.
        return { spaceRoot: null, allowedSkills: new Set() };
    }
    const binding = agentBindings.get(agentId);
    if (!binding || binding.role !== role) {
        return { spaceRoot: null, allowedSkills: new Set() };
    }
    // If child cwd leaves its verified space root, do NOT carry old space skills across spaces.
    if (!binding.spaceRoot) {
        return { spaceRoot: null, allowedSkills: binding.allowedSkills };
    }
    if (options.cwd && !isPathInside(binding.spaceRoot, options.cwd)) {
        return { spaceRoot: null, allowedSkills: binding.allowedSkills };
    }
    return { spaceRoot: binding.spaceRoot, allowedSkills: binding.allowedSkills };
}
/**
 * Create a SkillProvider that serves `<spaceRoot>/.wopal/skills/` directly
 * and enforces exact per-agent allowlists for restricted roles.
 */
export function createSpaceSkillProvider(role) {
    return {
        name: WOPAL_SPACE_SKILL_PROVIDER,
        async list(options) {
            const { spaceRoot, allowedSkills } = resolveAuthorizedSpaceRoot(role, options);
            if (!spaceRoot)
                return [];
            const discovered = scanSpaceSkills(spaceRoot);
            const candidates = [];
            for (const item of discovered) {
                if (allowedSkills !== null && !allowedSkills.has(item.name))
                    continue;
                candidates.push({
                    name: item.name,
                    description: item.description,
                    path: item.skillFile,
                    invocation: { modelInvocable: true, userInvocable: true },
                    provider: WOPAL_SPACE_SKILL_PROVIDER,
                    source: WOPAL_SPACE_SKILL_SOURCE,
                    resourceBase: { kind: 'directory', path: item.skillDir },
                    rank: WOPAL_SPACE_SKILL_RANK,
                    locator: { spaceRoot, skillDir: item.skillDir, skillFile: item.skillFile },
                    ...(item.metadata ? { metadata: item.metadata } : {}),
                });
            }
            return candidates;
        },
        async get(candidate, options) {
            const { spaceRoot, allowedSkills } = resolveAuthorizedSpaceRoot(role, options);
            if (!spaceRoot)
                return undefined;
            if (allowedSkills !== null && !allowedSkills.has(candidate.name))
                return undefined;
            if (candidate.provider !== WOPAL_SPACE_SKILL_PROVIDER)
                return undefined;
            const loc = candidate.locator;
            if (!loc?.skillFile || !loc.spaceRoot || !loc.skillDir)
                return undefined;
            if (safeRealpath(loc.spaceRoot) !== safeRealpath(spaceRoot))
                return undefined;
            if (!isPathInside(join(spaceRoot, '.wopal', 'skills'), loc.skillFile))
                return undefined;
            try {
                const parsed = parseSkillMarkdown(readFileSync(loc.skillFile, 'utf8'), candidate.name);
                if (!parsed)
                    return undefined;
                return {
                    name: parsed.name,
                    description: parsed.description,
                    path: loc.skillFile,
                    invocation: { modelInvocable: true, userInvocable: true },
                    provider: WOPAL_SPACE_SKILL_PROVIDER,
                    source: WOPAL_SPACE_SKILL_SOURCE,
                    resourceBase: { kind: 'directory', path: loc.skillDir },
                    content: parsed.body,
                    ...(parsed.metadata ? { metadata: parsed.metadata } : {}),
                };
            }
            catch {
                return undefined;
            }
        },
    };
}
/**
 * Resolve the authorized binding and safe official-provider lookup options for a
 * restricted role. Fails closed when caller identity is missing or mismatched.
 * Strips `cwd` whenever a lookup crosses out of the pinned space root or enters
 * a WopalSpace from an out-of-space child, preventing cross-space project leaks.
 */
function resolveRestrictedOfficialLookup(role, options) {
    const agentId = scopeAgentId(options);
    if (!agentId)
        return undefined;
    const binding = agentBindings.get(agentId);
    if (!binding || binding.role !== role)
        return undefined;
    let stripCwd = false;
    if (options.cwd) {
        if (binding.spaceRoot !== null) {
            stripCwd = !isPathInside(binding.spaceRoot, options.cwd);
        }
        else {
            stripCwd = findSpaceRoot(options.cwd) !== null;
        }
    }
    const lookupOptions = stripCwd
        ? { ...options, cwd: undefined }
        : options;
    return { binding, lookupOptions };
}
/**
 * Wrap an official SkillProvider (e.g. `FileSystemSkillProvider`) so restricted
 * roles retain official discovery (including outside any space) while enforcing
 * exact per-agent allowlists, space pinning, and provenance checks.
 */
export function createAuthorizedOfficialSkillProvider(role, inner) {
    const isAllowedCandidate = (binding, candidate) => candidate.provider === inner.name
        && candidate.source !== WOPAL_SPACE_SKILL_SOURCE
        && binding.allowedSkills.has(candidate.name);
    return {
        name: inner.name,
        async list(options) {
            const resolved = resolveRestrictedOfficialLookup(role, options);
            if (!resolved)
                return [];
            const raw = await inner.list(resolved.lookupOptions);
            if (Array.isArray(raw)) {
                return raw.filter(candidate => isAllowedCandidate(resolved.binding, candidate));
            }
            const observation = raw;
            return {
                candidates: observation.candidates.filter(candidate => isAllowedCandidate(resolved.binding, candidate)),
                complete: observation.complete,
            };
        },
        async get(candidate, options) {
            const resolved = resolveRestrictedOfficialLookup(role, options);
            if (!resolved)
                return undefined;
            if (!isAllowedCandidate(resolved.binding, candidate))
                return undefined;
            const definition = await inner.get(candidate, resolved.lookupOptions);
            if (!definition)
                return undefined;
            if (!isAllowedCandidate(resolved.binding, definition))
                return undefined;
            return definition;
        },
    };
}
/** Utility: filter a skill list by a restricted agent's grant for non-space providers too. */
export function isSkillAllowedForScope(role, options, skillName) {
    if (role === 'wopal')
        return true;
    const agentId = scopeAgentId(options);
    if (!agentId)
        return false;
    const binding = agentBindings.get(agentId);
    if (!binding || binding.role !== role)
        return false;
    return binding.allowedSkills.has(skillName);
}
