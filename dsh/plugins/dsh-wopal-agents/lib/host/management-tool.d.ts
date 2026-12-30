import { type ToolDefinition } from '@deepseek-ai/dsh-tools';
import type { WopalAgentsConfigService } from './config-service.js';
import type { WopalAgentGrantsStore } from './grants-store.js';
export interface ManagementToolDeps {
    readonly configService: WopalAgentsConfigService;
    readonly grants: WopalAgentGrantsStore;
}
export declare function createManagementTool(deps: ManagementToolDeps): ToolDefinition;
