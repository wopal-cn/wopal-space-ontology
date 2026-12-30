/**
 * Durable grant storage domain (`wopal_agent_grants`, schema version 1).
 *
 * Uses @deepseek-ai/dsh-storage-domain with `per-record` layout keyed by childId.
 * Records stay durable across agent disposal, turn end, and compaction.
 * Updates run through KvTable.update() so concurrent skill appends never lose writes.
 */
import { z } from 'zod';
import { type Domain, type DomainFacility } from '@deepseek-ai/dsh-storage-domain';
export declare const FrozenToolGrantSchema: z.ZodObject<{
    name: z.ZodString;
    providerId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const OnDemandMcpGrantSchema: z.ZodObject<{
    serverName: z.ZodString;
    loaderName: z.ZodString;
    rawToolName: z.ZodString;
    publicName: z.ZodString;
}, z.core.$strip>;
export declare const GrantStateSchema: z.ZodEnum<{
    preparing: "preparing";
    active: "active";
    failed: "failed";
}>;
export declare const AgentGrantRecordSchema: z.ZodObject<{
    role: z.ZodEnum<{
        fae: "fae";
        rook: "rook";
    }>;
    parentId: z.ZodString;
    rootId: z.ZodString;
    spaceRoot: z.ZodNullable<z.ZodString>;
    tools: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        providerId: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    onDemandMcp: z.ZodOptional<z.ZodArray<z.ZodObject<{
        serverName: z.ZodString;
        loaderName: z.ZodString;
        rawToolName: z.ZodString;
        publicName: z.ZodString;
    }, z.core.$strip>>>;
    baseSkills: z.ZodArray<z.ZodString>;
    initialSkills: z.ZodArray<z.ZodString>;
    additionalSkills: z.ZodArray<z.ZodString>;
    state: z.ZodEnum<{
        preparing: "preparing";
        active: "active";
        failed: "failed";
    }>;
    error: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type FrozenToolGrant = z.infer<typeof FrozenToolGrantSchema>;
export type OnDemandMcpGrant = z.infer<typeof OnDemandMcpGrantSchema>;
export type GrantState = z.infer<typeof GrantStateSchema>;
export type AgentGrantRecord = z.infer<typeof AgentGrantRecordSchema>;
export declare const GRANTS_DOMAIN_SPEC: {
    name: string;
    version: number;
    layout: "per-record";
    tables: {
        grants: import("@deepseek-ai/dsh-storage-domain").DomainTableSpec<string, {
            role: "fae" | "rook";
            parentId: string;
            rootId: string;
            spaceRoot: string | null;
            tools: {
                name: string;
                providerId?: string | undefined;
            }[];
            baseSkills: string[];
            initialSkills: string[];
            additionalSkills: string[];
            state: "preparing" | "active" | "failed";
            onDemandMcp?: {
                serverName: string;
                loaderName: string;
                rawToolName: string;
                publicName: string;
            }[] | undefined;
            error?: string | undefined;
        }>;
    };
};
export type GrantsDomain = Domain<typeof GRANTS_DOMAIN_SPEC>;
export interface AppendSkillsOutcome {
    readonly record: AgentGrantRecord;
    readonly added: string[];
    readonly alreadyPresent: string[];
}
/** Return the deduplicated effective skill allowlist for a grant record. */
export declare function effectiveSkillsOfGrant(record: AgentGrantRecord): string[];
export declare class GrantStoreError extends Error {
    readonly code: 'GRANT_ALREADY_EXISTS' | 'GRANT_NOT_FOUND' | 'GRANT_INVALID_STATE' | 'GRANT_STORE_CLOSED';
    constructor(code: 'GRANT_ALREADY_EXISTS' | 'GRANT_NOT_FOUND' | 'GRANT_INVALID_STATE' | 'GRANT_STORE_CLOSED', message: string, options?: {
        cause?: unknown;
    });
}
export declare class WopalAgentGrantsStore {
    private readonly facility;
    private domain;
    private table;
    constructor(facility: DomainFacility);
    open(): Promise<void>;
    close(): Promise<void>;
    private requireTable;
    get(childId: string): AgentGrantRecord | undefined;
    list(): Array<[string, AgentGrantRecord]>;
    /** Persist a new `preparing` record before calling startActivation. Refuses reusing any existing childId. */
    createPreparing(childId: string, record: Omit<AgentGrantRecord, 'state' | 'error'>): Promise<AgentGrantRecord>;
    /** Promote a `preparing` record to `active` once agent/created isolation succeeds. */
    activate(childId: string, expectedRole: 'fae' | 'rook'): Promise<AgentGrantRecord>;
    /** Mark a `preparing` record as `failed` so it can never be reused or auto-authorized on resume. */
    markFailed(childId: string, reason: string): Promise<void>;
    /** Delete an uncreated record if spawn failed before any session existed. */
    deleteUncreated(childId: string): Promise<boolean>;
    /**
     * Append skills atomically (single-key serialized update in StorageDomain)
     * without losing concurrent appends. Only active records accept appends.
     */
    appendSkills(childId: string, skills: readonly string[]): Promise<AppendSkillsOutcome>;
}
