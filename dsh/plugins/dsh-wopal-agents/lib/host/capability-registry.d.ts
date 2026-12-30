/**
 * Runtime capability discovery and exact-name tool grant resolution.
 *
 * Separates orchestrator-private tools from shared/grantable tools registered
 * in each role's live preset scope, enforces exact names and restricted-role
 * prohibitions, and fails closed on forbidden or unavailable tool requests.
 * Supports legitimate user-installed plugin overrides and third-party/MCP tools.
 */
import type { Context } from '@deepseek-ai/cordis';
import type { ScopeKey } from '@deepseek-ai/dsh-scope';
import type { ToolDefinition } from '@deepseek-ai/dsh-tools';
import { type CapabilitiesReport, type PluginRole, type RestrictedRole } from '../shared/contract.js';
import type { FrozenToolGrant, OnDemandMcpGrant } from './grants-store.js';
import { buildOnDemandMcpCatalog } from './mcp-catalog.js';
import { type OfficialSkillSummary } from './space-skills.js';
/**
 * Acquire a target preset's live scope when `agentPresets.acquireScope` is
 * available, ensuring disposal even when the callback throws. Falls back to
 * `fallbackScope` in minimal unit-test hosts without `agentPresets`.
 */
export declare function withRoleInspectionScope<T>(ctx: Context, role: PluginRole, fallbackScope: ScopeKey | undefined, fn: (scope: ScopeKey | undefined) => T | Promise<T>): Promise<T>;
export interface ResolvedToolPlan {
    readonly grants: FrozenToolGrant[];
    /** On-demand MCP tools that must be prepared via load_tools before first turn and on cold resume. */
    readonly onDemandMcp: OnDemandMcpGrant[];
}
export declare class CapabilityResolutionError extends Error {
    readonly code: 'TOOL_FORBIDDEN' | 'TOOL_UNAVAILABLE';
    constructor(code: 'TOOL_FORBIDDEN' | 'TOOL_UNAVAILABLE', message: string);
}
export type OnDemandMcpCandidate = OnDemandMcpGrant;
/**
 * Resolve effective frozen tool grants for a restricted child session.
 *
 * - Baseline optional tools are kept in the frozen allowlist by exact name
 *   (and reflected as unavailable in list_capabilities when currently absent).
 * - Explicit task-requested tools MUST be non-forbidden and either currently
 *   registered in the target role's scope (including user plugin overrides and
 *   third-party tools) or belong to an active on-demand MCP server; otherwise
 *   throw CapabilityResolutionError without creating the child session.
 */
type OnDemandCatalog = ReturnType<typeof buildOnDemandMcpCatalog>;
export declare function resolveChildToolPlan(params: {
    readonly ctx: Context;
    readonly role: RestrictedRole;
    readonly baselineTools: readonly string[];
    readonly requestedTools: readonly string[];
    readonly scope?: ScopeKey;
    readonly onDemandCatalog?: OnDemandCatalog;
}): ResolvedToolPlan;
/** Resolve a restricted child tool plan inside the target role's live preset scope. */
export declare function resolveChildToolPlanForRole(params: {
    readonly ctx: Context;
    readonly role: RestrictedRole;
    readonly baselineTools: readonly string[];
    readonly requestedTools: readonly string[];
}): Promise<ResolvedToolPlan>;
/** Build a live capability discovery report for a role (`wopal` / `fae` / `rook`). */
export declare function buildCapabilitiesReport(params: {
    readonly ctx: Context;
    readonly role: PluginRole;
    readonly cwd: string | undefined;
    readonly baselineTools: readonly string[];
    readonly scope?: ScopeKey;
    readonly toolsOverride?: readonly ToolDefinition[];
    readonly extraSkills?: readonly OfficialSkillSummary[];
}): CapabilitiesReport;
/** Build a capability report inside the target role's live preset scope (or caller scope for live Wopal). */
export declare function buildCapabilitiesReportForRole(params: {
    readonly ctx: Context;
    readonly role: PluginRole;
    readonly cwd: string | undefined;
    readonly baselineTools: readonly string[];
    readonly callerScope?: ScopeKey;
}): Promise<CapabilitiesReport>;
export {};
