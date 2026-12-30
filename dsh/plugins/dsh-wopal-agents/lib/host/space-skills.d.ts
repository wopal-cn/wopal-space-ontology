import type { SkillLookupOptions, SkillProvider, SkillProviderControl } from '@deepseek-ai/dsh-skill';
import type { PluginRole, RestrictedRole } from '../shared/contract.js';
export declare const WOPAL_SPACE_SKILL_PROVIDER = "wopal-space";
export declare const WOPAL_SPACE_SKILL_SOURCE = "project-wopal";
export declare const WOPAL_SPACE_SKILL_RANK = 50;
export interface SkillGrantBinding {
    readonly role: RestrictedRole;
    /** Space root verified at child creation time; null when started outside any space. */
    readonly spaceRoot: string | null;
    /** Mutable set updated ONLY after durable grant persistence succeeds. */
    allowedSkills: ReadonlySet<string>;
}
/** Bind or refresh the effective skill grant for a live restricted child agent. */
export declare function setSkillGrantBinding(agentId: string, binding: SkillGrantBinding): void;
/** Update allowed skills for an already bound child agent and return whether it changed. */
export declare function updateSkillGrantBinding(agentId: string, allowedSkills: readonly string[]): boolean;
/** Read current skill grant binding for an agent id. */
export declare function getSkillGrantBinding(agentId: string): SkillGrantBinding | undefined;
/** Remove an agent's in-memory binding on disposal (does NOT touch durable grant storage). */
export declare function removeSkillGrantBinding(agentId: string): void;
/** Clear all in-memory bindings, invalidators, and official providers (for test teardown). */
export declare function resetSkillGrantBridge(): void;
/** Track one live official SkillProvider for a restricted role so management checks use the same roots. */
export declare function trackOfficialSkillProvider(role: RestrictedRole, provider: SkillProvider, control: SkillProviderControl): () => void;
export interface OfficialSkillSummary {
    readonly name: string;
    readonly source: string;
    readonly provider: string;
    readonly path?: string;
}
/**
 * List verified official filesystem skill summaries currently discoverable for a restricted role.
 * Queries the role's live registered official provider(s) directly so management queries and
 * `append_skills` validate against the exact same roots that the role can actually load.
 */
export declare function listOfficialSkillSummariesForRole(role: RestrictedRole, options: SkillLookupOptions): Promise<OfficialSkillSummary[]>;
/**
 * List verified official filesystem skill names currently discoverable for a restricted role.
 */
export declare function listOfficialSkillNamesForRole(role: RestrictedRole, options: SkillLookupOptions): Promise<string[]>;
/** Register one live SkillProviderControl.invalidate callback and return its disposer. */
export declare function trackSkillProviderControl(role: PluginRole, control: SkillProviderControl): () => void;
/** Trigger cache invalidation on all active provider registrations for a given role. */
export declare function invalidateRoleSkillProviders(role: PluginRole): number;
/** Check whether `target` is equal to or nested inside `root`. */
export declare function isPathInside(root: string, target: string): boolean;
/**
 * Walk upward from `cwd` to locate the nearest directory containing `.wopal/skills/`.
 * Returns null when `cwd` is empty or outside any WopalSpace.
 */
export declare function findSpaceRoot(cwd: string | undefined): string | null;
/** Discover all valid SKILL.md entries inside `<spaceRoot>/.wopal/skills/`. */
export declare function scanSpaceSkills(spaceRoot: string): Array<{
    readonly name: string;
    readonly description: string;
    readonly skillDir: string;
    readonly skillFile: string;
    readonly metadata?: Readonly<Record<string, unknown>>;
}>;
/**
 * Create a SkillProvider that serves `<spaceRoot>/.wopal/skills/` directly
 * and enforces exact per-agent allowlists for restricted roles.
 */
export declare function createSpaceSkillProvider(role: PluginRole): SkillProvider;
/**
 * Wrap an official SkillProvider (e.g. `FileSystemSkillProvider`) so restricted
 * roles retain official discovery (including outside any space) while enforcing
 * exact per-agent allowlists, space pinning, and provenance checks.
 */
export declare function createAuthorizedOfficialSkillProvider(role: RestrictedRole, inner: SkillProvider): SkillProvider;
/** Utility: filter a skill list by a restricted agent's grant for non-space providers too. */
export declare function isSkillAllowedForScope(role: PluginRole, options: SkillLookupOptions, skillName: string): boolean;
