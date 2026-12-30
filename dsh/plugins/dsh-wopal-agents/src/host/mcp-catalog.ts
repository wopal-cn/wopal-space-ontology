/**
 * On-demand MCP tool catalog and raw/public name mapping.
 *
 * Never recovers a raw tool name by stripping the `mcp__<server>__` prefix:
 * the official `publicToolName` normalizes characters/truncates and appends a
 * hash, so a public name cannot be inverted in general. Instead, read each
 * active loader's own published catalog (its public `guidance.text`) plus any
 * live manager-probed tool names, and compute each candidate's public name
 * FORWARD via the official `publicToolName` from `@deepseek-ai/dsh-mcp-client`.
 */
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import type { ScopeKey } from '@deepseek-ai/dsh-scope'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'

export type PublicToolNameFn = (serverName: string, rawName: string) => string

const LOADER_NAME_PATTERN = /^mcp__([A-Za-z0-9_-]{1,32})__load_tools$/
const LOSSLESS_NAME_PATTERN = /^[A-Za-z0-9_-]+$/
const MAX_PUBLIC_NAME_LENGTH = 64

let cachedPublicToolName: PublicToolNameFn | undefined

/**
 * Load the official `publicToolName` from the installed `@deepseek-ai/dsh-mcp-client`
 * compiled artifact (`lib/types/tools.js`), bypassing raw-TS exports that Node
 * refuses to strip types from inside `node_modules`.
 */
function officialPublicToolName(): PublicToolNameFn | undefined {
  if (cachedPublicToolName) return cachedPublicToolName
  try {
    const require = createRequire(import.meta.url)
    const pkgJson = require.resolve('@deepseek-ai/dsh-mcp-client/package.json')
    const mod = require(join(dirname(pkgJson), 'lib', 'types', 'tools.js')) as {
      publicToolName?: PublicToolNameFn
    }
    if (typeof mod.publicToolName === 'function') {
      cachedPublicToolName = mod.publicToolName
      return cachedPublicToolName
    }
  } catch {
    // Fall back to lossless-only matching when the official package is unavailable.
  }
  return undefined
}

/**
 * Forward compute public name; when official helper is unavailable, only
 * lossless (non-truncating, already-normalized) names are resolvable.
 */
export function computeMcpPublicName(serverName: string, rawName: string): string | undefined {
  const official = officialPublicToolName()
  if (official) return official(serverName, rawName)
  const joined = `mcp__${serverName}__${rawName}`
  if (LOSSLESS_NAME_PATTERN.test(rawName) && joined.length <= MAX_PUBLIC_NAME_LENGTH) {
    return joined
  }
  return undefined
}

export interface OnDemandServerCatalog {
  readonly serverName: string
  readonly loaderName: string
  /** Public tool name → exact server raw tool name (forward-verified). */
  readonly rawByPublicName: Map<string, string>
}

/** Extract candidate raw tool names from the loader's published catalog guidance text. */
function catalogRawNamesFromLoader(loader: ToolDefinition | undefined, serverName: string): string[] {
  const guidance = loader?.guidance
  if (!guidance) return []
  let text: string
  try {
    text = typeof guidance.text === 'function' ? guidance.text([]) : guidance.text
  } catch {
    return []
  }
  if (!text) return []
  const names = new Set<string>()
  for (const line of text.split('\n')) {
    if (!line.startsWith('- ')) continue
    const body = line.slice(2)
    // Official catalog lines are `- <rawName>` or `- <rawName>: <summary>`.
    // Try every ': ' split point (in case a raw name contains ': ') and keep
    // candidates whose forward public-name computation matches.
    for (const sep of separatorIndices(body)) {
      const candidate = sep === -1 ? body : body.slice(0, sep)
      if (!candidate) continue
      const publicName = computeMcpPublicName(serverName, candidate)
      if (!publicName || publicName === loader.name) continue
      if (line === `- ${candidate}` || line.startsWith(`- ${candidate}: `)) {
        names.add(candidate)
      }
    }
  }
  return [...names]
}

function separatorIndices(body: string): number[] {
  const out = [-1]
  for (let i = 0; i < body.length - 1; i++) {
    if (body[i] === ':' && body[i + 1] === ' ') out.push(i)
  }
  return out
}

function findOnDemandLoaders(
  ctx: Context,
  scope?: ScopeKey,
): Map<string, { loaderName: string; definition: ToolDefinition }> {
  const loaders = new Map<string, { loaderName: string; definition: ToolDefinition }>()
  const tools = ctx.get('tools')
  if (!tools) return loaders
  for (const def of tools.getAll(scope)) {
    const match = LOADER_NAME_PATTERN.exec(def.name)
    if (match?.[1]) {
      loaders.set(match[1], { loaderName: def.name, definition: def })
    }
  }
  return loaders
}

/**
 * Build exact `publicName -> rawToolName` mappings for every on-demand MCP
 * server whose loader is visible in `scope`. Only forward-verified mappings
 * are admitted, so a lossy public name is never mistaken for a raw name.
 */
export function buildOnDemandMcpCatalog(
  ctx: Context,
  scope?: ScopeKey,
  extraRawNames?: ReadonlyMap<string, readonly string[]>,
): Map<string, OnDemandServerCatalog> {
  const result = new Map<string, OnDemandServerCatalog>()
  const loaders = findOnDemandLoaders(ctx, scope)
  for (const [serverName, { loaderName, definition }] of loaders) {
    const raws = new Set<string>([
      ...catalogRawNamesFromLoader(definition, serverName),
      ...(extraRawNames?.get(serverName) ?? []),
    ])
    const rawByPublicName = new Map<string, string>()
    for (const rawName of raws) {
      const publicName = computeMcpPublicName(serverName, rawName)
      // Official syncTools refuses to offer a tool named like its own loader.
      if (!publicName || publicName === loaderName) continue
      rawByPublicName.set(publicName, rawName)
    }
    result.set(serverName, { serverName, loaderName, rawByPublicName })
  }
  return result
}

/**
 * Best-effort live probe of on-demand servers via `ctx.mcpManager.probeFromClient`
 * (bounded by a short timeout per server; failures return no extra names).
 * Used only when an active loader's own catalog yielded no raw names.
 */
export async function probeOnDemandMcpRawNames(
  ctx: Context,
  scope?: ScopeKey,
  catalog?: Map<string, OnDemandServerCatalog>,
): Promise<Map<string, readonly string[]>> {
  const extra = new Map<string, readonly string[]>()
  const mcpManager = ctx.get('mcpManager') as
    | {
      list?: () => Array<{ name: string }>
      probeFromClient?: (name: string, signal: AbortSignal) => Promise<{ ok: boolean; toolNames?: string[] }>
    }
    | undefined
  if (!mcpManager?.probeFromClient) return extra

  const currentCatalog = catalog ?? buildOnDemandMcpCatalog(ctx, scope)
  const managedNames = new Set<string>()
  try {
    for (const item of mcpManager.list?.() ?? []) managedNames.add(item.name)
  } catch {
    // Ignore manager listing errors; loader names remain the discovery source.
  }

  await Promise.all(
    [...currentCatalog.entries()].map(async ([serverName, entry]) => {
      if (entry.rawByPublicName.size > 0 || !managedNames.has(serverName)) return
      try {
        const res = await mcpManager.probeFromClient!(serverName, AbortSignal.timeout(3000))
        if (res.ok && Array.isArray(res.toolNames)) {
          extra.set(serverName, res.toolNames)
        }
      } catch {
        // Probe failures are non-fatal: optional baseline tools stay optional.
      }
    }),
  )
  return extra
}
