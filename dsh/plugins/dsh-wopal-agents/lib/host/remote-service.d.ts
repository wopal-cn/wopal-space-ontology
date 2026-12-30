import type { Context } from '@deepseek-ai/cordis';
import { type WopalAgentsConfigService } from './config-service.js';
export declare const API_BASE_PATH = "/api/wopal-agents";
export declare function registerWopalAgentsHttpRoutes(ctx: Context, configService: WopalAgentsConfigService): () => void;
