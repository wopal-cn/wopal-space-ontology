/**
 * Compaction Outcome
 *
 * A compaction request returning does not prove the summary succeeded. The
 * Runtime publishes `session.compacted` only when a summary is actually produced;
 * interrupting the run, overflowing the context, or failing the summary returns
 * normally without that event. This module reads the session's own facts — the
 * newest compaction exchange in history and the run state — and decides what the
 * finished request really achieved.
 *
 * Pure by design: callers supply the observations, so the decision is testable
 * without a runtime.
 */

import type { SessionMessage } from "../types.js"

export type CompactionOutcome =
  | { status: "succeeded"; summary: string | null }
  | { status: "failed"; reason: string }
  | { status: "running" }
  | { status: "unknown" }

export interface CompactionEvidence {
  /** Whether the session has no active run; `null` when the state could not be read. */
  idle: boolean | null
  /** Recent messages, newest last; `null` when they could not be read. */
  messages: SessionMessage[] | null
}

type MessageInfo = NonNullable<SessionMessage["info"]> & {
  summary?: boolean
  error?: unknown
  parentID?: string
}

function infoOf(message: SessionMessage): MessageInfo | undefined {
  return message.info as MessageInfo | undefined
}

function isCompactionRequest(message: SessionMessage): boolean {
  return (message.parts ?? []).some((part) => part.type === "compaction")
}

function summaryText(message: SessionMessage): string {
  return (message.parts ?? [])
    .filter((part) => part.type === "text")
    .map((part) => part.text?.trim() ?? "")
    .filter(Boolean)
    .join("\n\n")
    .trim()
}

/**
 * Index of the newest compaction request, or -1 when history holds none.
 */
function newestRequestIndex(messages: SessionMessage[]): number {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (infoOf(messages[index])?.role === "user" && isCompactionRequest(messages[index])) return index
  }
  return -1
}

/**
 * The summary message answering this request, or undefined when none exists.
 */
function findSummary(messages: SessionMessage[], requestIndex: number): SessionMessage | undefined {
  const requestID = messages[requestIndex].id ?? infoOf(messages[requestIndex])?.id
  for (let index = messages.length - 1; index > requestIndex; index -= 1) {
    const info = infoOf(messages[index])
    if (info?.role !== "assistant" || info.summary !== true) continue
    if (requestID && info.parentID && info.parentID !== requestID) continue
    return messages[index]
  }
  return undefined
}

function unresolved(reason: string, idle: boolean | null): CompactionOutcome {
  if (idle === true) return { status: "failed", reason }
  if (idle === false) return { status: "running" }
  return { status: "unknown" }
}

export function classifyCompaction(evidence: CompactionEvidence): CompactionOutcome {
  const { idle, messages } = evidence
  if (messages === null) return { status: "unknown" }

  const requestIndex = newestRequestIndex(messages)
  if (requestIndex === -1) {
    return unresolved("compaction request not recorded in session history", idle)
  }

  const summary = findSummary(messages, requestIndex)
  if (!summary) return unresolved("compaction returned no summary", idle)

  const info = infoOf(summary)
  if (info?.error) return { status: "failed", reason: "compaction ended with an error" }
  if (!info?.finish) return unresolved("compaction stopped before finishing", idle)

  return { status: "succeeded", summary: summaryText(summary) || null }
}
