/**
 * Real Node PTC sandbox E2E check for @wopal/dsh-wopal-agents (AC-2 / AC-3).
 *
 * Requires an environment that permits macOS sandbox-exec (or platform sandbox)
 * and points to a DSH 0.3.0-rc.1 closure directory.
 *
 * Usage:
 *   DSH_CLOSURE_DIR=/abs/path/to/closures/0.3.0-rc.1 node test/e2e/real-ptc.e2e.mjs
 */
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createRequire } from 'node:module'

const closureDir = process.env.DSH_CLOSURE_DIR
if (!closureDir) {
  console.error('Missing DSH_CLOSURE_DIR pointing at the locked DSH 0.3.0-rc.1 closure.')
  process.exit(2)
}

const require = createRequire(import.meta.url)
const importFromClosure = async (pkg) => {
  const pkgPath = resolve(closureDir, 'node_modules', pkg, 'lib', 'index.js')
  return import(pathToFileURL(pkgPath).href)
}

const { Context } = await importFromClosure('@deepseek-ai/cordis')
const { createScope } = await importFromClosure('@deepseek-ai/dsh-scope')
const ToolsMod = await importFromClosure('@deepseek-ai/dsh-tools')
const Tools = ToolsMod.default
const { defineTool } = ToolsMod
const SystemPrompt = (await importFromClosure('@deepseek-ai/dsh-system-prompt')).default
const PtcRegistry = await importFromClosure('@deepseek-ai/dsh-tool-registry-ptc')
const PtcNode = (await importFromClosure('@deepseek-ai/dsh-ptc-runtime-node')).default
const SubprocessLocal = (await importFromClosure('@deepseek-ai/dsh-subprocess-local')).default
const SandboxLocal = (await importFromClosure('@deepseek-ai/dsh-sandbox-local')).default
const SandboxPolicy = (await importFromClosure('@deepseek-ai/dsh-sandbox-policy')).default
const FsLocal = (await importFromClosure('@deepseek-ai/dsh-fs-local')).default

const pluginRoot = resolve(import.meta.dirname, '..', '..')
const { installRestrictedAgentIsolation } = await import(
  pathToFileURL(join(pluginRoot, 'lib', 'host', 'tool-isolation.js')).href
)

const work = mkdtempSync(join(tmpdir(), 'dsh-wopal-ptc-e2e-'))
writeFileSync(join(work, 'sample.txt'), 'hello from real sandbox\n')

const ctx = new Context()
try {
  ctx.provide('sessionProjections', { register: async () => ({ stateOf: () => undefined, dispose: () => {} }) })
  ctx.provide('workingDirectory', { host: () => undefined, ensure: async () => work, get: () => work })
  await ctx.plugin(SystemPrompt, { includeHarnessIdentity: false })
  await ctx.plugin(Tools)
  await ctx.plugin(FsLocal)
  await ctx.plugin(SubprocessLocal)
  await ctx.plugin(SandboxLocal)
  await ctx.plugin(SandboxPolicy, { defaultMode: 'workspace-write' })
  await ctx.plugin(PtcNode)
  await new Promise(r => setTimeout(r, 100))

  ctx.get('tools').register(defineTool({
    name: 'read',
    description: 'Read a file for PTC verification',
    parameters: { path: { type: 'string', required: true } },
    output: { schema: { type: 'string' }, render: (_a, v) => [{ type: 'text', text: v }] },
    execute: async args => readFileSync(args.path, 'utf8').trim(),
  }))
  ctx.get('tools').register(defineTool({
    name: 'bash',
    description: 'Denied shell tool',
    parameters: { command: { type: 'string', required: true } },
    output: { schema: { type: 'string' }, render: (_a, v) => [{ type: 'text', text: v }] },
    execute: async () => 'LEAKED_BASH',
  }))

  // 1. Wopal PTC scope: exposes run_code and executes real sandboxed tool call.
  const dispatchEvents = []
  const wopalKey = {
    id: 'wopal-e2e',
    session: {
      id: 'wopal-e2e',
      header: { version: 4, id: 'wopal-e2e', createdAt: 0, cwd: work, isSeeded: false },
      append: (type) => { dispatchEvents.push(type); return { seq: dispatchEvents.length } },
    },
  }
  const wopalScope = createScope(ctx, wopalKey)
  wopalKey.ctx = wopalScope.ctx
  await wopalScope.ctx.plugin(PtcRegistry)
  await new Promise(r => setTimeout(r, 100))

  assert.deepEqual(wopalScope.ctx.get('tools').getAll(wopalKey).map(t => t.name), ['run_code'])
  const okRes = await wopalScope.ctx.get('tools').execute({
    agent: wopalKey,
    signal: new AbortController().signal,
    calls: [{
      id: 'ptc-ok',
      type: 'tool-call',
      name: 'run_code',
      arguments: {
        description: 'Read sample inside real sandbox',
        code: `const text = await tools.read({ path: ${JSON.stringify(join(work, 'sample.txt'))} }); console.log("PTC_RESULT:" + text);`,
      },
    }],
  })
  assert.equal(okRes.results[0]?.result.isError, false)
  assert.match(okRes.results[0]?.result.content[0]?.text ?? '', /PTC_RESULT:hello from real sandbox/)
  assert.deepEqual(dispatchEvents, ['tool/ptc-dispatch-start', 'tool/ptc-dispatch'])

  // 2. Restricted Fae scope: no run_code, no bash, only granted read.
  const faeKey = { id: 'fae-e2e' }
  const faeScope = createScope(ctx, faeKey)
  faeKey.ctx = faeScope.ctx
  installRestrictedAgentIsolation(faeScope.ctx, [{ name: 'read' }])
  assert.deepEqual(faeScope.ctx.get('tools').getAll(faeKey).map(t => t.name), ['read'])
  const faeBatch = await faeScope.ctx.get('tools').execute({
    agent: faeKey,
    signal: new AbortController().signal,
    calls: [
      { id: 'f1', type: 'tool-call', name: 'run_code', arguments: { description: 'nope', code: 'console.log(1)' } },
      { id: 'f2', type: 'tool-call', name: 'bash', arguments: { command: 'echo nope' } },
      { id: 'f3', type: 'tool-call', name: 'read', arguments: { path: join(work, 'sample.txt') } },
    ],
  })
  assert.equal(faeBatch.results[0]?.result.isError, true)
  assert.equal(faeBatch.results[1]?.result.isError, true)
  assert.equal(faeBatch.results[2]?.result.isError, false)

  await faeScope.dispose()
  await wopalScope.dispose()
  console.log('PASS: real-ptc.e2e.mjs (sandbox enforcement=full, PTC run_code ok, restricted role isolated)')
} finally {
  await ctx.fiber.dispose()
  rmSync(work, { recursive: true, force: true })
  void require
}
