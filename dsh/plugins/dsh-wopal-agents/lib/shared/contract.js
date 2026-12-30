/**
 * Shared contract for @wopal/dsh-wopal-agents (Host + Client).
 * Holds canonical role IDs, default tool/skill baselines, config field names,
 * diagnostic statuses, and validation helpers.
 */
export const PLUGIN_PACKAGE_NAME = '@wopal/dsh-wopal-agents';
export const PLUGIN_ENTRY_ID = 'wopal-agents';
export const GRANTS_DOMAIN_NAME = 'wopal_agent_grants';
export const GRANTS_SCHEMA_VERSION = 1;
export const EXPERIMENTAL_WARNING_ZH = '实验功能：可能创建 Wopal 子会话，不遵循 Fae/Rook 角色装配及普通委派深度限制';
export const ALL_ROLES = ['wopal', 'fae', 'rook'];
export const RESTRICTED_ROLES = ['fae', 'rook'];
export const HIDDEN_MAIN_SESSION_PRESETS = new Set(RESTRICTED_ROLES);
export const CONFIG_FIELDS = [
    'faeTools',
    'rookTools',
    'faeSkills',
    'rookSkills',
    'wopalModel',
    'faeModel',
    'rookModel',
    'compactionModel',
    'ralphEnabled',
    'workflowEnabled',
];
/** Platform-aware shell tool name. */
export function platformShellTool(platform = 'darwin') {
    return platform === 'win32' ? 'pwsh' : 'bash';
}
/** Default tool baseline for Fae on a given platform. */
export function defaultFaeTools(platform = 'darwin') {
    return [
        'read',
        'write',
        'edit',
        'glob',
        'grep',
        'read_image',
        platformShellTool(platform),
        'job_list',
        'job_output',
        'job_kill',
        'skill',
        'todo_write',
        'list_agents',
        'send_message',
        'apply_patch',
    ];
}
/** Default tool baseline for Rook on a given platform (apply_patch is task-granted). */
export function defaultRookTools(platform = 'darwin') {
    return [
        'read',
        'write',
        'edit',
        'glob',
        'grep',
        'read_image',
        platformShellTool(platform),
        'job_list',
        'job_output',
        'job_kill',
        'skill',
        'todo_write',
        'list_agents',
        'send_message',
    ];
}
export const DEFAULT_FAE_SKILLS = [
    'df-implement',
    'skill-creator',
    'space-master',
    'dev-flow',
    'dev-doc-master',
];
export const DEFAULT_ROOK_SKILLS = [
    'df-proposal-review',
    'df-implement-review',
    'ontology-evolution',
    'space-master',
    'dev-flow',
    'dev-doc-master',
];
/** Tools strictly forbidden for Fae/Rook (delegation, fork, control, config, plugin management, PTC root). */
export const FORBIDDEN_RESTRICTED_TOOLS = new Set([
    'run_code',
    'subagent',
    'subagent_fae',
    'subagent_rook',
    'subagent_fork',
    'subagent_codex',
    'subagent_claude_code',
    'wopal_agents',
    'workflow',
    'ralph',
    'wait_agent',
    'interrupt_agent',
    'plugin_manager',
    'install_bundle',
    'remove_bundle',
    'update_bundle',
    'enable_bundle',
    'disable_bundle',
    'set_config',
    'reset_config',
]);
const MCP_LOADER_PATTERN = /^mcp__.*__load_tools$/;
/** Check whether a tool name is forbidden for restricted sub-roles. */
export function isForbiddenRestrictedTool(name) {
    if (FORBIDDEN_RESTRICTED_TOOLS.has(name))
        return true;
    if (MCP_LOADER_PATTERN.test(name))
        return true;
    if (name.startsWith('subagent_'))
        return true;
    if (name.startsWith('plugin_'))
        return true;
    if (name.includes('*'))
        return true;
    return false;
}
/** Build default resolved config for a target platform. */
export function buildDefaultConfig(platform = 'darwin') {
    return {
        faeTools: defaultFaeTools(platform),
        rookTools: defaultRookTools(platform),
        faeSkills: [...DEFAULT_FAE_SKILLS],
        rookSkills: [...DEFAULT_ROOK_SKILLS],
        wopalModel: null,
        faeModel: null,
        rookModel: null,
        compactionModel: null,
        ralphEnabled: false,
        workflowEnabled: false,
    };
}
/** Deduplicate and validate an exact tool name list (no wildcards, no empty strings). */
export function validateExactToolList(value, field) {
    if (!Array.isArray(value)) {
        throw new Error(`${field} must be an array of exact tool names`);
    }
    const seen = new Set();
    const out = [];
    for (const item of value) {
        if (typeof item !== 'string') {
            throw new Error(`${field} entries must be non-empty strings`);
        }
        const trimmed = item.trim();
        if (!trimmed || trimmed !== item) {
            throw new Error(`${field} entries must be exact non-empty strings without surrounding whitespace`);
        }
        if (trimmed.includes('*') || trimmed.includes('?')) {
            throw new Error(`${field} does not allow wildcards: "${trimmed}"`);
        }
        if (isForbiddenRestrictedTool(trimmed)) {
            throw new Error(`${field} cannot include forbidden tool "${trimmed}"`);
        }
        if (!seen.has(trimmed)) {
            seen.add(trimmed);
            out.push(trimmed);
        }
    }
    return out;
}
/** Deduplicate and validate an exact skill name list (no paths, no wildcards). */
export function validateExactSkillList(value, field) {
    if (!Array.isArray(value)) {
        throw new Error(`${field} must be an array of exact skill names`);
    }
    const seen = new Set();
    const out = [];
    for (const item of value) {
        if (typeof item !== 'string') {
            throw new Error(`${field} entries must be non-empty strings`);
        }
        const trimmed = item.trim();
        if (!trimmed || trimmed !== item) {
            throw new Error(`${field} entries must be exact non-empty strings without surrounding whitespace`);
        }
        if (trimmed.includes('*') || trimmed.includes('?')) {
            throw new Error(`${field} does not allow wildcards: "${trimmed}"`);
        }
        if (trimmed.includes('/') || trimmed.includes('\\') || trimmed === '.' || trimmed === '..' || trimmed.startsWith('~')) {
            throw new Error(`${field} does not allow paths: "${trimmed}"`);
        }
        if (!seen.has(trimmed)) {
            seen.add(trimmed);
            out.push(trimmed);
        }
    }
    return out;
}
/** Validate a full model route object or null/undefined. */
export function validateModelRoute(value, field) {
    if (value === null || value === undefined)
        return null;
    if (typeof value !== 'object' || Array.isArray(value)) {
        throw new Error(`${field} must be { provider, model, reasoningEffort? } or null`);
    }
    const record = value;
    const provider = record.provider;
    const model = record.model;
    const reasoningEffort = record.reasoningEffort;
    if (typeof provider !== 'string' || provider.trim().length === 0) {
        throw new Error(`${field}.provider must be a non-empty string`);
    }
    if (typeof model !== 'string' || model.trim().length === 0) {
        throw new Error(`${field}.model must be a non-empty string`);
    }
    if (reasoningEffort !== undefined && (typeof reasoningEffort !== 'string' || reasoningEffort.trim().length === 0)) {
        throw new Error(`${field}.reasoningEffort must be a non-empty string when provided`);
    }
    return {
        provider: provider.trim(),
        model: model.trim(),
        ...(reasoningEffort === undefined ? {} : { reasoningEffort: reasoningEffort.trim() }),
    };
}
/** Validate a compaction model route object ({ provider, model }) or null/undefined. */
export function validateCompactionModel(value, field = 'compactionModel') {
    if (value === null || value === undefined)
        return null;
    if (typeof value !== 'object' || Array.isArray(value)) {
        throw new Error(`${field} must be { provider, model } or null`);
    }
    const record = value;
    if (typeof record.provider !== 'string' || record.provider.trim().length === 0) {
        throw new Error(`${field}.provider must be a non-empty string`);
    }
    if (typeof record.model !== 'string' || record.model.trim().length === 0) {
        throw new Error(`${field}.model must be a non-empty string`);
    }
    if ('reasoningEffort' in record && record.reasoningEffort !== undefined) {
        throw new Error(`${field} only accepts { provider, model }`);
    }
    return {
        provider: record.provider.trim(),
        model: record.model.trim(),
    };
}
/** Validate a single config field value by field name. */
export function validateConfigField(field, value) {
    switch (field) {
        case 'faeTools':
        case 'rookTools':
            return validateExactToolList(value, field);
        case 'faeSkills':
        case 'rookSkills':
            return validateExactSkillList(value, field);
        case 'wopalModel':
        case 'faeModel':
        case 'rookModel':
            return validateModelRoute(value, field);
        case 'compactionModel':
            return validateCompactionModel(value, field);
        case 'ralphEnabled':
        case 'workflowEnabled':
            if (typeof value !== 'boolean') {
                throw new Error(`${field} must be a boolean`);
            }
            return value;
    }
}
/** Type guard for ConfigFieldName. */
export function isConfigFieldName(value) {
    return CONFIG_FIELDS.includes(value);
}
/** Check whether a model route string pair equals another. */
export function isSameModelRoute(a, b) {
    if (!a || !b)
        return a === b;
    return a.provider === b.provider && a.model === b.model && a.reasoningEffort === b.reasoningEffort;
}
export const WOPAL_AGENTS_SETTINGS_NS = PLUGIN_ENTRY_ID;
export const DEFAULT_PRESET_SETTINGS_NS = 'agent-preset-registry';
