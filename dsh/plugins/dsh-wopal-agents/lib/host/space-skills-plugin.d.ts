/**
 * Subpath plugin entrypoint (`@wopal/dsh-wopal-agents/space-skills`).
 * Mounted inside each role preset's isolated `skills` service group (`isolate: { skills: true }`).
 *
 * - For `wopal`, mounts the `.wopal/skills` provider alongside the preset's
 *   unfiltered official `@deepseek-ai/dsh-skill-filesystem` plugin.
 * - For restricted roles (`fae` / `rook`), mounts both `.wopal/skills` and a
 *   grant-filtered official `FileSystemSkillProvider` inside the isolated
 *   registry so official skills remain discoverable (including outside any
 *   WopalSpace) while enforcing exact per-agent allowlists and space pinning.
 */
import type { Context } from '@deepseek-ai/cordis';
import { type Config as OfficialFsConfig } from '@deepseek-ai/dsh-skill-filesystem';
import z from '@deepseek-ai/schemastery';
import type { PluginRole } from '../shared/contract.js';
export declare const name = "wopal-space-skills";
export declare const inject: string[];
export interface SpaceSkillsPluginConfig extends Pick<OfficialFsConfig, 'providerName' | 'includeDefaultRoots' | 'dshHome' | 'agentsHome' | 'customSkillDirs' | 'bundledSkillDir' | 'watch'> {
    role: PluginRole;
}
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    role: z<"wopal" | "fae" | "rook", "wopal" | "fae" | "rook", "defined">;
    providerName: z<string, string, "plain">;
    includeDefaultRoots: z<boolean, boolean, "plain">;
    dshHome: z<string, string, "plain">;
    agentsHome: z<string, string, "plain">;
    customSkillDirs: z<string[], string[], "plain">;
    bundledSkillDir: z<string, string, "plain">;
    watch: z<boolean, boolean, "plain">;
}>>, Schemastery.ObjectT<NoInfer<{
    role: z<"wopal" | "fae" | "rook", "wopal" | "fae" | "rook", "defined">;
    providerName: z<string, string, "plain">;
    includeDefaultRoots: z<boolean, boolean, "plain">;
    dshHome: z<string, string, "plain">;
    agentsHome: z<string, string, "plain">;
    customSkillDirs: z<string[], string[], "plain">;
    bundledSkillDir: z<string, string, "plain">;
    watch: z<boolean, boolean, "plain">;
}>>, "plain">;
export declare function apply(ctx: Context, config: SpaceSkillsPluginConfig): void;
