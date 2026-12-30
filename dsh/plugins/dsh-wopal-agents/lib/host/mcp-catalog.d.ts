import type { Context } from '@deepseek-ai/cordis';
import type { ScopeKey } from '@deepseek-ai/dsh-scope';
export type PublicToolNameFn = (serverName: string, rawName: string) => string;
/**
 * Forward compute public name; when official helper is unavailable, only
 * lossless (non-truncating, already-normalized) names are resolvable.
 */
export declare function computeMcpPublicName(serverName: string, rawName: string): string | undefined;
export interface OnDemandServerCatalog {
    readonly serverName: string;
    readonly loaderName: string;
    /** Public tool name → exact server raw tool name (forward-verified). */
    readonly rawByPublicName: Map<string, string>;
}
/**
 * Build exact `publicName -> rawToolName` mappings for every on-demand MCP
 * server whose loader is visible in `scope`. Only forward-verified mappings
 * are admitted, so a lossy public name is never mistaken for a raw name.
 */
export declare function buildOnDemandMcpCatalog(ctx: Context, scope?: ScopeKey, extraRawNames?: ReadonlyMap<string, readonly string[]>): Map<string, OnDemandServerCatalog>;
/**
 * Best-effort live probe of on-demand servers via `ctx.mcpManager.probeFromClient`
 * (bounded by a short timeout per server; failures return no extra names).
 * Used only when an active loader's own catalog yielded no raw names.
 */
export declare function probeOnDemandMcpRawNames(ctx: Context, scope?: ScopeKey, catalog?: Map<string, OnDemandServerCatalog>): Promise<Map<string, readonly string[]>>;
