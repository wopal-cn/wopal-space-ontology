import { type ProfileContext } from '@deepseek-ai/dsh-app-boot';
import type { Entry } from '@deepseek-ai/cordis-plugin-loader';
import type { ConfigEditor } from '@deepseek-ai/dsh-config-editor';
import { type ConfigDiagnostic, type ConfigSnapshot, type PluginRole, type ResolvedWopalAgentsConfig } from '../shared/contract.js';
export declare class ConfigOperationError extends Error {
    readonly code: 'CONFIG_REVISION_CONFLICT' | 'CONFIG_INVALID_FIELD' | 'CONFIG_HOME_OVERRIDDEN' | 'CONFIG_OVERLAY_OVERRIDDEN' | 'CONFIG_HOME_AND_OVERLAY_OVERRIDDEN' | 'CONFIG_UNAVAILABLE' | 'CONFIG_EDIT_REJECTED';
    readonly diagnostic?: ConfigDiagnostic | undefined;
    constructor(code: 'CONFIG_REVISION_CONFLICT' | 'CONFIG_INVALID_FIELD' | 'CONFIG_HOME_OVERRIDDEN' | 'CONFIG_OVERLAY_OVERRIDDEN' | 'CONFIG_HOME_AND_OVERLAY_OVERRIDDEN' | 'CONFIG_UNAVAILABLE' | 'CONFIG_EDIT_REJECTED', message: string, diagnostic?: ConfigDiagnostic | undefined, options?: {
        cause?: unknown;
    });
}
export interface PresetRuntimeStatus {
    readonly registered: boolean;
    readonly broken?: string;
    readonly experimental?: {
        readonly ralphActive: boolean;
        readonly workflowActive: boolean;
    };
}
export interface ConfigServiceDeps {
    readonly configEditor?: ConfigEditor;
    readonly profileContext?: ProfileContext;
    readonly getConfigEditor?: () => ConfigEditor | undefined;
    readonly getProfileContext?: () => ProfileContext | undefined;
    readonly binName?: string;
    readonly platform?: NodeJS.Platform;
    readonly entryId?: string;
    readonly packageName?: string;
    /** Optional hook to read current effective config when ConfigEditor is absent. */
    readonly getLiveConfig?: () => Record<string, unknown>;
    /** Optional hook to report per-role preset registration status. */
    readonly getPresetStatus?: () => Readonly<Record<PluginRole, PresetRuntimeStatus>>;
}
/** Compare patch index ownership for an entry id without mutating input lists. */
export interface LayerInspectionResult {
    readonly diagnostic: ConfigDiagnostic;
    readonly matchedEntry?: Entry;
}
export declare function inspectLayerOwnership(params: {
    readonly binName: string;
    readonly profileContext: ProfileContext;
    readonly configEditor: ConfigEditor;
    readonly entryId: string;
    readonly packageName: string;
}): LayerInspectionResult;
export declare class WopalAgentsConfigService {
    private readonly deps;
    private readonly binName;
    private readonly platform;
    private readonly entryId;
    private readonly packageName;
    constructor(deps: ConfigServiceDeps);
    private getConfigEditor;
    private getProfileContext;
    /** Return platform-specific default configuration. */
    getDefaults(): ResolvedWopalAgentsConfig;
    /** Read the current effective snapshot, overrides, revision, and layer diagnostic. */
    getSnapshot(): ConfigSnapshot;
    /** Set a single user preference field sparsely in the Web Profile patch. */
    setField(field: string, value: unknown, expectedRevision: string): Promise<ConfigSnapshot>;
    /** Reset a single user preference field back to the plugin default. */
    resetField(field: string, expectedRevision: string): Promise<ConfigSnapshot>;
    private mutateWithProtection;
}
