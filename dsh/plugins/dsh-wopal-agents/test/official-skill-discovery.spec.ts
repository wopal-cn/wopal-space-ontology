import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context, type Plugin } from '@deepseek-ai/cordis'
import StoragePlugin from '@deepseek-ai/dsh-storage'
import * as StorageJsonPlugin from '@deepseek-ai/dsh-storage-json'
import * as StorageDomainPlugin from '@deepseek-ai/dsh-storage-domain'
import SkillPlugin, { type SkillCandidate, type SkillProvider } from '@deepseek-ai/dsh-skill'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Agent } from '@deepseek-ai/dsh-agent'
import * as SpaceSkillsPlugin from '../src/host/space-skills-plugin.js'
import {
  createAuthorizedOfficialSkillProvider,
  invalidateRoleSkillProviders,
  listOfficialSkillNamesForRole,
  resetSkillGrantBridge,
  setSkillGrantBinding,
} from '../src/host/space-skills.js'
import { WopalAgentGrantsStore } from '../src/host/grants-store.js'
import { WopalAgentsConfigService } from '../src/host/config-service.js'
import { createManagementTool } from '../src/host/management-tool.js'

const tempDirs: string[] = []

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function writeSkill(root: string, name: string, description: string, body: string): void {
  const dir = join(root, name)
  mkdirSync(dir, { recursive: true })
  writeFileSync(
    join(dir, 'SKILL.md'),
    `---\nname: ${name}\ndescription: ${description}\n---\n\n${body}\n`,
  )
}

async function createSkillHost(storageRoot: string): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(StoragePlugin as unknown as Plugin)
  await ctx.plugin(StorageJsonPlugin as unknown as Plugin, { root: storageRoot })
  await ctx.plugin(StorageDomainPlugin as unknown as Plugin, { backend: 'json' })
  await ctx.plugin(SkillPlugin as unknown as Plugin)
  await new Promise(resolve => setTimeout(resolve, 20))
  return ctx
}

afterEach(() => {
  resetSkillGrantBridge()
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true })
  }
})

describe('B-05: Official filesystem skill discovery for restricted roles', () => {
  it('keeps official skills available in-space (with space priority) and out-of-space, isolates siblings, enforces allowlists, supports append_skills, and disposes cleanly', async () => {
    const storageRoot = makeTempDir('dsh-b05-store-')
    const spaceAlpha = makeTempDir('dsh-b05-alpha-')
    const spaceBeta = makeTempDir('dsh-b05-beta-')
    const plainDir = makeTempDir('dsh-b05-plain-')
    const dshHome = makeTempDir('dsh-b05-dsh-home-')
    const agentsHome = makeTempDir('dsh-b05-agents-home-')
    const customDir = makeTempDir('dsh-b05-custom-')
    const bundledDir = makeTempDir('dsh-b05-bundled-')

    // Space Alpha skills (rank 50 wins over official project/user/bundled).
    writeSkill(join(spaceAlpha, '.wopal', 'skills'), 'shared-skill', 'Alpha space', 'ALPHA SPACE BODY')
    writeSkill(join(spaceAlpha, '.wopal', 'skills'), 'space-only', 'Alpha only', 'ALPHA ONLY BODY')

    // Space Beta skills (must not leak into spaceAlpha or out-of-space children).
    writeSkill(join(spaceBeta, '.wopal', 'skills'), 'beta-space', 'Beta space', 'BETA SPACE BODY')
    writeSkill(join(spaceBeta, '.dsh', 'skills'), 'beta-dsh', 'Beta dsh', 'BETA DSH BODY')

    // Official project skills inside spaceAlpha and plainDir.
    writeSkill(join(spaceAlpha, '.dsh', 'skills'), 'shared-skill', 'Alpha project-dsh', 'ALPHA DSH BODY')
    writeSkill(join(plainDir, '.dsh', 'skills'), 'plain-project', 'Plain project-dsh', 'PLAIN PROJECT BODY')

    // Official user / custom / bundled skills.
    writeSkill(join(dshHome, 'skills'), 'user-official', 'User DSH', 'USER OFFICIAL BODY')
    writeSkill(join(dshHome, 'skills'), 'user-hidden', 'User hidden', 'USER HIDDEN BODY')
    writeSkill(join(dshHome, 'skills'), 'shared-skill', 'User shared', 'USER SHARED BODY')
    writeSkill(join(customDir), 'custom-official', 'Custom', 'CUSTOM BODY')
    writeSkill(join(bundledDir), 'bundled-official', 'Bundled', 'BUNDLED BODY')
    writeSkill(join(bundledDir), 'shared-skill', 'Bundled shared', 'BUNDLED SHARED BODY')

    const ctx = await createSkillHost(storageRoot)
    const store = new WopalAgentGrantsStore(ctx.storageDomain)
    await store.open()

    // Mount real space-skills-plugin with isolated official roots and watch disabled.
    const pluginFiber = await ctx.plugin(SpaceSkillsPlugin as unknown as Plugin, {
      role: 'fae',
      dshHome,
      agentsHome,
      customSkillDirs: [customDir],
      bundledSkillDir: bundledDir,
      watch: false,
    })

    // wopal mode must NOT mount a second 'filesystem' provider.
    const wopalCtx = await createSkillHost(makeTempDir('dsh-b05-wopal-store-'))
    await wopalCtx.plugin(SpaceSkillsPlugin as unknown as Plugin, { role: 'wopal' })
    wopalCtx.skills.registerProvider(() => ({
      name: 'filesystem',
      async list() { return [] },
      async get() { return undefined },
    }))
    await wopalCtx.fiber.dispose()

    const agentAlpha = { id: 'fae-alpha', session: { id: 'fae-alpha' } }
    const agentSibling = { id: 'fae-sibling', session: { id: 'fae-sibling' } }
    const agentOutside = { id: 'fae-outside', session: { id: 'fae-outside' } }

    setSkillGrantBinding('fae-alpha', {
      role: 'fae',
      spaceRoot: spaceAlpha,
      allowedSkills: new Set(['shared-skill', 'user-official', 'beta-dsh']),
    })
    setSkillGrantBinding('fae-sibling', {
      role: 'fae',
      spaceRoot: spaceAlpha,
      allowedSkills: new Set(['shared-skill']),
    })
    setSkillGrantBinding('fae-outside', {
      role: 'fae',
      spaceRoot: null,
      allowedSkills: new Set(['plain-project', 'custom-official', 'bundled-official', 'space-only']),
    })

    // 1. In-space: space wins same-name, authorized official skill loads, unauthorized stays hidden.
    const alphaList = await ctx.skills.list({ cwd: spaceAlpha, scope: agentAlpha as never })
    expect(alphaList.map(s => s.name)).toEqual(['shared-skill', 'user-official'])
    const sharedBody = await ctx.skills.get('shared-skill', { cwd: spaceAlpha, scope: agentAlpha as never })
    expect(sharedBody?.provider).toBe('wopal-space')
    expect(sharedBody?.content.trim()).toBe('ALPHA SPACE BODY')
    const officialBody = await ctx.skills.get('user-official', { cwd: spaceAlpha, scope: agentAlpha as never })
    expect(officialBody?.provider).toBe('filesystem')
    expect(officialBody?.source).toBe('user-dsh')
    expect(officialBody?.content).toBe('USER OFFICIAL BODY')
    expect(await ctx.skills.get('user-hidden', { cwd: spaceAlpha, scope: agentAlpha as never })).toBeUndefined()
    expect(await ctx.skills.get('space-only', { cwd: spaceAlpha, scope: agentAlpha as never })).toBeUndefined()

    // 2. Cross-space lookup from spaceAlpha child into spaceBeta excludes both spaces' project & space skills;
    //    authorized user-level official skills remain available from official sources only.
    const crossList = await ctx.skills.list({ cwd: spaceBeta, scope: agentAlpha as never })
    expect(crossList.map(s => s.name)).toEqual(['shared-skill', 'user-official'])
    const crossShared = await ctx.skills.get('shared-skill', { cwd: spaceBeta, scope: agentAlpha as never })
    expect(crossShared?.provider).toBe('filesystem')
    expect(crossShared?.source).toBe('user-dsh')
    expect(crossShared?.content).toBe('USER SHARED BODY')
    expect(await ctx.skills.get('beta-dsh', { cwd: spaceBeta, scope: agentAlpha as never })).toBeUndefined()
    expect(await ctx.skills.get('beta-space', { cwd: spaceBeta, scope: agentAlpha as never })).toBeUndefined()

    // 3. Out-of-space child discovers authorized official project/custom/bundled skills, rejects unauthorized.
    const outList = await ctx.skills.list({ cwd: plainDir, scope: agentOutside as never })
    expect(outList.map(s => s.name)).toEqual(['bundled-official', 'custom-official', 'plain-project'])
    expect((await ctx.skills.get('plain-project', { cwd: plainDir, scope: agentOutside as never }))?.content)
      .toBe('PLAIN PROJECT BODY')
    expect((await ctx.skills.get('bundled-official', { cwd: plainDir, scope: agentOutside as never }))?.content)
      .toBe('BUNDLED BODY')
    expect(await ctx.skills.get('user-hidden', { cwd: plainDir, scope: agentOutside as never })).toBeUndefined()
    // Entering a WopalSpace later does not adopt that space's skills.
    expect(await ctx.skills.get('space-only', { cwd: spaceAlpha, scope: agentOutside as never })).toBeUndefined()

    // 4. Missing identity fails closed.
    expect(await ctx.skills.list({ cwd: plainDir })).toEqual([])

    // 5. append_skills discovers official-only skills for both in-space and out-of-space children,
    //    and invalidation exposes the appended skill ONLY to the target child.
    for (const [id, spaceRoot, baseSkills] of [
      ['fae-alpha', spaceAlpha, ['shared-skill', 'user-official']],
      ['fae-sibling', spaceAlpha, ['shared-skill']],
      ['fae-outside', null, ['plain-project', 'custom-official', 'bundled-official']],
    ] as const) {
      await store.createPreparing(id, {
        role: 'fae',
        parentId: 'lead-1',
        rootId: 'lead-1',
        spaceRoot,
        tools: [],
        baseSkills: [...baseSkills],
        initialSkills: [],
        additionalSkills: [],
      })
      await store.activate(id, 'fae')
    }

    const treeRows = [
      { kind: 'child', id: 'fae-alpha', parentId: 'lead-1', depth: 1, path: 'alpha' },
      { kind: 'child', id: 'fae-sibling', parentId: 'lead-1', depth: 1, path: 'sib' },
      { kind: 'child', id: 'fae-outside', parentId: 'lead-1', depth: 1, path: 'outside' },
    ]
    const fakeSubagents = {
      rootOf: () => ({ id: 'lead-1' }),
      listDescendants: vi.fn(async () => treeRows),
      resolveName: vi.fn(async (_a: Agent, name: string) => treeRows.find(r => r.path === name)?.id ?? 'unknown'),
    }
    ctx.provide('subagents' as never, fakeSubagents as never)

    const mgmt = createManagementTool({
      configService: new WopalAgentsConfigService({}),
      grants: store,
    })
    const makeLead = (cwd: string) => ({
      id: 'lead-1',
      ctx,
      session: { id: 'lead-1', header: { version: 4, id: 'lead-1', createdAt: 0, cwd, isSeeded: false, agentPreset: 'wopal' } },
    }) as unknown as Agent

    const inSpaceAppend = JSON.parse(await mgmt.execute({
      action: 'append_skills',
      target: 'alpha',
      skills: ['bundled-official', 'missing-skill'],
    }, { agent: makeLead(spaceAlpha), signal: new AbortController().signal } as never) as string)
    expect(inSpaceAppend).toEqual({
      childId: 'fae-alpha',
      added: ['bundled-official'],
      alreadyPresent: [],
      unavailable: ['missing-skill'],
    })

    expect((await ctx.skills.get('bundled-official', { cwd: spaceAlpha, scope: agentAlpha as never }))?.content)
      .toBe('BUNDLED BODY')
    expect(await ctx.skills.get('bundled-official', { cwd: spaceAlpha, scope: agentSibling as never }))
      .toBeUndefined()

    const outSpaceAppend = JSON.parse(await mgmt.execute({
      action: 'append_skills',
      target: 'outside',
      skills: ['user-official', 'space-only'],
    }, { agent: makeLead(spaceAlpha), signal: new AbortController().signal } as never) as string)
    // Caller is in spaceAlpha, so space-only stays unavailable for out-of-space child; user-official succeeds.
    expect(outSpaceAppend).toEqual({
      childId: 'fae-outside',
      added: ['user-official'],
      alreadyPresent: [],
      unavailable: ['space-only'],
    })
    expect((await ctx.skills.get('user-official', { cwd: plainDir, scope: agentOutside as never }))?.content)
      .toBe('USER OFFICIAL BODY')

    // list_capabilities also surfaces official skills in-space (with wopal-space priority) and out-of-space.
    const capsInSpace = JSON.parse(await mgmt.execute({
      action: 'list_capabilities',
      role: 'fae',
    }, { agent: makeLead(spaceAlpha), signal: new AbortController().signal } as never) as string)
    expect(capsInSpace.skills.find((s: { name: string }) => s.name === 'shared-skill')?.providerId).toBe('wopal-space')
    expect(capsInSpace.skills.find((s: { name: string }) => s.name === 'user-official')?.providerId).toBe('filesystem')

    const capsOutSpace = JSON.parse(await mgmt.execute({
      action: 'list_capabilities',
      role: 'fae',
    }, { agent: makeLead(plainDir), signal: new AbortController().signal } as never) as string)
    expect(capsOutSpace.spaceRoot).toBeNull()
    expect(capsOutSpace.skills.map((s: { name: string }) => s.name)).toContain('plain-project')
    expect(capsOutSpace.skills.map((s: { name: string }) => s.name)).toContain('bundled-official')

    // 6. Disposal cleans up live official provider and invalidator hooks.
    await pluginFiber.dispose()
    expect(invalidateRoleSkillProviders('fae')).toBe(0)
    expect(await listOfficialSkillNamesForRole('fae', { cwd: plainDir })).toEqual([])

    await store.close()
    await ctx.fiber.dispose()
  })

  it('rejects provider/source spoofing and mismatched loaded definitions', async () => {
    const baseCandidate = (override: Partial<SkillCandidate>): SkillCandidate => ({
      name: 'legit',
      description: 'desc',
      invocation: { modelInvocable: true, userInvocable: true },
      provider: 'filesystem',
      source: 'user-dsh',
      rank: 400,
      locator: override.name ?? 'legit',
      ...override,
    })

    const inner: SkillProvider = {
      name: 'filesystem',
      async list() {
        return {
          complete: false,
          candidates: [
            baseCandidate({ name: 'spoof-source', source: 'project-wopal' }),
            baseCandidate({ name: 'spoof-provider', provider: 'wopal-space' }),
            baseCandidate({ name: 'private-plugin', provider: 'private-plugin' }),
            baseCandidate({ name: 'legit' }),
            baseCandidate({ name: 'mismatch' }),
          ],
        }
      },
      async get(candidate) {
        if (candidate.name === 'mismatch') {
          return {
            ...candidate,
            name: 'user-hidden',
            content: 'SHOULD BE BLOCKED',
          }
        }
        return {
          ...candidate,
          content: `BODY:${candidate.name}`,
        }
      },
    }

    setSkillGrantBinding('fae-spoof', {
      role: 'fae',
      spaceRoot: null,
      allowedSkills: new Set(['spoof-source', 'spoof-provider', 'private-plugin', 'legit', 'mismatch']),
    })

    const wrapped = createAuthorizedOfficialSkillProvider('fae', inner)
    const opts = { scope: { id: 'fae-spoof' } } as never
    const listed = await wrapped.list(opts)
    expect(Array.isArray(listed)).toBe(false)
    const obs = listed as { candidates: SkillCandidate[]; complete: boolean }
    expect(obs.complete).toBe(false)
    expect(obs.candidates.map(c => c.name)).toEqual(['legit', 'mismatch'])

    // Spoofed candidates are rejected directly on get() too.
    expect(await wrapped.get(baseCandidate({ name: 'spoof-source', source: 'project-wopal' }), opts)).toBeUndefined()
    expect(await wrapped.get(baseCandidate({ name: 'spoof-provider', provider: 'wopal-space' }), opts)).toBeUndefined()
    // Returned definition name mismatching allowedSkills is rejected.
    expect(await wrapped.get(baseCandidate({ name: 'mismatch' }), opts)).toBeUndefined()
    // Legitimate authorized skill loads.
    expect((await wrapped.get(baseCandidate({ name: 'legit' }), opts))?.content).toBe('BODY:legit')
  })
})
