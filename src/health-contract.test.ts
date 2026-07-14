import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

function fakeHealthPath(codexVersion: string): { home: string; path: string } {
  const home = mkdtempSync(join(tmpdir(), "codex-agent-health-"));
  const bin = join(home, "bin");
  mkdirSync(bin, { recursive: true });
  for (const [name, body] of [
    ["tmux", "#!/bin/sh\nexit 0\n"],
    ["codex", `#!/bin/sh\nprintf '%s\\n' 'codex-cli ${codexVersion}'\n`],
  ]) {
    const path = join(bin, name);
    writeFileSync(path, body);
    chmodSync(path, 0o755);
  }
  return { home, path: `${bin}:${process.env.PATH ?? ""}` };
}

function runHealth(codexVersion: string) {
  const fixture = fakeHealthPath(codexVersion);
  return Bun.spawnSync({
    cmd: [process.execPath, "src/cli.ts", "health"],
    cwd: process.cwd(),
    env: {
      ...process.env,
      HOME: fixture.home,
      PATH: fixture.path,
    },
    stdout: "pipe",
    stderr: "pipe",
  });
}

function text(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}

describe("health exact Codex CLI contract", () => {
  test("accepts the exact qualified Codex CLI release", () => {
    const result = runHealth("0.144.3");

    expect(result.exitCode).toBe(0);
    expect(text(result.stdout)).toContain("codex: codex-cli 0.144.3 (verified 0.144.3)");
    expect(text(result.stdout)).toContain("Status: Ready");
  });

  test("fails closed when the Codex CLI release drifts", () => {
    const result = runHealth("0.144.1");

    expect(result.exitCode).toBe(1);
    expect(text(result.stderr)).toContain(
      "codex CLI version mismatch: expected 0.144.3, found 0.144.1",
    );
    expect(text(result.stderr)).toContain("@openai/codex@0.144.3");
  });
});
