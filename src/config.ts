// Configuration for codex-agent

export const config = {
  // Exact Codex CLI release qualified with this orchestrator.
  codexCliVersion: "0.144.3",

  // Default model
  model: "gpt-5.6-sol",

  // Reasoning effort levels
  reasoningEfforts: ["low", "medium", "high", "xhigh"] as const,
  defaultReasoningEffort: "high" as const,

  // Codex service tiers exposed by the CLI. Fast maps to Priority processing.
  serviceTiers: ["fast", "flex"] as const,
  defaultServiceTier: "fast" as const,

  // Sandbox modes
  sandboxModes: ["read-only", "workspace-write", "danger-full-access"] as const,
  defaultSandbox: "workspace-write" as const,

  // Job storage directory
  jobsDir: `${process.env.HOME}/.codex-agent/jobs`,
  jobsIndexFile: `${process.env.HOME}/.codex-agent/jobs/index.json`,

  // Default inactivity timeout in minutes for running jobs
  defaultTimeout: 60,

  // Default number of jobs to show in listings
  jobsListLimit: 20,

  // tmux session prefix
  tmuxPrefix: "codex-agent",

};

export type ReasoningEffort = typeof config.reasoningEfforts[number];
export type SandboxMode = typeof config.sandboxModes[number];
export type ServiceTier = typeof config.serviceTiers[number];
