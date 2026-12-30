/**
 * Agent-scoped tool isolation for restricted roles (`fae` / `rook`).
 *
 * Combines three layers driven by ONE exact allowlist frozen at child creation:
 * 1) `FilteredToolRegistry` attached via `agent.ctx.tools.setRoot(...)`:
 *    filters `get()` and `getAll()` across inherited, same-scope, late-registered,
 *    and on-demand MCP tools registered into the agent scope.
 * 2) `agent.ctx.tools.guard(...)`:
 *    monotonic runtime denial on execute() for any unauthorized or forbidden tool.
 * 3) `system-prompt/assemble` waterfall listener:
 *    removes/blanks direct `ctx.systemPrompt.section()` tool guidance entries
 *    whose underlying tool is not authorized, and trims unauthorized tool lines
 *    from shared context entries.
 *
 * Allows legitimate user-installed plugins to override built-in tools by exact
 * name and allows any non-forbidden third-party/MCP tool registered in the
 * target scope to be granted explicitly.
 */
import type { Context } from '@deepseek-ai/cordis';
import { type ScopeKey } from '@deepseek-ai/dsh-scope';
import type { ToolDefinition, ToolRegistry } from '@deepseek-ai/dsh-tools';
import type { FrozenToolGrant } from './grants-store.js';
/**
 * ToolRegistry root wrapper that enforces an exact tool-name allowlist
 * across inherited, same-scope, late-registered, and on-demand MCP registrations.
 */
export declare class FilteredToolRegistry implements ToolRegistry {
    private readonly included;
    private readonly allowedNames;
    constructor(grants: readonly FrozenToolGrant[]);
    /** Direct root registrations are intentionally rejected so all tools pass through ctx.tools. */
    register(tool: ToolDefinition): () => void;
    include(registry: Pick<ToolRegistry, 'get' | 'getAll'>): () => void;
    private isAllowed;
    get(name: string, scope?: ScopeKey): ToolDefinition | undefined;
    getAll(scope?: ScopeKey): readonly ToolDefinition[];
}
/**
 * Install unified tool & prompt isolation onto a restricted Agent's scoped context.
 * Returns a disposer that tears down all three guards cleanly.
 */
export declare function installRestrictedAgentIsolation(agentCtx: Context, grants: readonly FrozenToolGrant[]): () => void;
