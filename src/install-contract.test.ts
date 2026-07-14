import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";

function writeExecutable(path: string, body: string): void {
  writeFileSync(path, body);
  chmodSync(path, 0o755);
}

function runCheckCodex(initialVersion: string, upgradedVersion = "0.144.3") {
  const root = mkdtempSync(join(tmpdir(), "codex-agent-install-"));
  const bin = join(root, "bin");
  mkdirSync(bin, { recursive: true });
  writeExecutable(
    join(bin, "codex"),
    [
      "#!/bin/sh",
      `if [ -f '${join(root, "upgraded")}' ]; then`,
      `  echo 'codex-cli ${upgradedVersion}'`,
      "else",
      `  echo 'codex-cli ${initialVersion}'`,
      "fi",
      "",
    ].join("\n"),
  );
  writeExecutable(
    join(bin, "npm"),
    [
      "#!/bin/sh",
      `printf '%s\\n' \"$*\" > '${join(root, "npm.args")}'`,
      `touch '${join(root, "upgraded")}'`,
      "",
    ].join("\n"),
  );

  const result = Bun.spawnSync({
    cmd: [
      "bash",
      "-c",
      "source plugins/codex-orchestrator/scripts/install.sh; check_codex",
    ],
    cwd: process.cwd(),
    env: {
      ...process.env,
      HOME: root,
      PATH: `${bin}:${process.env.PATH ?? ""}`,
    },
    stdout: "pipe",
    stderr: "pipe",
  });
  return { result, root };
}

describe("installer exact Codex CLI contract", () => {
  test("upgrades a mismatched existing Codex CLI with an exact npm pin", () => {
    const { result, root } = runCheckCodex("0.144.1");

    expect(result.exitCode).toBe(0);
    expect(readFileSync(join(root, "npm.args"), "utf8").trim()).toBe(
      "install -g @openai/codex@0.144.3",
    );
    expect(existsSync(join(root, "upgraded"))).toBe(true);
  });

  test("does not reinstall an already exact Codex CLI", () => {
    const { result, root } = runCheckCodex("0.144.3");

    expect(result.exitCode).toBe(0);
    expect(existsSync(join(root, "npm.args"))).toBe(false);
    expect(existsSync(join(root, "upgraded"))).toBe(false);
  });

  test("fails when npm does not produce the exact qualified release", () => {
    const { result, root } = runCheckCodex("0.144.1", "0.144.2");

    expect(result.exitCode).toBe(1);
    expect(readFileSync(join(root, "npm.args"), "utf8").trim()).toBe(
      "install -g @openai/codex@0.144.3",
    );
    expect(new TextDecoder().decode(result.stdout)).toContain(
      "expected 0.144.3, found 0.144.2",
    );
  });
});
