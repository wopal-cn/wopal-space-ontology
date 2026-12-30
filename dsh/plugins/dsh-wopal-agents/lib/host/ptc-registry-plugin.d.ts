/**
 * Subpath plugin entrypoint (`@wopal/dsh-wopal-agents/ptc-registry`).
 *
 * Thin wrapper around the official `@deepseek-ai/dsh-tool-registry-ptc`
 * `PtcToolRegistry` that mounts the exact same `run_code` root while exposing
 * the official public `.bindings(scope)` method to `list_capabilities('wopal')`
 * (since `ctx.tools.getAll(wopalScope)` only returns `[run_code]` under PTC).
 */
import type { Context } from '@deepseek-ai/cordis';
import { type ScopeKey } from '@deepseek-ai/dsh-scope';
import { Config as PtcConfig } from '@deepseek-ai/dsh-tool-registry-ptc';
import { type ToolDefinition } from '@deepseek-ai/dsh-tools';
/**
 * Read live PTC program bindings for the nearest owning `wopal` preset scope
 * in `scope`'s ancestry chain. Returns `undefined` when no wrapper is active.
 */
export declare function readWopalPtcBindings(scope?: ScopeKey): readonly ToolDefinition[] | undefined;
export declare const name = "wopal-ptc-tool-registry";
export declare const inject: string[];
export declare const Config: import("@deepseek-ai/schemastery").default<Partial<PtcConfig>, PtcConfig>;
export declare function apply(ctx: Context, config: Partial<PtcConfig>): void;
