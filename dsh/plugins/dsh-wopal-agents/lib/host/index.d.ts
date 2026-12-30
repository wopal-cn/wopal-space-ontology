import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { type PluginRole } from '../shared/contract.js';
import { WopalAgentsConfigService, type PresetRuntimeStatus } from './config-service.js';
import { WopalAgentGrantsStore } from './grants-store.js';
export declare const name = "wopal-agents";
export declare const inject: string[];
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    faeTools: z<NoInfer<string[]>, NoInfer<string[]>, "volatile">;
    rookTools: z<NoInfer<string[]>, NoInfer<string[]>, "volatile">;
    faeSkills: z<NoInfer<string[]>, NoInfer<string[]>, "volatile">;
    rookSkills: z<NoInfer<string[]>, NoInfer<string[]>, "volatile">;
    wopalModel: z<NoInfer<({
        provider?: string | null | undefined;
        model?: string | null | undefined;
        reasoningEffort?: string | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict) | null>, NoInfer<Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "defined">;
        model: z<string, string, "defined">;
        reasoningEffort: z<string, string, "plain">;
    }>> | null>, "volatile">;
    faeModel: z<NoInfer<({
        provider?: string | null | undefined;
        model?: string | null | undefined;
        reasoningEffort?: string | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict) | null>, NoInfer<Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "defined">;
        model: z<string, string, "defined">;
        reasoningEffort: z<string, string, "plain">;
    }>> | null>, "volatile">;
    rookModel: z<NoInfer<({
        provider?: string | null | undefined;
        model?: string | null | undefined;
        reasoningEffort?: string | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict) | null>, NoInfer<Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "defined">;
        model: z<string, string, "defined">;
        reasoningEffort: z<string, string, "plain">;
    }>> | null>, "volatile">;
    compactionModel: z<NoInfer<({
        provider?: string | null | undefined;
        model?: string | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict) | null>, NoInfer<Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "defined">;
        model: z<string, string, "defined">;
    }>> | null>, "volatile">;
    ralphEnabled: z<boolean, boolean, "volatile-defined">;
    workflowEnabled: z<boolean, boolean, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    faeTools: z<NoInfer<string[]>, NoInfer<string[]>, "volatile">;
    rookTools: z<NoInfer<string[]>, NoInfer<string[]>, "volatile">;
    faeSkills: z<NoInfer<string[]>, NoInfer<string[]>, "volatile">;
    rookSkills: z<NoInfer<string[]>, NoInfer<string[]>, "volatile">;
    wopalModel: z<NoInfer<({
        provider?: string | null | undefined;
        model?: string | null | undefined;
        reasoningEffort?: string | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict) | null>, NoInfer<Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "defined">;
        model: z<string, string, "defined">;
        reasoningEffort: z<string, string, "plain">;
    }>> | null>, "volatile">;
    faeModel: z<NoInfer<({
        provider?: string | null | undefined;
        model?: string | null | undefined;
        reasoningEffort?: string | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict) | null>, NoInfer<Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "defined">;
        model: z<string, string, "defined">;
        reasoningEffort: z<string, string, "plain">;
    }>> | null>, "volatile">;
    rookModel: z<NoInfer<({
        provider?: string | null | undefined;
        model?: string | null | undefined;
        reasoningEffort?: string | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict) | null>, NoInfer<Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "defined">;
        model: z<string, string, "defined">;
        reasoningEffort: z<string, string, "plain">;
    }>> | null>, "volatile">;
    compactionModel: z<NoInfer<({
        provider?: string | null | undefined;
        model?: string | null | undefined;
    } & import("@deepseek-ai/cosmokit").Dict) | null>, NoInfer<Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "defined">;
        model: z<string, string, "defined">;
    }>> | null>, "volatile">;
    ralphEnabled: z<boolean, boolean, "volatile-defined">;
    workflowEnabled: z<boolean, boolean, "volatile-defined">;
}>>, "plain">;
interface VolatileBox<T> {
    get(): T;
}
export interface WopalAgentsHostConfig {
    faeTools: VolatileBox<string[] | undefined>;
    rookTools: VolatileBox<string[] | undefined>;
    faeSkills: VolatileBox<string[] | undefined>;
    rookSkills: VolatileBox<string[] | undefined>;
    wopalModel: VolatileBox<{
        provider: string;
        model: string;
        reasoningEffort?: string;
    } | null | undefined>;
    faeModel: VolatileBox<{
        provider: string;
        model: string;
        reasoningEffort?: string;
    } | null | undefined>;
    rookModel: VolatileBox<{
        provider: string;
        model: string;
        reasoningEffort?: string;
    } | null | undefined>;
    compactionModel: VolatileBox<{
        provider: string;
        model: string;
    } | null | undefined>;
    ralphEnabled: VolatileBox<boolean | undefined>;
    workflowEnabled: VolatileBox<boolean | undefined>;
}
export interface WopalAgentsRuntimeHandle {
    readonly configService: WopalAgentsConfigService;
    readonly grants: WopalAgentGrantsStore;
    recomposeWopalPreset(): Promise<void>;
    getPresetStatus(): Readonly<Record<PluginRole, PresetRuntimeStatus>>;
}
export declare function getActiveWopalAgentsRuntime(): WopalAgentsRuntimeHandle | undefined;
export declare function apply(ctx: Context, rawConfig: WopalAgentsHostConfig): Promise<void>;
export {};
