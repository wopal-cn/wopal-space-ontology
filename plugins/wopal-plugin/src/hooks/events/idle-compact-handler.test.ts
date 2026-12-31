import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import {
  handleSessionCompacted,
  handleSessionIdle,
  type IdleCompactHandlerContext,
} from "./idle-compact-handler.js"
import { SessionStore } from "../../session-store.js"
import type { LoggerInstance } from "../../logger.js"
import type { SimpleTaskManager } from "../../tasks/simple-task-manager.js"
import type { WopalTask } from "../../types.js"
import {
  clearSessionContext,
} from "../../context/session-context.js"

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------

const { mockCompleteJson } = vi.hoisted(() => ({
  mockCompleteJson: vi.fn().mockResolvedValue({ title: "Generated Session Title" }),
}))

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createMockLogger(): LoggerInstance {
  return {
    trace: vi.fn(),
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    fatal: vi.fn(),
  }
}

function createMockContext(overrides?: {
  sessionStore?: SessionStore
  taskManager?: Partial<SimpleTaskManager>
  promptAsync?: ReturnType<typeof vi.fn>
  updateSessionTitle?: ReturnType<typeof vi.fn>
  contextEnabled?: boolean
}): {
  ctx: IdleCompactHandlerContext
  sessionStore: SessionStore
  promptAsync: ReturnType<typeof vi.fn>
  updateSessionTitle: ReturnType<typeof vi.fn>
} {
  const sessionStore = overrides?.sessionStore ?? new SessionStore({ max: 100 })
  const promptAsync = overrides?.promptAsync ?? vi.fn().mockResolvedValue(undefined)
  const updateSessionTitle = overrides?.updateSessionTitle ?? vi.fn().mockResolvedValue(undefined)

  const ctx: IdleCompactHandlerContext = {
    client: {
      session: {
        promptAsync,
        update: updateSessionTitle,
      },
    } as unknown as IdleCompactHandlerContext["client"],
    sessionStore,
    taskManager: overrides?.taskManager as SimpleTaskManager | undefined,
    contextLogger: createMockLogger(),
    taskLogger: createMockLogger(),
    generateSessionTitle: mockCompleteJson,
    ...(overrides?.contextEnabled !== undefined
      ? { capabilities: { contextEnabled: overrides.contextEnabled } }
      : {}),
  }

  return { ctx, sessionStore, promptAsync, updateSessionTitle }
}

// ---------------------------------------------------------------------------
// Recovery message tests
// ---------------------------------------------------------------------------

describe("handleSessionCompacted — recovery message", () => {
  const testSessionID = "test-recovery-session-id"

  it("sends recovery message without compaction summary injection", async () => {
    const compactionText = "## Goal\nRefactor compaction handler\n## Instructions\nSome details"
    const { ctx, sessionStore, promptAsync } = createMockContext()

    sessionStore.setCompactionSummary(testSessionID, compactionText)
    sessionStore.upsert(testSessionID, (s) => {
      s.compactingTrigger = "plugin"
      s.needsAutoContinue = true
      s.providerID = "stale-provider"
      s.modelID = "stale-model"
    })

    await handleSessionCompacted(ctx, testSessionID)

    // Recovery message sent
    expect(promptAsync).toHaveBeenCalled()
    const callArgs = promptAsync.mock.calls[0][0]
    expect(callArgs).toEqual({ path: { id: testSessionID }, throwOnError: true, body: { noReply: false, parts: [expect.objectContaining({ type: "text" })] } })
    // Must NOT contain compaction summary
    expect(callArgs.body.parts[0].text).not.toContain("## Compaction Summary")
    expect(callArgs.body.parts[0].text).not.toContain("Refactor compaction handler")
    // Must contain recovery protocol
    expect(callArgs.body.parts[0].text).toContain("CRITICAL_RULE")
  })

  it("sends recovery message without compaction summary when no cache", async () => {
    const { ctx, sessionStore, promptAsync } = createMockContext()

    // No setCompactionSummary — simulates missing ended event
    sessionStore.upsert(testSessionID, (s) => {
      s.compactingTrigger = "plugin"
      s.needsAutoContinue = true
    })

    await handleSessionCompacted(ctx, testSessionID)

    expect(promptAsync).toHaveBeenCalled()
    const callArgs = promptAsync.mock.calls[0][0]
    expect(callArgs.body.parts[0].text).not.toContain("## Compaction Summary")
  })

  it("child session notification without compaction summary injection", async () => {
    const compactionText = "## Goal\nChild task work"
    const task: WopalTask = {
      id: "task-1",
      sessionID: "child-session-id",
      parentSessionID: "parent-session-id",
      status: "running",
      description: "Test task",
      agent: "test-agent",
      prompt: "test",
      createdAt: new Date(),
    }
    const taskManager = {
      isTaskSession: vi.fn().mockReturnValue(true),
      findBySession: vi.fn().mockReturnValue(task),
    } as unknown as Partial<SimpleTaskManager>

    const { ctx, sessionStore, promptAsync } = createMockContext({ taskManager })

    sessionStore.upsert("parent-session-id", (s) => { s.providerID = "stale-provider"; s.modelID = "stale-model" })
    sessionStore.setCompactionSummary("child-session-id", compactionText)
    sessionStore.upsert("child-session-id", (s) => {
      s.compactingTrigger = "plugin"
      s.needsAutoContinue = true
    })

    await handleSessionCompacted(ctx, "child-session-id")

    expect(promptAsync).toHaveBeenCalled()
    const callArgs = promptAsync.mock.calls[0][0]
    expect(callArgs).toEqual({ path: { id: "parent-session-id" }, throwOnError: true, body: { noReply: false, parts: [expect.objectContaining({ type: "text" })] } })
    expect(callArgs.body.parts[0].text).toContain("[WOPAL TASK COMPACTED]")
    // Must NOT contain compaction summary text
    expect(callArgs.body.parts[0].text).not.toContain("Compaction Summary:")
    expect(callArgs.body.parts[0].text).not.toContain("Child task work")
  })
})

// ---------------------------------------------------------------------------
// Context capability gating (D-04) — auto-recovery is an LLM-driven context
// ability, so context.enabled=false must not send recovery prompts.
// ---------------------------------------------------------------------------

describe("handleSessionCompacted — context capability gating", () => {
  const testSessionID = "test-ctx-gating-session-id"

  it("does not send main-session recovery when context is disabled", async () => {
    const { ctx, sessionStore, promptAsync } = createMockContext({ contextEnabled: false })

    sessionStore.setCompactionSummary(testSessionID, "## Goal\nGated recovery")
    sessionStore.upsert(testSessionID, (s) => {
      s.compactingTrigger = "plugin"
      s.needsAutoContinue = true
    })

    await handleSessionCompacted(ctx, testSessionID)

    expect(promptAsync).not.toHaveBeenCalled()
    const state = sessionStore.get(testSessionID)
    expect(state?.recoverySent).toBeUndefined()
    // No fallback injection either — recovery is entirely blocked.
    expect(state?.needsRecoveryInjection).toBeUndefined()
  })

  it("does not send child-session notification when context is disabled", async () => {
    const task: WopalTask = {
      id: "task-1",
      sessionID: "child-session-id",
      parentSessionID: "parent-session-id",
      status: "running",
      description: "Test task",
      agent: "test-agent",
      prompt: "test",
      createdAt: new Date(),
    }
    const taskManager = {
      isTaskSession: vi.fn().mockReturnValue(true),
      findBySession: vi.fn().mockReturnValue(task),
    } as unknown as Partial<SimpleTaskManager>

    const { ctx, sessionStore, promptAsync } = createMockContext({ taskManager, contextEnabled: false })

    sessionStore.setCompactionSummary("child-session-id", "## Goal\nChild gated")
    sessionStore.upsert("child-session-id", (s) => {
      s.compactingTrigger = "plugin"
      s.needsAutoContinue = true
    })

    await handleSessionCompacted(ctx, "child-session-id")

    expect(promptAsync).not.toHaveBeenCalled()
    const state = sessionStore.get("child-session-id")
    expect(state?.recoverySent).toBeUndefined()
    expect(state?.needsRecoveryInjection).toBeUndefined()
  })

  it("still caches compaction summary when context is disabled", async () => {
    const { ctx, sessionStore } = createMockContext({ contextEnabled: false })

    sessionStore.setCompactionSummary(testSessionID, "## Goal\nCached despite gate")
    sessionStore.upsert(testSessionID, (s) => {
      s.compactingTrigger = "plugin"
      s.needsAutoContinue = true
    })

    await handleSessionCompacted(ctx, testSessionID)

    // Compaction bookkeeping (summary consumption + markCompacted) still runs.
    expect(sessionStore.get(testSessionID)?.compactionSummaryText).toBeUndefined()
  })
})

// ---------------------------------------------------------------------------
// Background title generation tests
// ---------------------------------------------------------------------------

describe("handleSessionCompacted — background title generation", () => {
  const testSessionID = "test-bg-title-session-id"

  beforeEach(() => {
    vi.clearAllMocks()
    mockCompleteJson.mockResolvedValue({ title: "Generated Session Title" })
  })

  afterEach(() => {
    clearSessionContext(testSessionID)
  })

  it("fires background title generation after compaction", async () => {
    const compactionText = "## Goal\nRefactor compaction handler\n## Instructions\nSome details"
    const { ctx, sessionStore, promptAsync, updateSessionTitle } = createMockContext()

    sessionStore.setCompactionSummary(testSessionID, compactionText)
    sessionStore.upsert(testSessionID, (s) => {
      s.compactingTrigger = "plugin"
      s.needsAutoContinue = true
    })

    await handleSessionCompacted(ctx, testSessionID)

    // Recovery message sent immediately
    expect(promptAsync).toHaveBeenCalled()

    // Wait for background title generation to complete
    await vi.waitFor(() => expect(mockCompleteJson).toHaveBeenCalledWith(compactionText))

    // Verify session title was updated
    await vi.waitFor(() => {
      expect(updateSessionTitle).toHaveBeenCalledWith({
        path: { id: testSessionID },
        body: { title: "Generated Session Title" },
      })
    })
  })

  it("warns and degrades when title generation fails", async () => {
    const compactionText = "## Goal\nFallback test"
    const { ctx, sessionStore, promptAsync, updateSessionTitle } = createMockContext()

    mockCompleteJson.mockRejectedValueOnce(new Error("network unavailable"))

    sessionStore.setCompactionSummary(testSessionID, compactionText)
    sessionStore.upsert(testSessionID, (s) => {
      s.compactingTrigger = "plugin"
      s.needsAutoContinue = true
    })

    await handleSessionCompacted(ctx, testSessionID)

    // Recovery message still sent
    expect(promptAsync).toHaveBeenCalled()

    // Session title NOT updated (LLM failed)
    expect(updateSessionTitle).not.toHaveBeenCalled()
  })

  it("recovery message NOT blocked by slow title generation", async () => {
    const compactionText = "## Goal\nSlow LLM test"
    const { ctx, sessionStore, promptAsync, updateSessionTitle } = createMockContext()

    // Make LLM slow (but still resolve)
    let resolveComplete: (value: { title: string }) => void
    mockCompleteJson.mockReturnValueOnce(new Promise((r) => { resolveComplete = r }))

    sessionStore.setCompactionSummary(testSessionID, compactionText)
    sessionStore.upsert(testSessionID, (s) => {
      s.compactingTrigger = "plugin"
      s.needsAutoContinue = true
    })

    await handleSessionCompacted(ctx, testSessionID)

    // Recovery message was sent BEFORE title generation completed
    expect(promptAsync).toHaveBeenCalled()
    // Session title update NOT called yet (LLM still pending)
    expect(updateSessionTitle).not.toHaveBeenCalled()

    // Now resolve the LLM call
    resolveComplete!({ title: "Slow Title" })
    await vi.waitFor(() => {
      expect(updateSessionTitle).toHaveBeenCalled()
    })
  })

  it("skips placeholder title results without updating session state", async () => {
    const compactionText = "## Goal\nTitle placeholder test"
    const { ctx, sessionStore, promptAsync, updateSessionTitle } = createMockContext()
    mockCompleteJson.mockResolvedValueOnce({ title: "**Thread Title:**" })

    sessionStore.setCompactionSummary(testSessionID, compactionText)
    sessionStore.upsert(testSessionID, (s) => {
      s.compactingTrigger = "plugin"
      s.needsAutoContinue = true
    })

    await handleSessionCompacted(ctx, testSessionID)

    expect(promptAsync).toHaveBeenCalled()
    expect(updateSessionTitle).not.toHaveBeenCalled()
  })

  it("skips log line title results without updating session state", async () => {
    const compactionText = "## Goal\nLog line title test"
    const { ctx, sessionStore, updateSessionTitle } = createMockContext()
    mockCompleteJson.mockResolvedValueOnce({ title: "2026-05-27 13:45:06 [INFO] [core] LLM client ready" })

    sessionStore.setCompactionSummary(testSessionID, compactionText)
    sessionStore.upsert(testSessionID, (s) => {
      s.compactingTrigger = "plugin"
      s.needsAutoContinue = true
    })

    await handleSessionCompacted(ctx, testSessionID)

    expect(updateSessionTitle).not.toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------
// Negative timing tests
// ---------------------------------------------------------------------------

describe("handleSessionCompacted — negative timing", () => {
  const testSessionID = "test-negative-timing-session-id"

  beforeEach(() => {
    clearSessionContext(testSessionID)
  })

  afterEach(() => {
    clearSessionContext(testSessionID)
  })

  it("handles compacted before ended: skips title, recovery sent without summary", async () => {
    const compactionText = "## Goal\nLate arriving summary"
    const { ctx, sessionStore, promptAsync } = createMockContext()

    // Step 1: handleSessionCompacted WITHOUT prior setCompactionSummary
    sessionStore.upsert(testSessionID, (s) => {
      s.compactingTrigger = "plugin"
      s.needsAutoContinue = true
    })

    await handleSessionCompacted(ctx, testSessionID)

    // Recovery message sent without compaction summary
    expect(promptAsync).toHaveBeenCalled()
    const callArgs = promptAsync.mock.calls[0][0]
    expect(callArgs.body.parts[0].text).not.toContain("## Compaction Summary")

    // Step 2: Late-arriving ended event writes to cache
    sessionStore.setCompactionSummary(testSessionID, compactionText)

    // Cache exists, pending next consumption
    const state = sessionStore.get(testSessionID)
    expect(state?.compactionSummaryText).toBe(compactionText)
  })
})

describe("deferred compact inherits at idle", () => {
  it.each([false, true])("uses target and rolls back rejection=%s", async (reject) => {
    const { ctx, sessionStore } = createMockContext()
    const summarize = vi.fn(async (args: { throwOnError?: boolean }) => {
      if (!reject) return { data: true }
      const error = { name: "BadRequest", data: { message: "invalid request" } }
      if (args.throwOnError) throw error
      return { error }
    })
    ctx.client.session!.summarize = summarize
    sessionStore.upsert("main", (s) => {
      s.pendingCompactTrigger = "plugin"
      s.providerID = "stale-provider"
      s.modelID = "stale-model"
    })
    await handleSessionIdle(ctx, "main")
    expect(summarize).toHaveBeenCalledWith({
      path: { id: "main" }, body: { auto: false }, throwOnError: true,
    })
    expect(sessionStore.get("main")?.pendingCompactTrigger).toBeUndefined()
    expect(sessionStore.get("main")?.isCompacting).toBe(!reject)
    if (reject) {
      expect(sessionStore.get("main")?.compactingSince).toBeUndefined()
      expect(sessionStore.get("main")?.compactingTrigger).toBeUndefined()
    }
    await handleSessionIdle(ctx, "main")
    expect(summarize).toHaveBeenCalledTimes(1)
  })
})

describe("idle settles a compaction started outside the plugin", () => {
  it("clears a stale marker left by a manual compact that never reported completion", async () => {
    const { ctx, sessionStore } = createMockContext()
    ctx.client.session!.messages = vi.fn().mockResolvedValue({
      data: [
        { id: "msg_req", info: { id: "msg_req", role: "user" }, parts: [{ type: "compaction" }] },
        { id: "msg_sum", info: { id: "msg_sum", role: "assistant", parentID: "msg_req", summary: true }, parts: [{ type: "text", text: "partial" }] },
      ],
    })
    ctx.client.session!.status = vi.fn().mockResolvedValue({ data: {} })
    sessionStore.markCompacting("manual", Date.now())

    await handleSessionIdle(ctx, "manual")

    const state = sessionStore.get("manual")
    expect(state?.isCompacting).toBe(false)
    expect(state?.compactingSince).toBeUndefined()
  })

  it("keeps the marker for a compaction that is still running", async () => {
    const { ctx, sessionStore } = createMockContext()
    ctx.client.session!.messages = vi.fn().mockResolvedValue({
      data: [{ id: "msg_req", info: { id: "msg_req", role: "user" }, parts: [{ type: "compaction" }] }],
    })
    ctx.client.session!.status = vi.fn().mockResolvedValue({ data: { manual: { type: "busy" } } })
    sessionStore.markCompacting("manual", Date.now())

    await handleSessionIdle(ctx, "manual")

    expect(sessionStore.get("manual")?.isCompacting).toBe(true)
  })

  it("does nothing for sessions that are not compacting", async () => {
    const { ctx, sessionStore } = createMockContext()
    const messages = vi.fn()
    ctx.client.session!.messages = messages
    sessionStore.upsert("plain", (s) => {
      s.agent = "wopal"
    })

    await handleSessionIdle(ctx, "plain")

    expect(messages).not.toHaveBeenCalled()
  })
})

describe("deferred compact settles without a summary", () => {
  it("clears the marker when the request returns but no summary was produced", async () => {
    const { ctx, sessionStore } = createMockContext()
    const summarize = vi.fn().mockResolvedValue({ data: true })
    const messages = vi.fn().mockResolvedValue({ data: [{ id: "msg_req", info: { id: "msg_req", role: "user" }, parts: [{ type: "compaction" }] }] })
    const status = vi.fn().mockResolvedValue({ data: { main: { type: "idle" } } })
    ctx.client.session!.summarize = summarize
    ctx.client.session!.messages = messages
    ctx.client.session!.status = status
    sessionStore.upsert("main", (s) => {
      s.pendingCompactTrigger = "plugin"
    })

    await handleSessionIdle(ctx, "main")

    expect(summarize).toHaveBeenCalledTimes(1)
    const state = sessionStore.get("main")
    expect(state?.isCompacting).toBe(false)
    expect(state?.compactingSince).toBeUndefined()
    expect(state?.compactingTrigger).toBeUndefined()
  })

  it("keeps the marker when the runtime reports the compaction still running", async () => {
    const { ctx, sessionStore } = createMockContext()
    ctx.client.session!.summarize = vi.fn().mockResolvedValue({ data: true })
    ctx.client.session!.messages = vi.fn().mockResolvedValue({
      data: [{ id: "msg_req", info: { id: "msg_req", role: "user" }, parts: [{ type: "compaction" }] }],
    })
    ctx.client.session!.status = vi.fn().mockResolvedValue({ data: { main: { type: "busy" } } })
    sessionStore.upsert("main", (s) => {
      s.pendingCompactTrigger = "plugin"
    })

    await handleSessionIdle(ctx, "main")

    expect(sessionStore.get("main")?.isCompacting).toBe(true)
  })

  it("caches a produced summary so recovery keeps its input", async () => {
    const { ctx, sessionStore } = createMockContext()
    ctx.client.session!.summarize = vi.fn().mockResolvedValue({ data: true })
    ctx.client.session!.messages = vi.fn().mockResolvedValue({
      data: [
        { id: "msg_req", info: { id: "msg_req", role: "user" }, parts: [{ type: "compaction" }] },
        {
          id: "msg_sum",
          info: { id: "msg_sum", role: "assistant", parentID: "msg_req", summary: true, finish: "stop" },
          parts: [{ type: "text", text: "## Goal\nDone" }],
        },
      ],
    })
    ctx.client.session!.status = vi.fn().mockResolvedValue({ data: { main: { type: "idle" } } })
    sessionStore.upsert("main", (s) => {
      s.pendingCompactTrigger = "plugin"
    })

    await handleSessionIdle(ctx, "main")

    const state = sessionStore.get("main")
    expect(state?.isCompacting).toBe(false)
    expect(state?.compactionSummaryText).toBe("## Goal\nDone")
  })
})
