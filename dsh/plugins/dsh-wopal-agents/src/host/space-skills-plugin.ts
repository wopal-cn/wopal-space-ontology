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
import type { Context } from '@deepseek-ai/cordis'
import { FileSystemSkillProvider, type Config as OfficialFsConfig } from '@deepseek-ai/dsh-skill-filesystem'
import z from '@deepseek-ai/schemastery'
import type { PluginRole } from '../shared/contract.js'
import {
  createAuthorizedOfficialSkillProvider,
  createSpaceSkillProvider,
  trackOfficialSkillProvider,
  trackSkillProviderControl,
} from './space-skills.js'

export const name = 'wopal-space-skills'
export const inject = ['skills']

export interface SpaceSkillsPluginConfig extends Pick<
  OfficialFsConfig,
  'providerName' | 'includeDefaultRoots' | 'dshHome' | 'agentsHome' | 'customSkillDirs' | 'bundledSkillDir' | 'watch'
> {
  role: PluginRole
}

export const Config = z.object({
  role: z.union([z.const('wopal'), z.const('fae'), z.const('rook')]).required(),
  providerName: z.string(),
  includeDefaultRoots: z.boolean(),
  dshHome: z.string(),
  agentsHome: z.string(),
  customSkillDirs: z.array(z.string()),
  bundledSkillDir: z.string(),
  watch: z.boolean(),
})

function isLocalEditOrWriteActor(actor: unknown): boolean {
  if (!actor || typeof actor !== 'object' || !('name' in actor)) return false
  if ('host' in actor && actor.host !== undefined) return false
  return actor.name === 'edit' || actor.name === 'write'
}

export function apply(ctx: Context, config: SpaceSkillsPluginConfig): void {
  const disposeSpace = ctx.skills.registerProvider((control) => {
    trackSkillProviderControl(config.role, control)
    return createSpaceSkillProvider(config.role)
  })
  ctx.effect(() => disposeSpace, `wopal-space-skills:${config.role}`)

  if (config.role === 'wopal') return

  const restrictedRole = config.role
  let officialProvider!: FileSystemSkillProvider
  const fsConfig: OfficialFsConfig = {
    ...(config.providerName !== undefined ? { providerName: config.providerName } : {}),
    ...(config.includeDefaultRoots !== undefined ? { includeDefaultRoots: config.includeDefaultRoots } : {}),
    ...(config.dshHome !== undefined ? { dshHome: config.dshHome } : {}),
    ...(config.agentsHome !== undefined ? { agentsHome: config.agentsHome } : {}),
    ...(config.customSkillDirs !== undefined ? { customSkillDirs: config.customSkillDirs } : {}),
    ...(config.bundledSkillDir !== undefined ? { bundledSkillDir: config.bundledSkillDir } : {}),
    ...(config.watch !== undefined ? { watch: config.watch } : {}),
  }

  const disposeOfficial = ctx.skills.registerProvider((control) => {
    officialProvider = new FileSystemSkillProvider(ctx, control, fsConfig)
    trackOfficialSkillProvider(restrictedRole, officialProvider, control)
    return createAuthorizedOfficialSkillProvider(restrictedRole, officialProvider)
  })
  ctx.effect(() => async () => {
    disposeOfficial()
    await officialProvider.dispose()
  }, `wopal-official-skills:${restrictedRole}`)

  const offFsObserved = (ctx as unknown as {
    on: (event: string, listener: (target: { displayPath?: string }, observation: unknown, actor: unknown) => void) => () => void
  }).on('fs/observed', (target, _observation, actor) => {
    if (!isLocalEditOrWriteActor(actor)) return
    if (typeof target?.displayPath !== 'string') return
    officialProvider.observeHostMutation(target.displayPath)
  })
  ctx.effect(() => offFsObserved, `wopal-official-skills-fs:${restrictedRole}`)
}
