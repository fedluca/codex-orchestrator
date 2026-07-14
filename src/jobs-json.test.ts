import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { config } from "./config.ts";
import { buildPromptContext } from "./prompt-context.ts";
import { getJobsJson, getStatusJson, saveJob, type Job } from "./jobs.ts";
import { updateJobTurn } from "./watcher.ts";

const originalJobsDir = config.jobsDir;
const originalJobsIndexFile = config.jobsIndexFile;

function recentIso(offsetMs = 0): string {
  return new Date(Date.now() + offsetMs).toISOString();
}

function setTempJobsDir(): string {
  const root = mkdtempSync(join(tmpdir(), "codex-agent-jobs-json-"));
  config.jobsDir = join(root, ".codex-agent", "jobs");
  config.jobsIndexFile = join(config.jobsDir, "index.json");
  mkdirSync(config.jobsDir, { recursive: true });
  return root;
}

function jobFixture(overrides: Partial<Job> & Pick<Job, "id">): Job {
  return {
    id: overrides.id,
    status: "running",
    prompt: "Test prompt",
    model: "gpt-5.6-sol",
    reasoningEffort: "low",
    sandbox: "workspace-write",
    cwd: "/tmp/project",
    createdAt: recentIso(-2_000),
    startedAt: recentIso(-1_000),
    turnState: "working",
    ...overrides,
  };
}

beforeEach(() => {
  setTempJobsDir();
});

afterEach(() => {
  config.jobsDir = originalJobsDir;
  config.jobsIndexFile = originalJobsIndexFile;
});

describe("job JSON contract", () => {
  test("status JSON exposes compact derived state, usage, context, and actions", async () => {
    const promptContext = await buildPromptContext({
      taskPrompt: "Implement the thing.",
      includeMap: true,
      mapContent: ["---", "total_tokens: 9,094", "---", "", "# Map"].join("\n"),
      mapPath: "/tmp/project/docs/CODEBASE_MAP.md",
    });

    saveJob(
      jobFixture({
        id: "waiting",
        prompt: promptContext.prompt,
        promptContext: promptContext.accounting,
        promptEstimatedTokens: promptContext.accounting.estimatedTokens,
        promptBytes: promptContext.accounting.bytes,
        turnState: "idle",
        turnsCompleted: 1,
        lastAgentMessage: "Ready for parent input.",
        lastTurnCompletedAt: "2026-05-28T12:03:00.000Z",
      }),
    );
    writeFileSync(
      join(config.jobsDir, "waiting.log"),
      "Token usage: total=13,645 input=13,640 (+ 5,504 cached) output=5",
    );

    const payload = getStatusJson("waiting");

    expect(payload?.schema_version).toBe("codex-agent.job.v1");
    expect(payload?.job).toMatchObject({
      id: "waiting",
      schema_version: "codex-agent.job.v1",
      orchestration_state: "WAITING",
      status: "running",
      process_state: "running",
      turn_state: "idle",
      blocker_kind: null,
      turns_completed: 1,
      last_message: "Ready for parent input.",
      usage: {
        total: 13645,
        input: 13640,
        cached_input: 5504,
        output: 5,
      },
      actions: {
        recommended_next: "send_or_close",
      },
    });
    expect(payload?.job.context).toMatchObject({
      prompt_estimated_tokens: promptContext.accounting.estimatedTokens,
      prompt_bytes: promptContext.accounting.bytes,
      map: {
        included: true,
        path: "/tmp/project/docs/CODEBASE_MAP.md",
        estimated_tokens: promptContext.accounting.map.estimatedTokens,
        cartographer_total_tokens: 9094,
      },
    });
    expect(payload?.job.context?.components.map((component) => component.kind)).toEqual([
      "map_wrapper",
      "codebase_map",
      "task_prompt",
    ]);

    const savedJob = JSON.parse(readFileSync(join(config.jobsDir, "waiting.json"), "utf-8"));
    expect(savedJob.usage).toEqual({
      total: 13645,
      input: 13640,
      cached_input: 5504,
      output: 5,
    });
  });

  test("jobs JSON limit returns exactly N entries unless all is passed", () => {
    for (let index = 0; index < 5; index += 1) {
      saveJob(
        jobFixture({
          id: `job-${index}`,
          createdAt: recentIso(index * 2_000),
          startedAt: recentIso(index * 2_000 + 1_000),
        }),
      );
    }

    const limited = getJobsJson({ limit: 3 });
    const all = getJobsJson({ all: true, limit: 3 });

    expect(limited.jobs).toHaveLength(3);
    expect(all.jobs).toHaveLength(5);
    expect(limited.jobs.every((job) => job.schema_version === "codex-agent.job.v1")).toBe(true);
    expect(limited.jobs.every((job) => job.orchestration_state === "WORKING")).toBe(true);
    expect(limited.jobs.every((job) => job.actions.recommended_next === "await_turn")).toBe(true);
  });

  test("turn completion update keeps turnsCompleted in sync with legacy turnCount", () => {
    saveJob(
      jobFixture({
        id: "notify",
        turnState: "working",
        turnsCompleted: 0,
        turnCount: 0,
      }),
    );

    updateJobTurn("notify", {
      turnId: "turn-1",
      lastAgentMessage: "OK",
      timestamp: "2026-05-28T12:04:00.000Z",
    });

    const job = JSON.parse(readFileSync(join(config.jobsDir, "notify.json"), "utf-8"));

    expect(job.turnState).toBe("idle");
    expect(job.turnCount).toBe(1);
    expect(job.turnsCompleted).toBe(1);
    expect(job.lastAgentMessage).toBe("OK");
    expect(job.lastTurnCompletedAt).toBe("2026-05-28T12:04:00.000Z");
  });
});
