/**
 * Shared contract for @wopal/dsh-wopal-agents (Host + Client).
 * Holds canonical role IDs, default tool/skill baselines, config field names,
 * diagnostic statuses, and validation helpers.
 */
export declare const PLUGIN_PACKAGE_NAME = "@wopal/dsh-wopal-agents";
export declare const PLUGIN_ENTRY_ID = "wopal-agents";
export declare const GRANTS_DOMAIN_NAME = "wopal_agent_grants";
export declare const GRANTS_SCHEMA_VERSION = 1;
export declare const EXPERIMENTAL_WARNING_ZH = "\u5B9E\u9A8C\u529F\u80FD\uFF1A\u53EF\u80FD\u521B\u5EFA Wopal \u5B50\u4F1A\u8BDD\uFF0C\u4E0D\u9075\u5FAA Fae/Rook \u89D2\u8272\u88C5\u914D\u53CA\u666E\u901A\u59D4\u6D3E\u6DF1\u5EA6\u9650\u5236";
export type PluginRole = 'wopal' | 'fae' | 'rook';
export type RestrictedRole = 'fae' | 'rook';
export declare const ALL_ROLES: readonly PluginRole[];
export declare const RESTRICTED_ROLES: readonly RestrictedRole[];
export declare const HIDDEN_MAIN_SESSION_PRESETS: ReadonlySet<string>;
export interface ModelRouteSelection {
    readonly provider: string;
    readonly model: string;
    readonly reasoningEffort?: string;
}
export interface CompactionModelSelection {
    readonly provider: string;
    readonly model: string;
}
export interface WopalAgentsConfig {
    faeTools?: string[];
    rookTools?: string[];
    faeSkills?: string[];
    rookSkills?: string[];
    wopalModel?: ModelRouteSelection | null;
    faeModel?: ModelRouteSelection | null;
    rookModel?: ModelRouteSelection | null;
    compactionModel?: CompactionModelSelection | null;
    ralphEnabled?: boolean;
    workflowEnabled?: boolean;
}
export interface ResolvedWopalAgentsConfig {
    readonly faeTools: readonly string[];
    readonly rookTools: readonly string[];
    readonly faeSkills: readonly string[];
    readonly rookSkills: readonly string[];
    readonly wopalModel: ModelRouteSelection | null;
    readonly faeModel: ModelRouteSelection | null;
    readonly rookModel: ModelRouteSelection | null;
    readonly compactionModel: CompactionModelSelection | null;
    readonly ralphEnabled: boolean;
    readonly workflowEnabled: boolean;
}
export declare const CONFIG_FIELDS: readonly ["faeTools", "rookTools", "faeSkills", "rookSkills", "wopalModel", "faeModel", "rookModel", "compactionModel", "ralphEnabled", "workflowEnabled"];
export type ConfigFieldName = (typeof CONFIG_FIELDS)[number];
export type ConfigDiagnosticStatus = 'ok' | 'home-overridden' | 'overlay-overridden' | 'home-and-overlay-overridden' | 'configuration-unavailable';
export interface ConfigDiagnostic {
    readonly status: ConfigDiagnosticStatus;
    readonly writable: boolean;
    readonly reason?: string;
    readonly sources: readonly string[];
    readonly entryId?: string;
}
export interface ConfigSnapshot {
    readonly effective: ResolvedWopalAgentsConfig;
    readonly defaults: ResolvedWopalAgentsConfig;
    readonly overrides: Partial<Record<ConfigFieldName, unknown>>;
    readonly overriddenFields: readonly ConfigFieldName[];
    readonly revision: string;
    readonly diagnostic: ConfigDiagnostic;
    readonly presetStatus: Readonly<Record<PluginRole, {
        readonly registered: boolean;
        readonly broken?: string;
        readonly experimental?: {
            readonly ralphActive: boolean;
            readonly workflowActive: boolean;
        };
    }>>;
}
export interface CapabilityEntry {
    readonly kind: 'tool' | 'skill';
    readonly name: string;
    readonly source: string;
    readonly providerId?: string;
    readonly available: boolean;
    readonly reason?: string;
    readonly scope: 'shared' | 'orchestrator-only' | 'restricted-default' | 'task-grantable' | 'forbidden';
}
export interface CapabilitiesReport {
    readonly role: PluginRole;
    readonly spaceRoot: string | null;
    readonly tools: readonly CapabilityEntry[];
    readonly skills: readonly CapabilityEntry[];
}
export interface AppendSkillsResult {
    readonly childId: string;
    readonly added: readonly string[];
    readonly alreadyPresent: readonly string[];
    readonly unavailable: readonly string[];
}
/** Platform-aware shell tool name. */
export declare function platformShellTool(platform?: NodeJS.Platform): 'bash' | 'pwsh';
/** Default tool baseline for Fae on a given platform. */
export declare function defaultFaeTools(platform?: NodeJS.Platform): string[];
/** Default tool baseline for Rook on a given platform (apply_patch is task-granted). */
export declare function defaultRookTools(platform?: NodeJS.Platform): string[];
export declare const DEFAULT_FAE_SKILLS: readonly string[];
export declare const DEFAULT_ROOK_SKILLS: readonly string[];
/** Tools strictly forbidden for Fae/Rook (delegation, fork, control, config, plugin management, PTC root). */
export declare const FORBIDDEN_RESTRICTED_TOOLS: ReadonlySet<string>;
/** Check whether a tool name is forbidden for restricted sub-roles. */
export declare function isForbiddenRestrictedTool(name: string): boolean;
/** Build default resolved config for a target platform. */
export declare function buildDefaultConfig(platform?: NodeJS.Platform): ResolvedWopalAgentsConfig;
/** Deduplicate and validate an exact tool name list (no wildcards, no empty strings). */
export declare function validateExactToolList(value: unknown, field: string): string[];
/** Deduplicate and validate an exact skill name list (no paths, no wildcards). */
export declare function validateExactSkillList(value: unknown, field: string): string[];
/** Validate a full model route object or null/undefined. */
export declare function validateModelRoute(value: unknown, field: string): ModelRouteSelection | null;
/** Validate a compaction model route object ({ provider, model }) or null/undefined. */
export declare function validateCompactionModel(value: unknown, field?: string): CompactionModelSelection | null;
/** Validate a single config field value by field name. */
export declare function validateConfigField(field: ConfigFieldName, value: unknown): unknown;
/** Type guard for ConfigFieldName. */
export declare function isConfigFieldName(value: string): value is ConfigFieldName;
/** Check whether a model route string pair equals another. */
export declare function isSameModelRoute(a: ModelRouteSelection | null | undefined, b: ModelRouteSelection | null | undefined): boolean;
export declare const WOPAL_AGENTS_SETTINGS_NS = "wopal-agents";
export declare const DEFAULT_PRESET_SETTINGS_NS = "agent-preset-registry";
