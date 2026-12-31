import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  clearPendingConfirmation,
  getPendingConfirmation,
  setPendingConfirmation,
} from '../context/distill.js';
import { createContextManageTool } from './context-manage.js';
import { SessionStore } from '../session-store.js';
import { existsSync, readFileSync, rmSync, readdirSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

function getExecute(toolDefinition: unknown) {
  return (toolDefinition as { execute: (...args: unknown[]) => Promise<string> }).execute;
}

function makeUserMsg(parts: Array<{ type: string; text?: string; synthetic?: boolean }>) {
  return { info: { role: 'user' }, parts };
}

function makeAssistantMsg(parts: Array<{ type: string; text?: string }>) {
  return { info: { role: 'assistant' }, parts };
}

const mockMessages = vi.fn();
const mockUpdate = vi.fn();

const summaryClient = {
  session: { messages: mockMessages, update: mockUpdate },
};

describe('context_manage: schema', () => {
  it('marks session_id as optional and detail as optional with default', () => {
    const tool = createContextManageTool(summaryClient) as {
      args: {
        session_id: { type: string }
        detail: { type: string; def?: { type: string; defaultValue?: unknown } }
      }
    }

    expect(tool.args.session_id.type).toBe('optional')
    expect(tool.args.detail.type).toBe('default')
    expect(tool.args.detail.def?.defaultValue).toBe(false)
  })

  it('falls back to context sessionID when session_id is empty string', async () => {
    const statusSessionStore = new SessionStore();
    statusSessionStore.upsert('ses_empty_str_fallback', (state) => {
      state.agent = 'wopal';
    });

    const tool = createContextManageTool(summaryClient);
    const execute = getExecute(tool);
    const result = await execute(
      { action: 'status', session_id: '' },
      { sessionID: 'ses_empty_str_fallback', sessionStore: statusSessionStore },
    );

    const parsed = JSON.parse(result);
    expect(parsed.sessionID).toBe('ses_empty_str_fallback');
    expect(parsed.agent).toBe('wopal');
  })

  it('falls back to context sessionID when session_id is undefined', async () => {
    const statusSessionStore = new SessionStore();
    statusSessionStore.upsert('ses_undefined_fallback', (state) => {
      state.agent = 'wopal';
    });

    const tool = createContextManageTool(summaryClient);
    const execute = getExecute(tool);
    const result = await execute(
      { action: 'status' },
      { sessionID: 'ses_undefined_fallback', sessionStore: statusSessionStore },
    );

    const parsed = JSON.parse(result);
    expect(parsed.sessionID).toBe('ses_undefined_fallback');
    expect(parsed.agent).toBe('wopal');
  })
})

// --- Dump action tests ---

const dumpMockMessages = vi.fn();
const dumpMockGet = vi.fn();

const dumpClient = {
  session: { messages: dumpMockMessages, get: dumpMockGet },
};

const dumpCtx = { sessionID: 'ses_test1' } as { sessionID: string };
const testTmpDir = join(tmpdir(), 'wopal-test-dump');

// --- Status action tests ---

describe('context_manage: handleStatus', () => {
  it('S1: returns complete status for populated session state', async () => {
    const statusSessionStore = new SessionStore();
    statusSessionStore.upsert('ses_status_test', (state) => {
      state.agent = 'fae';
      state.isCompacting = false;
      state.providerID = 'anthropic';
      state.modelID = 'claude-sonnet';
      state.contextLimit = 200000;
      state.lastTokens = {
        input: 1234,
        output: 567,
        cache: { read: 89, write: 21 },
        updatedAt: Date.now(),
      };
      state.loadedSkills.add('project-worktrees');
      state.loadedSkills.add('another-skill');
    });

    const tool = createContextManageTool(summaryClient);
    const execute = getExecute(tool);
    const result = await execute(
      { action: 'status' },
      { sessionID: 'ses_status_test', sessionStore: statusSessionStore },
    );

    expect(JSON.parse(result)).toEqual({
      sessionID: 'ses_status_test',
      agent: 'fae',
      isCompacting: false,
      lastTokens: {
        input: 1234,
        output: 567,
        cache: { read: 89, write: 21 },
      },
      model: {
        provider: 'anthropic',
        id: 'claude-sonnet',
      },
      loadedSkills: 2,
      pct: 1,
    });
  });

  it('S2: returns defaults when session state is missing', async () => {
    const statusSessionStore = new SessionStore();

    const tool = createContextManageTool(summaryClient);
    const execute = getExecute(tool);
    const result = await execute(
      { action: 'status' },
      { sessionID: 'ses_missing_status', sessionStore: statusSessionStore },
    );

    expect(JSON.parse(result)).toEqual({
      sessionID: 'ses_missing_status',
      agent: null,
      isCompacting: false,
      lastTokens: {
        input: 0,
        output: 0,
        cache: { read: 0, write: 0 },
      },
      model: {
        provider: null,
        id: null,
      },
      loadedSkills: 0,
      pct: null,
    });
  });

  it('S3: reflects compacting state correctly', async () => {
    const statusSessionStore = new SessionStore();
    statusSessionStore.markCompacting('ses_compacting_status', Date.now());

    const tool = createContextManageTool(summaryClient);
    const execute = getExecute(tool);
    const result = await execute(
      { action: 'status', session_id: 'ses_compacting_status' },
      { sessionID: 'ses_main', sessionStore: statusSessionStore },
    );

    expect(JSON.parse(result)).toMatchObject({
      sessionID: 'ses_compacting_status',
      isCompacting: true,
      pct: null,
    });
  });

  it('S4: main session includes tasks array when taskManager provided', async () => {
    const statusSessionStore = new SessionStore();
    statusSessionStore.upsert('ses_main_session', (state) => {
      state.agent = 'wopal';
      state.providerID = 'anthropic';
      state.modelID = 'claude-sonnet';
      state.lastTokens = {
        input: 5000,
        output: 1000,
        updatedAt: Date.now(),
      };
    });

    // Mock taskManager
    const mockTaskManager = {
      findBySession: vi.fn().mockReturnValue(undefined),
      listTasksForParent: vi.fn().mockReturnValue([
        { taskID: 'task-abc123', sessionID: 'ses_abc123', status: 'idle', description: 'Test task', agent: 'fae' },
        { taskID: 'task-def456', sessionID: 'ses_def456', status: 'running', description: 'Another task', agent: 'fae' },
      ]),
    };

    const tool = createContextManageTool(summaryClient, undefined, undefined, undefined, undefined, undefined, statusSessionStore, mockTaskManager as unknown as import('../tasks/simple-task-manager.js').SimpleTaskManager);
    const execute = getExecute(tool);
    const result = await execute(
      { action: 'status' },
      { sessionID: 'ses_main_session', sessionStore: statusSessionStore },
    );

    const parsed = JSON.parse(result);
    expect(parsed.sessionID).toBe('ses_main_session');
    expect(parsed.tasks).toBeDefined();
    expect(parsed.tasks).toHaveLength(2);
    expect(parsed.tasks[0]).toEqual({
      taskID: 'task-abc123',
      sessionID: 'ses_abc123',
      status: 'idle',
      description: 'Test task',
      agent: 'fae',
      model: null,
    });
    expect(mockTaskManager.listTasksForParent).toHaveBeenCalledWith('ses_main_session');
  });

  it('S4b: status tasks carry model resolved from sessionStore', async () => {
    const statusSessionStore = new SessionStore();
    statusSessionStore.upsert('ses_abc123', (state) => {
      state.providerID = 'deepseek';
      state.modelID = 'deepseek-chat';
    });
    // ses_def456 has no store entry → model must be null, not throw

    const mockTaskManager = {
      findBySession: vi.fn().mockReturnValue(undefined),
      listTasksForParent: vi.fn().mockReturnValue([
        { taskID: 'task-abc123', sessionID: 'ses_abc123', status: 'idle', description: 'Test task', agent: 'fae' },
        { taskID: 'task-def456', sessionID: 'ses_def456', status: 'running', description: 'Another task', agent: 'fae' },
      ]),
    };

    const tool = createContextManageTool(summaryClient, undefined, undefined, undefined, undefined, undefined, statusSessionStore, mockTaskManager as unknown as import('../tasks/simple-task-manager.js').SimpleTaskManager);
    const execute = getExecute(tool);
    const result = await execute(
      { action: 'status' },
      { sessionID: 'ses_main_session', sessionStore: statusSessionStore },
    );

    const parsed = JSON.parse(result);
    expect(parsed.tasks).toHaveLength(2);
    expect(parsed.tasks[0]).toMatchObject({
      taskID: 'task-abc123',
      model: 'deepseek/deepseek-chat',
    });
    expect(parsed.tasks[1]).toMatchObject({
      taskID: 'task-def456',
      model: null,
    });
  });

  it('S5: child session does not include tasks array', async () => {
    const statusSessionStore = new SessionStore();
    statusSessionStore.upsert('ses_child123', (state) => {
      state.agent = 'fae';
      state.providerID = 'anthropic';
      state.modelID = 'claude-sonnet';
    });

    const mockTaskManager = {
      findBySession: vi.fn().mockReturnValue(undefined),
      listTasksForParent: vi.fn(),
    };

    const tool = createContextManageTool(summaryClient, undefined, undefined, undefined, undefined, undefined, statusSessionStore, mockTaskManager as unknown as import('../tasks/simple-task-manager.js').SimpleTaskManager);
    const execute = getExecute(tool);
    const result = await execute(
      { action: 'status', session_id: 'wopal-task-child123' },
      { sessionID: 'ses_main', sessionStore: statusSessionStore },
    );

    const parsed = JSON.parse(result);
    expect(parsed.sessionID).toBe('ses_child123');
    expect(parsed.tasks).toBeUndefined();
    expect(mockTaskManager.listTasksForParent).not.toHaveBeenCalled();
  });

  it('S5b: raw child session ID is detected via session parentID', async () => {
    const statusSessionStore = new SessionStore();
    statusSessionStore.upsert('ses_child_raw', (state) => {
      state.agent = 'fae';
    });

    const mockTaskManager = {
      listTasksForParent: vi.fn(),
      findBySession: vi.fn().mockReturnValue(undefined),
    };

    const clientWithGet = {
      session: {
        ...summaryClient.session,
        get: vi.fn().mockResolvedValue({ data: { parentID: 'ses_parent' } }),
      },
    };

    const tool = createContextManageTool(clientWithGet, undefined, undefined, undefined, undefined, undefined, statusSessionStore, mockTaskManager as unknown as import('../tasks/simple-task-manager.js').SimpleTaskManager);
    const execute = getExecute(tool);
    const result = await execute(
      { action: 'status', session_id: 'ses_child_raw' },
      { sessionID: 'ses_main', sessionStore: statusSessionStore },
    );

    const parsed = JSON.parse(result);
    expect(parsed.sessionID).toBe('ses_child_raw');
    expect(parsed.tasks).toBeUndefined();
    expect(mockTaskManager.listTasksForParent).not.toHaveBeenCalled();
  });

  it('S6: main session without taskManager omits tasks array', async () => {
    const statusSessionStore = new SessionStore();
    statusSessionStore.upsert('ses_no_manager', (state) => {
      state.agent = 'wopal';
    });

    const tool = createContextManageTool(summaryClient, undefined, undefined, undefined, undefined, undefined, statusSessionStore);
    const execute = getExecute(tool);
    const result = await execute(
      { action: 'status' },
      { sessionID: 'ses_no_manager', sessionStore: statusSessionStore },
    );

    const parsed = JSON.parse(result);
    expect(parsed.sessionID).toBe('ses_no_manager');
    expect(parsed.tasks).toBeUndefined();
  });
});

describe('context_manage: handleDump', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dumpMockMessages.mockResolvedValue({ data: [] });
    dumpMockGet.mockResolvedValue({ data: { title: 'Test Session' } });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    try { rmSync(testTmpDir, { recursive: true, force: true }); } catch {}
  });

  it('U1: dumps session with snapshot and messages', async () => {
    const snapshots = new Map<string, string[]>();
    snapshots.set('ses_test1', ['env content', 'Instructions from: AGENTS.md\nrule content']);
    const msgs = [
      makeUserMsg([{ type: 'text', text: 'hello' }]),
      makeAssistantMsg([{ type: 'text', text: 'world' }]),
    ];
    dumpMockMessages.mockResolvedValue({ data: msgs });

    const tool = createContextManageTool(dumpClient, snapshots, new Map(), new Map(), new Map(), testTmpDir);
    const execute = getExecute(tool);
    const result = await execute({ action: 'dump' }, dumpCtx);

    expect(result).toContain('Context dumped to');
    expect(result).toContain('ses_test1');
    expect(result).toContain('System prompt:** parsed from 2 raw blocks');
    expect(result).toContain('Messages:** 2');

    const files = findDumpFiles(testTmpDir, 'CTXDUMP');
    expect(files.length).toBe(1);
    const content = readFileSync(files[0], 'utf-8');
    expect(content).toContain('# Context Dump');
    expect(content).toContain('ses_test1');
    expect(content).toContain('Test Session');
    expect(content).toContain('env content');
    expect(content).toContain('Sources:');
    expect(content).toContain('AGENTS.md');
    expect(content).toContain('hello');
    expect(content).toContain('world');
  });

  it('U2: converts wopal-task-xxx session_id to ses_xxx', async () => {
    const snapshots = new Map<string, string[]>();
    snapshots.set('ses_abc123', ['system content']);

    const tool = createContextManageTool(dumpClient, snapshots, new Map(), new Map(), new Map(), testTmpDir);
    const execute = getExecute(tool);
    const result = await execute({ action: 'dump', session_id: 'wopal-task-abc123' }, dumpCtx);

    expect(result).toContain('ses_abc123');
    expect(result).not.toContain('wopal-task-abc123');

    const files = findDumpFiles(testTmpDir, 'CTXDUMP-TASK');
    expect(files.length).toBe(1);
    const content = readFileSync(files[0], 'utf-8');
    expect(content).toContain('system content');
  });

  it('U3: graceful degradation when no snapshot', async () => {
    const snapshots = new Map<string, string[]>();

    const tool = createContextManageTool(dumpClient, snapshots, new Map(), new Map(), new Map(), testTmpDir);
    const execute = getExecute(tool);
    const result = await execute({ action: 'dump', session_id: 'ses_nonexist' }, dumpCtx);

    expect(result).toContain('Context dumped to');
    const files = findDumpFiles(testTmpDir, 'CTXDUMP');
    expect(files.length).toBe(1);
    const content = readFileSync(files[0], 'utf-8');
    expect(content).toContain('No snapshot available');
  });

  it('U4: graceful degradation when client API fails', async () => {
    const snapshots = new Map<string, string[]>();
    snapshots.set('ses_test1', ['sys content']);
    dumpMockGet.mockRejectedValue(new Error('API error'));
    dumpMockMessages.mockResolvedValue({ data: null });

    const tool = createContextManageTool(dumpClient, snapshots, new Map(), new Map(), new Map(), testTmpDir);
    const execute = getExecute(tool);
    const result = await execute({ action: 'dump' }, dumpCtx);

    expect(result).toContain('Context dumped to');
    const files = findDumpFiles(testTmpDir, 'CTXDUMP');
    expect(files.length).toBe(1);
    const content = readFileSync(files[0], 'utf-8');
    expect(content).toContain('sys content');
    expect(content).toContain('No messages');
  });

  });

function findDumpFiles(dir: string, pattern: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f: string) => f.includes(pattern))
    .map((f: string) => join(dir, f));
}

// --- Compact action tests (Task 2) ---

const compactMockSummarize = vi.fn();
const compactMockGet = vi.fn();
const compactMockMessages = vi.fn();
const compactMockConfigProviders = vi.fn();

const compactClient = {
  session: {
    summarize: compactMockSummarize,
    get: compactMockGet,
    messages: compactMockMessages,
  },
  config: {
    providers: compactMockConfigProviders,
  },
};

const compactCtx = { sessionID: 'ses_compact_test' } as { sessionID: string };
const compactSessionStore = new SessionStore();
const compactTestDir = join(tmpdir(), 'wopal-test-compact');

describe('context_manage: handleCompact', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    compactSessionStore.reset();
    compactMockSummarize.mockResolvedValue({});
    compactMockGet.mockResolvedValue({ data: { id: 'ses_compact_test' } });
    compactMockMessages.mockResolvedValue({ data: [] });
    compactMockConfigProviders.mockResolvedValue({
      data: {
        providers: [
          {
            id: 'test-provider',
            models: {
              'test-model': { limit: { context: 100000 } },
            },
          },
        ],
      },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('C1: main session schedules deferred compact instead of calling summarize immediately', async () => {
    // Setup: sessionStore has model info from step-finish event
    compactSessionStore.upsert('ses_compact_test', (state) => {
      state.providerID = 'test-provider';
      state.modelID = 'test-model';
      state.lastTokens = { input: 50000, output: 1000, updatedAt: Date.now() };
    });

    const tool = createContextManageTool(
      compactClient,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
    );
    // Inject sessionStore via tool context (will be added in implementation)
    const execute = getExecute(tool);

    // Pass sessionStore in context (simulating runtime injection)
    const contextWithStore = { ...compactCtx, sessionStore: compactSessionStore };
    const result = await execute({ action: 'compact' }, contextWithStore);

    expect(compactMockSummarize).not.toHaveBeenCalled();
    expect(compactSessionStore.get('ses_compact_test')?.pendingCompactTrigger).toBe('plugin');
    expect(result).toContain('Context: 50%');
    expect(result).toContain('Compacting session');
    expect(result).toContain('scheduled');
  });

  it('C2: normalizes wopal-task-xxx session_id to ses_xxx', async () => {
    compactSessionStore.upsert('ses_task123', (state) => {
      state.providerID = 'test-provider';
      state.modelID = 'test-model';
      state.lastTokens = { input: 30000, output: 500, updatedAt: Date.now() };
    });

    const tool = createContextManageTool(
      compactClient,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
    );
    const execute = getExecute(tool);
    const contextWithStore = { sessionID: 'ses_main', sessionStore: compactSessionStore };

    const result = await execute({ action: 'compact', session_id: 'wopal-task-task123' }, contextWithStore);

    expect(compactSessionStore.get('ses_task123')?.isCompacting).toBe(true);
    expect(compactMockSummarize).toHaveBeenCalledWith({
      path: { id: 'ses_task123' },
      body: { auto: false },
      throwOnError: true,
    });
    expect(result).toContain('Context: 30%');
  });

  it.each(['http', 'network'])('rolls back immediate compact after %s failure', async (failure) => {
    compactSessionStore.upsert('ses_task123', (state) => {
      state.providerID = 'stale-provider';
      state.modelID = 'stale-model';
    });
    compactMockSummarize.mockImplementationOnce(async (args) => {
      if (failure === 'network') throw new Error('network failure');
      const error = { name: 'BadRequest', data: { message: 'HTTP 400' } };
      if (args.throwOnError) throw error;
      return { error };
    });
    const tool = createContextManageTool(compactClient, new Map(), new Map(), new Map(), new Map(), compactTestDir);
    const result = await getExecute(tool)(
      { action: 'compact', session_id: 'wopal-task-task123' },
      { sessionID: 'ses_main', sessionStore: compactSessionStore },
    );
    expect(result).toContain('Failed to compact');
    expect(compactMockSummarize).toHaveBeenCalledWith({
      path: { id: 'ses_task123' }, body: { auto: false }, throwOnError: true,
    });
    const state = compactSessionStore.get('ses_task123');
    expect(state?.isCompacting).toBe(false);
    expect(state?.compactingSince).toBeUndefined();
    expect(state?.compactingTrigger).toBeUndefined();
  });

  it('C3: returns error when session does not exist in sessionStore', async () => {
    const tool = createContextManageTool(
      compactClient,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
    );
    const execute = getExecute(tool);
    const contextWithStore = { ...compactCtx, sessionStore: compactSessionStore };

    const result = await execute({ action: 'compact' }, contextWithStore);

    expect(compactMockSummarize).not.toHaveBeenCalled();
    expect(result).toContain('Failed: session not found');
  });

  it('C4: prevents double-compaction when isCompacting=true', async () => {
    compactSessionStore.markCompacting('ses_compact_test', Date.now());

    const tool = createContextManageTool(
      compactClient,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
    );
    const execute = getExecute(tool);
    const contextWithStore = { ...compactCtx, sessionStore: compactSessionStore };

    const result = await execute({ action: 'compact' }, contextWithStore);

    expect(compactMockSummarize).not.toHaveBeenCalled();
    expect(result).toContain('Already compacting');
  });

  it('C5: returns error when summarize API unavailable', async () => {
    compactSessionStore.upsert('ses_compact_test', (state) => {
      state.providerID = 'test-provider';
      state.modelID = 'test-model';
    });

    const clientWithoutSummarize = {
      session: {
        get: compactMockGet,
        messages: compactMockMessages,
      },
    };

    const tool = createContextManageTool(
      clientWithoutSummarize,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
    );
    const execute = getExecute(tool);
    const contextWithStore = { ...compactCtx, sessionStore: compactSessionStore };

    const result = await execute({ action: 'compact' }, contextWithStore);

    expect(result).toContain('Failed: session.summarize API unavailable');
  });

  it('C6: reports current context usage percentage before compaction', async () => {
    compactSessionStore.upsert('ses_compact_test', (state) => {
      state.providerID = 'test-provider';
      state.modelID = 'test-model';
      state.lastTokens = { input: 75000, output: 2000, updatedAt: Date.now() };
    });

    const tool = createContextManageTool(
      compactClient,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
    );
    const execute = getExecute(tool);
    const contextWithStore = { ...compactCtx, sessionStore: compactSessionStore };

    const result = await execute({ action: 'compact' }, contextWithStore);

    expect(result).toContain('Context: 75%');
    expect(result).toContain('used ⚠️');
  });

  it('C7: main session handles missing provider/model info by scheduling deferred compact', async () => {
    compactSessionStore.upsert('ses_compact_test', (state) => {
      state.lastTokens = { input: 50000, output: 1000, updatedAt: Date.now() };
    });

    const tool = createContextManageTool(
      compactClient,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
    );
    const execute = getExecute(tool);
    const contextWithStore = { ...compactCtx, sessionStore: compactSessionStore };

    const result = await execute({ action: 'compact' }, contextWithStore);

    expect(compactMockSummarize).not.toHaveBeenCalled();
    expect(compactSessionStore.get('ses_compact_test')?.pendingCompactTrigger).toBe('plugin');
    expect(result).toContain('scheduled');
  });

  it('C8: child session with missing provider/model info still calls summarize immediately', async () => {
    compactSessionStore.upsert('ses_task123', (state) => {
      state.lastTokens = { input: 50000, output: 1000, updatedAt: Date.now() };
    });

    const tool = createContextManageTool(
      compactClient,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
    );
    const execute = getExecute(tool);
    const contextWithStore = { sessionID: 'ses_main', sessionStore: compactSessionStore };

    await execute({ action: 'compact', session_id: 'wopal-task-task123' }, contextWithStore);

    expect(compactMockSummarize).toHaveBeenCalledWith({
      path: { id: 'ses_task123' },
      body: { auto: false },
      throwOnError: true,
    });
  });

  it('C9: raw child session ID is detected via session parentID and compacts immediately', async () => {
    compactSessionStore.upsert('ses_child_raw', (state) => {
      state.providerID = 'test-provider';
      state.modelID = 'test-model';
    });

    const clientWithGet = {
      ...compactClient,
      session: {
        ...compactClient.session,
        get: vi.fn().mockResolvedValue({ data: { parentID: 'ses_parent' } }),
      },
    };

    const tool = createContextManageTool(
      clientWithGet,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
    );
    const execute = getExecute(tool);
    const contextWithStore = { sessionID: 'ses_main', sessionStore: compactSessionStore };

    await execute({ action: 'compact', session_id: 'ses_child_raw' }, contextWithStore);

    expect(clientWithGet.session.summarize).toHaveBeenCalledWith({
      path: { id: 'ses_child_raw' },
      body: { auto: false },
      throwOnError: true,
    });
  });
});

// --- Compaction settlement (a returned request does not prove success) ---

function compactionSummary(id: string, parentID: string, finish: string | undefined, text?: string) {
  return {
    id,
    info: {
      id,
      role: 'assistant',
      parentID,
      summary: true,
      ...(finish !== undefined ? { finish } : {}),
    },
    parts: [...(text ? [{ type: 'text', text }] : []), { type: 'step-finish' }],
  };
}

const compactionRequest = {
  id: 'msg_req',
  info: { id: 'msg_req', role: 'user' },
  parts: [{ type: 'compaction' }],
};

function settledClient(options: {
  messages: unknown[]
  status?: Record<string, { type: string }> | (() => Promise<unknown>)
}) {
  const status = options.status ?? { ses_compact_test: { type: 'idle' } };
  return {
    session: {
      summarize: compactMockSummarize,
      get: compactMockGet,
      messages: vi.fn().mockResolvedValue({ data: options.messages }),
      status: typeof status === 'function' ? status : vi.fn().mockResolvedValue({ data: status }),
    },
    config: { providers: compactMockConfigProviders },
  };
}

function createCompactTool(client: unknown) {
  return getExecute(
    createContextManageTool(client as never, new Map(), new Map(), new Map(), new Map(), compactTestDir),
  );
}

describe('context_manage: compaction settlement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    compactSessionStore.reset();
    compactMockSummarize.mockResolvedValue({});
    compactMockGet.mockResolvedValue({ data: { id: 'ses_task_settle', parentID: 'ses_parent' } });
    compactMockMessages.mockResolvedValue({ data: [] });
    compactMockConfigProviders.mockResolvedValue({
      data: { providers: [{ id: 'test-provider', models: { 'test-model': { limit: { context: 100000 } } } }] },
    });
  });

  it('settles the marker and reports why an idle compaction produced no summary', async () => {
    compactSessionStore.upsert('ses_task_settle', (state) => {
      state.lastTokens = { input: 5000, output: 100, updatedAt: Date.now() };
    });
    const client = settledClient({
      messages: [compactionRequest],
      status: { ses_task_settle: { type: 'idle' } },
    });

    const result = await createCompactTool(client)(
      { action: 'compact', session_id: 'ses_task_settle' },
      { sessionID: 'ses_main', sessionStore: compactSessionStore },
    );

    expect(result).toContain('did not complete');
    expect(result).toContain('no summary');
    const state = compactSessionStore.get('ses_task_settle');
    expect(state?.isCompacting).toBe(false);
    expect(state?.compactingSince).toBeUndefined();
    expect(state?.compactingTrigger).toBeUndefined();
  });

  it('allows a retry after a compaction that produced no summary', async () => {
    compactSessionStore.upsert('ses_task_settle', (state) => {
      state.lastTokens = { input: 5000, output: 100, updatedAt: Date.now() };
    });
    const client = settledClient({ messages: [compactionRequest], status: { ses_task_settle: { type: 'idle' } } });
    const execute = createCompactTool(client);
    const context = { sessionID: 'ses_main', sessionStore: compactSessionStore };

    await execute({ action: 'compact', session_id: 'ses_task_settle' }, context);
    compactMockSummarize.mockClear();
    client.session.messages.mockResolvedValue({
      data: [compactionRequest, compactionSummary('msg_sum', 'msg_req', 'stop', '## Goal\nok')],
    });
    const retried = await execute({ action: 'compact', session_id: 'ses_task_settle' }, context);

    expect(compactMockSummarize).toHaveBeenCalledTimes(1);
    expect(retried).not.toContain('Already compacting');
  });

  it('keeps the marker when the runtime is still compacting', async () => {
    compactSessionStore.upsert('ses_task_settle', (state) => {
      state.lastTokens = { input: 5000, output: 100, updatedAt: Date.now() };
    });
    const client = settledClient({ messages: [compactionRequest], status: { ses_task_settle: { type: 'busy' } } });

    const result = await createCompactTool(client)(
      { action: 'compact', session_id: 'ses_task_settle' },
      { sessionID: 'ses_main', sessionStore: compactSessionStore },
    );

    expect(result).toContain('still running');
    expect(compactSessionStore.get('ses_task_settle')?.isCompacting).toBe(true);
  });

  it('caches the summary so the recovery path can use it', async () => {
    compactSessionStore.upsert('ses_task_settle', (state) => {
      state.lastTokens = { input: 5000, output: 100, updatedAt: Date.now() };
    });
    const client = settledClient({
      messages: [compactionRequest, compactionSummary('msg_sum', 'msg_req', 'stop', '## Goal\nCached')],
      status: { ses_task_settle: { type: 'idle' } },
    });

    await createCompactTool(client)(
      { action: 'compact', session_id: 'ses_task_settle' },
      { sessionID: 'ses_main', sessionStore: compactSessionStore },
    );

    expect(compactSessionStore.get('ses_task_settle')?.compactionSummaryText).toBe('## Goal\nCached');
  });

  it('keeps the marker and admits it cannot verify when runtime facts are unavailable', async () => {
    compactSessionStore.upsert('ses_task_settle', (state) => {
      state.lastTokens = { input: 5000, output: 100, updatedAt: Date.now() };
    });
    const client = {
      session: {
        summarize: compactMockSummarize,
        get: compactMockGet,
        messages: vi.fn().mockRejectedValue(new Error('unavailable')),
        status: vi.fn().mockRejectedValue(new Error('unavailable')),
      },
      config: { providers: compactMockConfigProviders },
    };

    const result = await createCompactTool(client)(
      { action: 'compact', session_id: 'ses_task_settle' },
      { sessionID: 'ses_main', sessionStore: compactSessionStore },
    );

    expect(result).toContain('could not be verified');
    expect(compactSessionStore.get('ses_task_settle')?.isCompacting).toBe(true);
  });

  it('recovers a stale marker left by an aborted compaction instead of refusing forever', async () => {
    compactSessionStore.upsert('ses_task_settle', (state) => {
      state.isCompacting = true;
      state.compactingSince = Date.now() - 59_000_000;
      state.compactingTrigger = 'plugin';
      state.lastTokens = { input: 5000, output: 100, updatedAt: Date.now() };
    });
    const client = settledClient({
      messages: [compactionRequest, compactionSummary('msg_sum', 'msg_req', 'error')],
      status: { ses_task_settle: { type: 'idle' } },
    });

    const result = await createCompactTool(client)(
      { action: 'compact', session_id: 'ses_task_settle' },
      { sessionID: 'ses_main', sessionStore: compactSessionStore },
    );

    expect(result).not.toContain('Already compacting');
    expect(client.session.summarize).toHaveBeenCalledTimes(1);
  });

  it('still refuses while an earlier compaction is genuinely running', async () => {
    compactSessionStore.upsert('ses_task_settle', (state) => {
      state.isCompacting = true;
      state.compactingSince = Date.now() - 59_000_000;
      state.compactingTrigger = 'plugin';
      state.lastTokens = { input: 5000, output: 100, updatedAt: Date.now() };
    });
    const client = settledClient({ messages: [compactionRequest], status: { ses_task_settle: { type: 'busy' } } });

    const result = await createCompactTool(client)(
      { action: 'compact', session_id: 'ses_task_settle' },
      { sessionID: 'ses_main', sessionStore: compactSessionStore },
    );

    expect(result).toContain('Already compacting');
    expect(client.session.summarize).not.toHaveBeenCalled();
  });
});

// --- Distillation action tests (context 总开关，Task 2) ---

const distillMockMessages = vi.fn();

const distillClient = {
  session: { messages: distillMockMessages },
};

const distillCtx = { sessionID: 'ses_distill_ctx' } as { sessionID: string };

interface DistillToolOptions {
  contextEnabled?: boolean;
  distillEngine?: unknown;
}

function createDistillTool({ contextEnabled = true, distillEngine }: DistillToolOptions = {}) {
  return createContextManageTool(
    distillClient,
    new Map(),
    new Map(),
    new Map(),
    new Map(),
    tmpdir(),
    new SessionStore(),
    undefined,
    undefined,
    { contextEnabled },
    distillEngine as never,
  );
}

describe('context_manage: distillation actions', () => {
  afterEach(() => {
    clearPendingConfirmation('ses_distill_ctx');
    vi.restoreAllMocks();
  });

  it('D1: returns degraded hint when context is disabled', async () => {
    const tool = createDistillTool({ contextEnabled: false, distillEngine: {} });
    const execute = getExecute(tool);

    const result = await execute({ action: 'distill' }, distillCtx);

    expect(result).toContain('requires the memory system to be initialized');
    expect(distillMockMessages).not.toHaveBeenCalled();
  });

  it('D2: returns degraded hint when distill engine is unavailable', async () => {
    const tool = createDistillTool({ contextEnabled: true });
    const execute = getExecute(tool);

    const result = await execute({ action: 'confirm' }, distillCtx);

    expect(result).toContain('requires the memory system to be initialized');
  });

  it('D3: distill previews candidates and stores pending confirmation', async () => {
    const preview = vi.fn().mockResolvedValue({
      title: 'Test Session',
      candidates: [
        {
          category: 'knowledge',
          body: '## [技术知识]: 测试\n这是一条用于验证上下文蒸馏动作迁移的候选记忆正文。',
          tags: ['context'],
          importance: 0.7,
        },
      ],
    });
    distillMockMessages.mockResolvedValue({ data: [{ info: { role: 'user' }, parts: [] }] });

    const tool = createDistillTool({ contextEnabled: true, distillEngine: { preview } });
    const execute = getExecute(tool);

    const result = await execute({ action: 'distill' }, distillCtx);

    expect(preview).toHaveBeenCalledTimes(1);
    expect(result).toContain('Distillation Preview');
    expect(getPendingConfirmation('ses_distill_ctx')).toBeDefined();
  });

  it('D4: cancel clears pending confirmation', async () => {
    setPendingConfirmation('ses_distill_ctx', { title: null, candidates: [] });
    const tool = createDistillTool({ contextEnabled: true, distillEngine: {} });
    const execute = getExecute(tool);

    const result = await execute({ action: 'cancel' }, distillCtx);

    expect(result).toContain('cancelled');
    expect(getPendingConfirmation('ses_distill_ctx')).toBeUndefined();
  });

  it('D5: confirm writes selected candidates', async () => {
    setPendingConfirmation('ses_distill_ctx', {
      title: 'Test Session',
      candidates: [
        {
          category: 'knowledge',
          body: '## [技术知识]: 测试\n这是一条用于验证上下文 confirm 动作的候选记忆正文。',
          tags: ['context'],
          importance: 0.7,
        },
      ],
    });
    const confirmCandidates = vi.fn().mockResolvedValue({ created: 1, merged: 0, skipped: 0, mergeDetails: [] });

    const tool = createDistillTool({ contextEnabled: true, distillEngine: { confirmCandidates } });
    const execute = getExecute(tool);

    const result = await execute({ action: 'confirm', selectedIndices: [0] }, distillCtx);

    expect(confirmCandidates).toHaveBeenCalledTimes(1);
    expect(result).toContain('Distillation Complete');
  });

  it('D6: context switch is exposed in tool description', () => {
    const tool = createDistillTool({ contextEnabled: true, distillEngine: {} }) as { description: string };

    expect(tool.description).toContain('distill');
    expect(tool.description).toContain('confirm');
    expect(tool.description).toContain('cancel');
  });

  it('D7: compaction still works when context is disabled', async () => {
    compactSessionStore.upsert('ses_compact_disabled', (state) => {
      state.providerID = 'test-provider';
      state.modelID = 'test-model';
      state.lastTokens = { input: 50000, output: 1000, updatedAt: Date.now() };
    });
    compactMockSummarize.mockResolvedValue({});
    compactMockGet.mockResolvedValue({ data: { id: 'ses_compact_disabled' } });
    compactMockMessages.mockResolvedValue({ data: [] });
    compactMockConfigProviders.mockResolvedValue({
      data: {
        providers: [
          { id: 'test-provider', models: { 'test-model': { limit: { context: 100000 } } } },
        ],
      },
    });

    const tool = createContextManageTool(
      compactClient,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
      new SessionStore(),
      undefined,
      undefined,
      { contextEnabled: false },
    );
    const execute = getExecute(tool);

    const result = await execute(
      { action: 'compact' },
      { sessionID: 'ses_compact_disabled', sessionStore: compactSessionStore },
    );

    expect(result).toContain('Compacting session');
    expect(compactSessionStore.get('ses_compact_disabled')?.pendingCompactTrigger).toBe('plugin');
    vi.clearAllMocks();
  });

  it('D10: compact message omits auto-recovery promise when context is disabled', async () => {
    compactSessionStore.reset();
    compactSessionStore.upsert('ses_compact_gate_msg', (state) => {
      state.providerID = 'test-provider';
      state.modelID = 'test-model';
      state.lastTokens = { input: 50000, output: 1000, updatedAt: Date.now() };
    });
    compactMockSummarize.mockResolvedValue({});
    compactMockGet.mockResolvedValue({ data: { id: 'ses_compact_gate_msg' } });
    compactMockMessages.mockResolvedValue({ data: [] });
    compactMockConfigProviders.mockResolvedValue({
      data: {
        providers: [
          { id: 'test-provider', models: { 'test-model': { limit: { context: 100000 } } } },
        ],
      },
    });

    const tool = createContextManageTool(
      compactClient,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
      new SessionStore(),
      undefined,
      undefined,
      { contextEnabled: false },
    );
    const execute = getExecute(tool);

    const result = await execute(
      { action: 'compact' },
      { sessionID: 'ses_compact_gate_msg', sessionStore: compactSessionStore },
    );

    expect(result).toContain('Compacting session');
    expect(result).not.toContain('auto-recovery');
    vi.clearAllMocks();
  });

  it('D11: compact action description omits completion-notification promise when context is disabled', () => {
    const tool = createContextManageTool(
      compactClient,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
      new SessionStore(),
      undefined,
      undefined,
      { contextEnabled: false },
    ) as { description: string };

    expect(tool.description).not.toContain('You will receive a notification');

    // Enabled state keeps the promise (regression guard).
    const enabledTool = createContextManageTool(
      compactClient,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
      new SessionStore(),
      undefined,
      undefined,
      { contextEnabled: true },
    ) as { description: string };
    expect(enabledTool.description).toContain('You will receive a notification');
  });

  it('D12: child compact message omits parent notification promise when context is disabled', async () => {
    compactSessionStore.reset();
    compactSessionStore.upsert('ses_gatemsg', (state) => {
      state.providerID = 'test-provider';
      state.modelID = 'test-model';
      state.lastTokens = { input: 30000, output: 500, updatedAt: Date.now() };
    });
    compactMockSummarize.mockResolvedValue({});
    compactMockGet.mockResolvedValue({ data: { id: 'ses_gatemsg' } });
    compactMockMessages.mockResolvedValue({ data: [] });
    compactMockConfigProviders.mockResolvedValue({
      data: {
        providers: [
          { id: 'test-provider', models: { 'test-model': { limit: { context: 100000 } } } },
        ],
      },
    });

    const tool = createContextManageTool(
      compactClient,
      new Map(),
      new Map(),
      new Map(),
      new Map(),
      compactTestDir,
      new SessionStore(),
      undefined,
      undefined,
      { contextEnabled: false },
    );
    const execute = getExecute(tool);

    const result = await execute(
      { action: 'compact', session_id: 'wopal-task-gatemsg' },
      { sessionID: 'ses_main', sessionStore: compactSessionStore },
    );

    expect(compactMockSummarize).toHaveBeenCalledWith({
      path: { id: 'ses_gatemsg' },
      body: { auto: false },
      throwOnError: true,
    });
    expect(result).not.toContain('Parent agent will receive');
    expect(result).toContain('Context capability is disabled');
    vi.clearAllMocks();
  });

  it('D8: distill resolves wopal-task-xxx to the underlying session ID', async () => {
    const preview = vi.fn().mockResolvedValue({ title: null, candidates: [] });
    distillMockMessages.mockResolvedValue({ data: [{ info: { role: 'user' }, parts: [] }] });

    const tool = createDistillTool({ contextEnabled: true, distillEngine: { preview } });
    const execute = getExecute(tool);

    await execute(
      { action: 'distill', session_id: 'wopal-task-abc123' },
      { sessionID: 'ses_main', sessionStore: new SessionStore() },
    );

    expect(preview).toHaveBeenCalledTimes(1);
    expect(preview.mock.calls[0][0]).toBe('ses_abc123');
  });

  it('D9: cancel resolves wopal-task-xxx to the underlying session ID', async () => {
    setPendingConfirmation('ses_abc123', { title: null, candidates: [] });
    const tool = createDistillTool({ contextEnabled: true, distillEngine: {} });
    const execute = getExecute(tool);

    const result = await execute(
      { action: 'cancel', session_id: 'wopal-task-abc123' },
      { sessionID: 'ses_main', sessionStore: new SessionStore() },
    );

    expect(result).toContain('cancelled');
    expect(getPendingConfirmation('ses_abc123')).toBeUndefined();
  });
});
