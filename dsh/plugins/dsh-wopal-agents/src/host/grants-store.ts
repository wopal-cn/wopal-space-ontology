/**
 * Durable grant storage domain (`wopal_agent_grants`, schema version 1).
 *
 * Uses @deepseek-ai/dsh-storage-domain with `per-record` layout keyed by childId.
 * Records stay durable across agent disposal, turn end, and compaction.
 * Updates run through KvTable.update() so concurrent skill appends never lose writes.
 */
import { z } from 'zod'
import {
  defineDomain,
  domainTable,
  type Domain,
  type DomainFacility,
  type KvTable,
} from '@deepseek-ai/dsh-storage-domain'
import { GRANTS_DOMAIN_NAME, GRANTS_SCHEMA_VERSION } from '../shared/contract.js'

export const FrozenToolGrantSchema = z.object({
  name: z.string().min(1),
  providerId: z.string().min(1).optional(),
})

export const OnDemandMcpGrantSchema = z.object({
  serverName: z.string().min(1),
  loaderName: z.string().min(1),
  rawToolName: z.string().min(1),
  publicName: z.string().min(1),
})

export const GrantStateSchema = z.enum(['preparing', 'active', 'failed'])

export const AgentGrantRecordSchema = z.object({
  role: z.enum(['fae', 'rook']),
  parentId: z.string().min(1),
  rootId: z.string().min(1),
  spaceRoot: z.string().min(1).nullable(),
  tools: z.array(FrozenToolGrantSchema),
  onDemandMcp: z.array(OnDemandMcpGrantSchema).optional(),
  baseSkills: z.array(z.string().min(1)),
  initialSkills: z.array(z.string().min(1)),
  additionalSkills: z.array(z.string().min(1)),
  state: GrantStateSchema,
  error: z.string().optional(),
})

export type FrozenToolGrant = z.infer<typeof FrozenToolGrantSchema>
export type OnDemandMcpGrant = z.infer<typeof OnDemandMcpGrantSchema>
export type GrantState = z.infer<typeof GrantStateSchema>
export type AgentGrantRecord = z.infer<typeof AgentGrantRecordSchema>

export const GRANTS_DOMAIN_SPEC = defineDomain({
  name: GRANTS_DOMAIN_NAME,
  version: GRANTS_SCHEMA_VERSION,
  layout: 'per-record',
  tables: {
    grants: domainTable<string, AgentGrantRecord>(AgentGrantRecordSchema),
  },
})

export type GrantsDomain = Domain<typeof GRANTS_DOMAIN_SPEC>

export interface AppendSkillsOutcome {
  readonly record: AgentGrantRecord
  readonly added: string[]
  readonly alreadyPresent: string[]
}

/** Return the deduplicated effective skill allowlist for a grant record. */
export function effectiveSkillsOfGrant(record: AgentGrantRecord): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const name of [...record.baseSkills, ...record.initialSkills, ...record.additionalSkills]) {
    if (!seen.has(name)) {
      seen.add(name)
      out.push(name)
    }
  }
  return out
}

export class GrantStoreError extends Error {
  constructor(
    readonly code:
      | 'GRANT_ALREADY_EXISTS'
      | 'GRANT_NOT_FOUND'
      | 'GRANT_INVALID_STATE'
      | 'GRANT_STORE_CLOSED',
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options)
    this.name = 'GrantStoreError'
  }
}

export class WopalAgentGrantsStore {
  private domain: GrantsDomain | undefined
  private table: KvTable<string, AgentGrantRecord> | undefined

  constructor(private readonly facility: DomainFacility) {}

  async open(): Promise<void> {
    if (this.domain && this.table) return
    const existing = this.facility.get(GRANTS_DOMAIN_NAME) as GrantsDomain | undefined
    this.domain = existing ?? await this.facility.open(GRANTS_DOMAIN_SPEC)
    this.table = this.domain.table('grants')
  }

  async close(): Promise<void> {
    const domain = this.domain
    this.domain = undefined
    this.table = undefined
    if (domain) {
      await domain.close()
    }
  }

  private requireTable(): KvTable<string, AgentGrantRecord> {
    if (!this.table) {
      throw new GrantStoreError('GRANT_STORE_CLOSED', 'wopal_agent_grants domain is not open.')
    }
    return this.table
  }

  get(childId: string): AgentGrantRecord | undefined {
    return this.requireTable().get(childId)
  }

  list(): Array<[string, AgentGrantRecord]> {
    return [...this.requireTable().entries()]
  }

  /** Persist a new `preparing` record before calling startActivation. Refuses reusing any existing childId. */
  async createPreparing(childId: string, record: Omit<AgentGrantRecord, 'state' | 'error'>): Promise<AgentGrantRecord> {
    const table = this.requireTable()
    if (table.get(childId) !== undefined) {
      throw new GrantStoreError(
        'GRANT_ALREADY_EXISTS',
        `Grant record already exists for childId "${childId}"; failed or prior IDs cannot be reused.`,
      )
    }
    const stored: AgentGrantRecord = {
      ...record,
      tools: record.tools.map(t => (t.providerId ? { name: t.name, providerId: t.providerId } : { name: t.name })),
      ...(record.onDemandMcp && record.onDemandMcp.length > 0
        ? {
            onDemandMcp: record.onDemandMcp.map(item => ({
              serverName: item.serverName,
              loaderName: item.loaderName,
              rawToolName: item.rawToolName,
              publicName: item.publicName,
            })),
          }
        : {}),
      baseSkills: [...record.baseSkills],
      initialSkills: [...record.initialSkills],
      additionalSkills: [...record.additionalSkills],
      state: 'preparing',
    }
    await table.put(childId, stored)
    return stored
  }

  /** Promote a `preparing` record to `active` once agent/created isolation succeeds. */
  async activate(childId: string, expectedRole: 'fae' | 'rook'): Promise<AgentGrantRecord> {
    const table = this.requireTable()
    return table.update(childId, (current) => {
      if (current.role !== expectedRole) {
        throw new GrantStoreError(
          'GRANT_INVALID_STATE',
          `Grant role mismatch for "${childId}": expected "${expectedRole}", found "${current.role}".`,
        )
      }
      if (current.state !== 'preparing') {
        throw new GrantStoreError(
          'GRANT_INVALID_STATE',
          `Cannot activate grant "${childId}" from state "${current.state}".`,
        )
      }
      return {
        ...current,
        state: 'active',
        error: undefined,
      }
    })
  }

  /** Mark a `preparing` record as `failed` so it can never be reused or auto-authorized on resume. */
  async markFailed(childId: string, reason: string): Promise<void> {
    const table = this.requireTable()
    if (table.get(childId) === undefined) return
    await table.update(childId, current => ({
      ...current,
      state: 'failed',
      error: reason,
    }))
  }

  /** Delete an uncreated record if spawn failed before any session existed. */
  async deleteUncreated(childId: string): Promise<boolean> {
    return this.requireTable().delete(childId)
  }

  /**
   * Append skills atomically (single-key serialized update in StorageDomain)
   * without losing concurrent appends. Only active records accept appends.
   */
  async appendSkills(childId: string, skills: readonly string[]): Promise<AppendSkillsOutcome> {
    const table = this.requireTable()
    if (table.get(childId) === undefined) {
      throw new GrantStoreError('GRANT_NOT_FOUND', `No grant record found for childId "${childId}".`)
    }
    let added: string[] = []
    let alreadyPresent: string[] = []
    const record = await table.update(childId, (current) => {
      if (current.state !== 'active') {
        throw new GrantStoreError(
          'GRANT_INVALID_STATE',
          `Cannot append skills to "${childId}" in state "${current.state}".`,
        )
      }
      const existing = new Set([
        ...current.baseSkills,
        ...current.initialSkills,
        ...current.additionalSkills,
      ])
      const nextAdded: string[] = []
      const nextAlready: string[] = []
      const nextAdditional = [...current.additionalSkills]
      for (const skill of skills) {
        if (existing.has(skill)) {
          nextAlready.push(skill)
        } else {
          existing.add(skill)
          nextAdded.push(skill)
          nextAdditional.push(skill)
        }
      }
      added = nextAdded
      alreadyPresent = nextAlready
      return {
        ...current,
        additionalSkills: nextAdditional,
      }
    })
    return { record, added, alreadyPresent }
  }
}
