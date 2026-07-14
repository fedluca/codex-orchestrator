import { describe, expect, test } from "bun:test";
import { buildCodexArgs } from "./tmux.ts";

describe("codex launch args", () => {
  test("read-only sandbox is launched truthfully without bypass", () => {
    const args = buildCodexArgs({
      model: "gpt-5.6-sol",
      reasoningEffort: "low",
      serviceTier: "fast",
      sandbox: "read-only",
      notifyHook: "/tmp/notify-hook.ts",
      jobId: "job-readonly",
    });

    expect(args).toContain("--sandbox 'read-only'");
    expect(args).toContain("--ask-for-approval 'never'");
    expect(args).toContain("-c 'service_tier=\"fast\"'");
    expect(args).not.toContain("--dangerously-bypass-approvals-and-sandbox");
  });

  test("workspace-write sandbox is launched truthfully without bypass", () => {
    const args = buildCodexArgs({
      model: "gpt-5.6-sol",
      reasoningEffort: "medium",
      serviceTier: "flex",
      sandbox: "workspace-write",
      notifyHook: "/tmp/notify-hook.ts",
      jobId: "job-write",
    });

    expect(args).toContain("--sandbox 'workspace-write'");
    expect(args).toContain("-c 'service_tier=\"flex\"'");
    expect(args).not.toContain("--dangerously-bypass-approvals-and-sandbox");
  });

  test("rejects malicious model text before building a shell command", () => {
    expect(() =>
      buildCodexArgs({
        model: `gpt-5.6-sol"; touch /tmp/codex-agent-pwn #`,
        reasoningEffort: "low",
        serviceTier: "fast",
        sandbox: "workspace-write",
        notifyHook: "/tmp/notify-hook.ts",
        jobId: "job-pwn",
      }),
    ).toThrow(/Invalid Codex model name/);
  });

  test("rejects an unsupported service tier before building a shell command", () => {
    expect(() =>
      buildCodexArgs({
        model: "gpt-5.6-sol",
        reasoningEffort: "high",
        serviceTier: "priority",
        sandbox: "workspace-write",
        notifyHook: "/tmp/notify-hook.ts",
        jobId: "job-tier",
      }),
    ).toThrow(/Invalid Codex service tier/);
  });
});
