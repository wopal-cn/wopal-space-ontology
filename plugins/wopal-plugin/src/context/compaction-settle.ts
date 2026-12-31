/**
 * Compaction Settlement
 *
 * Turns a finished compaction request into a settled session state. The request
 * returning proves the runtime attempt ended, not that a summary was produced,
 * so the decision comes from the session's own facts instead of the request.
 *
 * Used by both compaction entry points: the immediate child-session request and
 * the deferred main-session request fired on idle.
 */

import type { OpenCodeClient, SessionMessage } from "../types.js"
import type { SessionStore } from "../session-store.js"
import type { LoggerInstance } from "../logger.js"
import { formatSessionID } from "../logger.js"
import { classifyCompaction, type CompactionOutcome } from "./compaction-outcome.js"

export interface CompactionSettleContext {
  client: OpenCodeClient
  sessionStore: SessionStore
  logger: LoggerInstance
}

const RECENT_MESSAGE_LIMIT = 12

async function readRecentMessages(
  client: OpenCodeClient,
  sessionID: string,
): Promise<SessionMessage[] | null> {
  if (typeof client.session?.messages !== "function") return null
  try {
    const result = (await client.session.messages({
      path: { id: sessionID },
      query: { limit: RECENT_MESSAGE_LIMIT },
    })) as { data?: SessionMessage[] } | undefined
    return result?.data ?? null
  } catch {
    return null
  }
}

async function readIdle(client: OpenCodeClient, sessionID: string): Promise<boolean | null> {
  if (typeof client.session?.status !== "function") return null
  try {
    const result = (await client.session.status()) as
      | { data?: Record<string, { type?: string }> }
      | Record<string, { type?: string }>
      | undefined
    const statusMap = (result as { data?: Record<string, { type?: string }> })?.data ?? result
    if (!statusMap || typeof statusMap !== "object") return null
    // The runtime drops idle entries from the map, so absence means no active run.
    const status = (statusMap as Record<string, { type?: string }>)[sessionID]
    return status === undefined ? true : status.type === "idle"
  } catch {
    return null
  }
}

function clearCompactionMarker(sessionStore: SessionStore, sessionID: string): void {
  sessionStore.upsert(sessionID, (state) => {
    state.isCompacting = false
    delete state.compactingSince
    delete state.compactingTrigger
  })
}

/**
 * Settle a compaction request that has already returned.
 *
 * Returns the outcome. On anything but a confirmed success the marker is
 * cleared so a later request can start instead of being refused forever.
 */
export async function settleCompaction(
  ctx: CompactionSettleContext,
  sessionID: string,
  isTask: boolean,
): Promise<CompactionOutcome> {
  const [messages, idle] = await Promise.all([
    readRecentMessages(ctx.client, sessionID),
    readIdle(ctx.client, sessionID),
  ])
  const outcome = classifyCompaction({ idle, messages })

  // Clear the marker only on positive evidence that this attempt ended. Keeping
  // it while the runtime is busy or its state is unreadable avoids starting a
  // second compaction on top of a running one.
  if (outcome.status === "running" || outcome.status === "unknown") {
    ctx.logger.debug(
      { session_id: formatSessionID(sessionID, isTask), outcome: outcome.status },
      "Compaction outcome not settled",
    )
    return outcome
  }

  if (outcome.status === "succeeded" && outcome.summary) {
    // Cache the summary the runtime produced; the recovery path consumes it.
    ctx.sessionStore.setCompactionSummary(sessionID, outcome.summary)
  }

  clearCompactionMarker(ctx.sessionStore, sessionID)
  if (outcome.status === "succeeded") {
    ctx.logger.debug(
      { session_id: formatSessionID(sessionID, isTask), has_summary: outcome.summary !== null },
      "Compaction settled",
    )
    return outcome
  }

  ctx.logger.info({ session_id: formatSessionID(sessionID, isTask), reason: outcome.reason }, "Compaction did not complete")
  return outcome
}

/**
 * Human-readable explanation for a settled compaction that did not succeed.
 */
export function describeCompactionFailure(outcome: CompactionOutcome): string {
  if (outcome.status !== "failed") return ""
  return outcome.reason
}
