/**
 * Host entrypoint for @wopal/dsh-wopal-agents (stable entry id: `wopal-agents`).
 *
 * Responsibilities:
 * - Declares the 10-field volatile Schemastery Config schema.
 * - Opens `wopal_agent_grants` (StorageDomain v1).
 * - Instantiates the shared `WopalAgentsConfigService` (used by both the
 *   `wopal_agents` tool and the Settings UI remote endpoints).
 * - Dynamically registers `fae`, `rook`, and `wopal` via `ctx.agentPresets.register()`.
 * - Re-composes the `wopal` preset generation whenever `ralphEnabled`,
 *   `workflowEnabled`, or `compactionModel` changes via `loader/volatile-update`,
 *   without touching other presets or forcing live sessions to rebuild.
 * - Installs `registerGrantEnforcementLifecycle` and `registerWopalDefaultModelHook`.
 */
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type { ConfigEditor } from '@deepseek-ai/dsh-config-editor'
import type { ProfileContext } from '@deepseek-ai/dsh-app-boot'
import type { PresetDefinition } from '@deepseek-ai/dsh-agent-preset-registry'
import {
  ALL_ROLES,
  PLUGIN_ENTRY_ID,
  PLUGIN_PACKAGE_NAME,
  type PluginRole,
  type ResolvedWopalAgentsConfig,
} from '../shared/contract.js'
import { WopalAgentsConfigService, type PresetRuntimeStatus } from './config-service.js'
import { registerGrantEnforcementLifecycle } from './delegation.js'
import { WopalAgentGrantsStore } from './grants-store.js'
import {
  registerWopalDefaultModelHook,
  resolveRestrictedChildModel,
} from './model-routing.js'
import { setOrchestratorBridge } from './orchestrator-tools-plugin.js'
import { composeRolePresetDefinition } from './preset-loader.js'
import { registerWopalAgentsHttpRoutes } from './remote-service.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
// lib/host/index.js -> package root
const PACKAGE_ROOT = resolve(__dirname, '..', '..')

export const name = PLUGIN_ENTRY_ID
export const inject = ['storageDomain', 'agentPresets', 'tools', 'subagents', 'llm']

const ModelRouteSchema = z.object({
  provider: z.string().required(),
  model: z.string().required(),
  reasoningEffort: z.string(),
})

const CompactionModelSchema = z.object({
  provider: z.string().required(),
  model: z.string().required(),
})

export const Config = z.object({
  faeTools: z.array(z.string()).volatile(),
  rookTools: z.array(z.string()).volatile(),
  faeSkills: z.array(z.string()).volatile(),
  rookSkills: z.array(z.string()).volatile(),
  wopalModel: z.union([ModelRouteSchema, z.const(null)]).volatile(),
  faeModel: z.union([ModelRouteSchema, z.const(null)]).volatile(),
  rookModel: z.union([ModelRouteSchema, z.const(null)]).volatile(),
  compactionModel: z.union([CompactionModelSchema, z.const(null)]).volatile(),
  ralphEnabled: z.boolean().default(false).volatile(),
  workflowEnabled: z.boolean().default(false).volatile(),
})

interface VolatileBox<T> {
  get(): T
}

export interface WopalAgentsHostConfig {
  faeTools: VolatileBox<string[] | undefined>
  rookTools: VolatileBox<string[] | undefined>
  faeSkills: VolatileBox<string[] | undefined>
  rookSkills: VolatileBox<string[] | undefined>
  wopalModel: VolatileBox<{ provider: string; model: string; reasoningEffort?: string } | null | undefined>
  faeModel: VolatileBox<{ provider: string; model: string; reasoningEffort?: string } | null | undefined>
  rookModel: VolatileBox<{ provider: string; model: string; reasoningEffort?: string } | null | undefined>
  compactionModel: VolatileBox<{ provider: string; model: string } | null | undefined>
  ralphEnabled: VolatileBox<boolean | undefined>
  workflowEnabled: VolatileBox<boolean | undefined>
}

export interface WopalAgentsRuntimeHandle {
  readonly configService: WopalAgentsConfigService
  readonly grants: WopalAgentGrantsStore
  recomposeWopalPreset(): Promise<void>
  getPresetStatus(): Readonly<Record<PluginRole, PresetRuntimeStatus>>
}

let activeRuntime: WopalAgentsRuntimeHandle | undefined

export function getActiveWopalAgentsRuntime(): WopalAgentsRuntimeHandle | undefined {
  return activeRuntime
}

function readLiveOverride(raw: WopalAgentsHostConfig): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const keys = [
    'faeTools', 'rookTools', 'faeSkills', 'rookSkills',
    'wopalModel', 'faeModel', 'rookModel', 'compactionModel',
    'ralphEnabled', 'workflowEnabled',
  ] as const
  for (const key of keys) {
    const val = raw[key]?.get()
    if (val !== undefined) out[key] = val
  }
  return out
}

function wopalCompositionKey(cfg: ResolvedWopalAgentsConfig): string {
  return JSON.stringify({
    ralphEnabled: cfg.ralphEnabled,
    workflowEnabled: cfg.workflowEnabled,
    compactionModel: cfg.compactionModel,
  })
}

export async function apply(ctx: Context, rawConfig: WopalAgentsHostConfig): Promise<void> {
  const grants = new WopalAgentGrantsStore(ctx.storageDomain)
  await grants.open()

  const presetUnregisters = new Map<PluginRole, () => Promise<void>>()
  const presetStatus: Record<PluginRole, PresetRuntimeStatus> = {
    wopal: { registered: false },
    fae: { registered: false },
    rook: { registered: false },
  }

  const configService = new WopalAgentsConfigService({
    getConfigEditor: () => ctx.get('configEditor') as ConfigEditor | undefined,
    getProfileContext: () => ctx.get('profileContext') as ProfileContext | undefined,
    entryId: PLUGIN_ENTRY_ID,
    packageName: PLUGIN_PACKAGE_NAME,
    getLiveConfig: () => readLiveOverride(rawConfig),
    getPresetStatus: () => ({
      wopal: { ...presetStatus.wopal },
      fae: { ...presetStatus.fae },
      rook: { ...presetStatus.rook },
    }),
  })

  const getEffectiveConfig = (): ResolvedWopalAgentsConfig => configService.getSnapshot().effective

  // Wire orchestrator-tools bridge before registering the `wopal` preset.
  const delegationDeps = {
    grants,
    getConfig: getEffectiveConfig,
    resolveChildModel: (params: {
      readonly ctx: Context
      readonly role: 'fae' | 'rook'
      readonly parent: Parameters<typeof resolveRestrictedChildModel>[0]['parent']
      readonly explicit?: { provider?: string; model?: string; reasoningEffort?: string }
      readonly signal?: AbortSignal
    }) => resolveRestrictedChildModel({
      ctx: params.ctx,
      role: params.role,
      parent: params.parent,
      config: getEffectiveConfig(),
      explicit: params.explicit?.provider && params.explicit.model
        ? {
            provider: params.explicit.provider,
            model: params.explicit.model,
            ...(params.explicit.reasoningEffort ? { reasoningEffort: params.explicit.reasoningEffort } : {}),
          }
        : undefined,
      signal: params.signal,
    }),
  }

  setOrchestratorBridge({
    delegation: delegationDeps,
    management: { configService, grants },
  })

  const registerOnePreset = async (role: PluginRole, def: PresetDefinition, cfg: ResolvedWopalAgentsConfig): Promise<void> => {
    const prev = presetUnregisters.get(role)
    if (prev) {
      presetUnregisters.delete(role)
      await prev()
    }
    const unregister = await ctx.agentPresets.register(def)
    presetUnregisters.set(role, unregister)
    presetStatus[role] = {
      registered: true,
      ...(role === 'wopal'
        ? {
            experimental: {
              ralphActive: cfg.ralphEnabled,
              workflowActive: cfg.workflowEnabled,
            },
          }
        : {}),
    }
  }

  const refreshPresetDiagnostics = async (): Promise<void> => {
    try {
      const list = await ctx.agentPresets.list()
      const cfg = getEffectiveConfig()
      for (const role of ALL_ROLES) {
        const found = list.find(item => item.id === role) as { id: string; broken?: string } | undefined
        if (!found) {
          presetStatus[role] = { registered: false }
        } else if (found.broken !== undefined) {
          presetStatus[role] = {
            registered: false,
            broken: String(found.broken),
            ...(role === 'wopal'
              ? { experimental: { ralphActive: false, workflowActive: false } }
              : {}),
          }
        } else {
          presetStatus[role] = {
            registered: true,
            ...(role === 'wopal'
              ? { experimental: { ralphActive: cfg.ralphEnabled, workflowActive: cfg.workflowEnabled } }
              : {}),
          }
        }
      }
    } catch {
      // Keep last known status if listing is unavailable during teardown.
    }
  }

  // Serialized recomposition tail so rapid toggle changes never race.
  let composeTail: Promise<void> = Promise.resolve()
  let lastWopalKey = ''

  const scheduleRecompose = (force = false): Promise<void> => {
    const next = composeTail.then(async () => {
      const cfg = getEffectiveConfig()
      const nextKey = wopalCompositionKey(cfg)
      if (!force && nextKey === lastWopalKey) return
      lastWopalKey = nextKey
      const wopalDef = composeRolePresetDefinition(PACKAGE_ROOT, 'wopal', cfg)
      await registerOnePreset('wopal', wopalDef, cfg)
      await refreshPresetDiagnostics()
    })
    composeTail = next.catch(() => {})
    return next
  }

  // Register restricted roles first, then Wopal (which mounts orchestrator-tools).
  const initialCfg = getEffectiveConfig()
  lastWopalKey = wopalCompositionKey(initialCfg)
  for (const role of ['fae', 'rook', 'wopal'] as const) {
    const def = composeRolePresetDefinition(PACKAGE_ROOT, role, initialCfg)
    await registerOnePreset(role, def, initialCfg)
  }

  // Avoid calling agentPresets.list() synchronously during own activation (rc.1 diagnostic awaits loader.await()).
  void ctx.fiber.await().then(() => refreshPresetDiagnostics(), () => {})

  const disposeGrantGate = registerGrantEnforcementLifecycle(ctx, delegationDeps)
  const disposeModelHook = registerWopalDefaultModelHook(ctx, {
    getConfig: getEffectiveConfig,
  })
  const disposeVolatile = ctx.on('loader/volatile-update', () => {
    void scheduleRecompose(false)
  })
  // Attach HTTP routes reactively whenever `webServer` is mounted (including HMR reloads).
  let disposeRoutes: () => void = () => {}
  ctx.inject(['webServer'], (webCtx) => {
    const off = registerWopalAgentsHttpRoutes(webCtx, configService)
    disposeRoutes = off
    webCtx.effect(() => () => {
      off()
      if (disposeRoutes === off) disposeRoutes = () => {}
    }, 'wopal-agents:http-routes')
  })

  // Hot-reload-safe brand sanitization: blank the built-in `harness:identity` section
  // dynamically instead of mutating `system-prompt`'s non-volatile `includeHarnessIdentity`
  // config (which would restart `systemPrompt` -> `agentLoop` and detach all live sessions).
  ctx.inject(['systemPrompt'], (spCtx) => {
    spCtx.systemPrompt.section({
      name: 'harness:identity',
      order: spCtx.systemPrompt.getSectionOrder('HARNESS_IDENTITY'),
      text: '',
      replacement: '',
    })
  })

  activeRuntime = {
    configService,
    grants,
    recomposeWopalPreset: () => scheduleRecompose(true),
    getPresetStatus: () => ({
      wopal: { ...presetStatus.wopal },
      fae: { ...presetStatus.fae },
      rook: { ...presetStatus.rook },
    }),
  }

  ctx.effect(() => async () => {
    disposeRoutes()
    disposeVolatile()
    disposeModelHook()
    disposeGrantGate()
    await composeTail
    for (const unregister of presetUnregisters.values()) {
      await unregister().catch(() => {})
    }
    presetUnregisters.clear()
    setOrchestratorBridge(undefined)
    activeRuntime = undefined
    await grants.close()
  }, PLUGIN_ENTRY_ID)
}
