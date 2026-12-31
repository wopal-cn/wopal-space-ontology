import { describe, expect, it } from "vitest"

import { classifyCompaction } from "./compaction-outcome.js"
import type { SessionMessage } from "../types.js"

type Info = NonNullable<SessionMessage["info"]>

function userMessage(id: string, parts: Array<{ type: string; text?: string }>): SessionMessage {
  return { id, info: { id, role: "user" } satisfies Info, parts }
}

function summaryMessage(
  id: string,
  parentID: string,
  options: { finish?: string; error?: unknown; text?: string } = {},
): SessionMessage {
  return {
    id,
    info: {
      id,
      role: "assistant",
      parentID,
      summary: true,
      ...(options.finish !== undefined ? { finish: options.finish } : {}),
      ...(options.error !== undefined ? { error: options.error } : {}),
    } satisfies Info,
    parts: [
      ...(options.text ? [{ type: "text", text: options.text }] : []),
      { type: "step-finish" },
    ],
  }
}

function compactionRequest(id: string): SessionMessage {
  return userMessage(id, [{ type: "compaction" }])
}

describe("classifyCompaction", () => {
  it("reports success when the summary finished without an error", () => {
    const outcome = classifyCompaction({
      idle: true,
      messages: [compactionRequest("msg_req"), summaryMessage("msg_sum", "msg_req", { finish: "stop", text: "## Goal\nDone" })],
    })

    expect(outcome).toEqual({ status: "succeeded", summary: "## Goal\nDone" })
  })

  it("reports failure when the summary ended with an error", () => {
    const outcome = classifyCompaction({
      idle: true,
      messages: [
        compactionRequest("msg_req"),
        summaryMessage("msg_sum", "msg_req", { finish: "error", error: { name: "ContextOverflowError" } }),
      ],
    })

    expect(outcome.status).toBe("failed")
    if (outcome.status === "failed") expect(outcome.reason).toContain("error")
  })

  it("reports failure when a compaction request was never answered and the session is idle", () => {
    const outcome = classifyCompaction({
      idle: true,
      messages: [userMessage("msg_user", [{ type: "text", text: "hello" }]), compactionRequest("msg_req")],
    })

    expect(outcome.status).toBe("failed")
    if (outcome.status === "failed") expect(outcome.reason).toContain("no summary")
  })

  it("reports success using only the newest compaction exchange", () => {
    const outcome = classifyCompaction({
      idle: true,
      messages: [
        compactionRequest("msg_req_old"),
        summaryMessage("msg_sum_old", "msg_req_old", { finish: "stop", text: "old" }),
        userMessage("msg_user", [{ type: "text", text: "continue" }]),
        compactionRequest("msg_req_new"),
        summaryMessage("msg_sum_new", "msg_req_new", { finish: "stop", text: "new" }),
      ],
    })

    expect(outcome).toEqual({ status: "succeeded", summary: "new" })
  })

  it("reports running while the compaction request is still unanswered and the session is busy", () => {
    const outcome = classifyCompaction({
      idle: false,
      messages: [compactionRequest("msg_req")],
    })

    expect(outcome).toEqual({ status: "running" })
  })

  it("reports running when the summary is still streaming and the session is busy", () => {
    const outcome = classifyCompaction({
      idle: false,
      messages: [compactionRequest("msg_req"), summaryMessage("msg_sum", "msg_req", { text: "partial" })],
    })

    expect(outcome).toEqual({ status: "running" })
  })

  it("reports failure when the summary stopped streaming and the session went idle", () => {
    const outcome = classifyCompaction({
      idle: true,
      messages: [compactionRequest("msg_req"), summaryMessage("msg_sum", "msg_req", { text: "partial" })],
    })

    expect(outcome.status).toBe("failed")
    if (outcome.status === "failed") expect(outcome.reason).toContain("before finishing")
  })

  it("reports an unknown outcome when there is no message evidence", () => {
    const outcome = classifyCompaction({ idle: null, messages: null })

    expect(outcome).toEqual({ status: "unknown" })
  })

  it("reports an unknown outcome when a request exists but idleness cannot be read", () => {
    const outcome = classifyCompaction({ idle: null, messages: [compactionRequest("msg_req")] })

    expect(outcome).toEqual({ status: "unknown" })
  })

  it("reports failure when no compaction request is recorded and the session is idle", () => {
    const outcome = classifyCompaction({
      idle: true,
      messages: [userMessage("msg_user", [{ type: "text", text: "hello" }])],
    })

    expect(outcome.status).toBe("failed")
    if (outcome.status === "failed") expect(outcome.reason).toContain("not recorded")
  })

  it("reports running when no compaction request is recorded yet and the session is busy", () => {
    const outcome = classifyCompaction({ idle: false, messages: [] })

    expect(outcome).toEqual({ status: "running" })
  })
})
