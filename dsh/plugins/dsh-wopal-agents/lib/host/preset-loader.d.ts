import type { PresetDefinition } from '@deepseek-ai/dsh-agent-preset-registry';
import type { PluginRole, ResolvedWopalAgentsConfig } from '../shared/contract.js';
/** Load a raw role PresetDefinition from `<packageRoot>/<role>/preset.patch.yml`. */
export declare function loadRolePresetTemplate(packageRoot: string, role: PluginRole): PresetDefinition;
/**
 * Compose the effective PresetDefinition for a role given current user config.
 * Only `wopal` receives dynamic compactionModel and experimental Ralph/Workflow
 * rows; `fae` and `rook` never receive workflow or delegation entries.
 */
export declare function composeRolePresetDefinition(packageRoot: string, role: PluginRole, config: ResolvedWopalAgentsConfig): PresetDefinition;
