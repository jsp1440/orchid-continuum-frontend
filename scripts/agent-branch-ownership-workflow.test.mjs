// Regression: the ownership workflow must record detector exit codes under `bash -e`.
//
// GitHub Actions runs a `run:` step without a `shell:` key as `bash -e {0}`,
// and `set -uo pipefail` does not clear `-e`. A bare detector call followed by
// `rc=$?` aborted the step on a violation (exit 1) before the status was
// recorded: `violated` was never written, the label/comment step was skipped,
// and later pull requests in the same run were not checked. These tests run
// the workflow's real `detect` step under `bash -e` with a stub detector.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, existsSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workflow = readFileSync(path.join(root, ".github/workflows/agent-branch-ownership.yml"), "utf8");

function detectScript() {
  const lines = workflow.split("\n");
  const idLine = lines.findIndex((line) => /^\s+id: detect\s*$/.test(line));
  expect(idLine).toBeGreaterThan(-1);
  const stepIndent = lines[idLine].match(/^\s*/)[0].length;
  let runLine = -1;
  for (let i = idLine + 1; i < lines.length; i += 1) {
    const indent = lines[i].match(/^\s*/)[0].length;
    if (lines[i].trim() && indent < stepIndent) break;
    expect(lines[i]).not.toMatch(/^\s+shell:/); // the test assumes the Actions default shell
    if (/^\s+run: \|\s*$/.test(lines[i])) {
      runLine = i;
      break;
    }
  }
  expect(runLine).toBeGreaterThan(-1);
  const body = [];
  let bodyIndent = null;
  for (let i = runLine + 1; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim()) {
      const indent = line.match(/^\s*/)[0].length;
      if (bodyIndent === null) bodyIndent = indent;
      if (indent < bodyIndent) break;
    }
    body.push(line.slice(bodyIndent ?? 0));
  }
  return body.join("\n");
}

const STUB = `import os, sys
args = sys.argv[1:]
ref = args[args.index("--head-ref") + 1]
codes = dict(item.split("=", 1) for item in os.environ["STUB_CODES"].split(","))
with open(os.environ["STUB_LOG"], "a") as log:
    log.write(ref + "\\n")
sys.exit(int(codes[ref]))
`;

function run(codes) {
  const tmp = mkdtempSync(path.join(tmpdir(), "ownership-"));
  const runnerTemp = path.join(tmp, "runner");
  const work = path.join(runnerTemp, "ownership");
  mkdirSync(work, { recursive: true });
  writeFileSync(path.join(runnerTemp, "agent_branch_ownership.py"), STUB);
  const refs = Object.keys(codes);
  writeFileSync(
    path.join(work, "targets.tsv"),
    refs.map((ref, i) => `${101 + i}\t${ref}\tjsp1440/x\tabc\t1\tcheck`).join("\n") + "\n",
  );
  const output = path.join(tmp, "github_output");
  writeFileSync(output, "");
  const log = path.join(tmp, "stub.log");
  const script = path.join(tmp, "detect.sh");
  writeFileSync(script, detectScript());
  const python = execFileSync("bash", ["-c", "command -v python3"], { encoding: "utf8" }).trim();
  const bin = path.join(tmp, "bin");
  mkdirSync(bin);
  symlinkSync(python, path.join(bin, "python3"));
  // Exactly how Actions invokes a run step with no `shell:` key.
  const proc = spawnSync("bash", ["-e", script], {
    encoding: "utf8",
    env: {
      PATH: `${bin}:/usr/bin:/bin`,
      RUNNER_TEMP: runnerTemp,
      GITHUB_OUTPUT: output,
      ACTOR: "claude",
      REPOSITORY: "jsp1440/x",
      RUN_URL: "https://example.invalid/run",
      STUB_CODES: refs.map((ref) => `${ref}=${codes[ref]}`).join(","),
      STUB_LOG: log,
    },
  });
  const violationsFile = path.join(work, "violations.txt");
  return {
    rc: proc.status,
    out: readFileSync(output, "utf8"),
    violations: existsSync(violationsFile) ? readFileSync(violationsFile, "utf8").split(/\s+/).filter(Boolean) : [],
    checked: existsSync(log) ? readFileSync(log, "utf8").split(/\s+/).filter(Boolean) : [],
  };
}

describe("agent-branch-ownership detect step under bash -e", () => {
  it("passes clean branches and records no violation", () => {
    const r = run({ "claude/a": 0, "claude/b": 0 });
    expect(r.rc).toBe(0);
    expect(r.out).toContain("violated=0");
    expect(r.violations).toEqual([]);
    expect(r.checked).toEqual(["claude/a", "claude/b"]);
  });

  it("records and reports a violation and keeps checking later pull requests", () => {
    const r = run({ "claude/a": 1, "claude/b": 0 });
    // The step succeeds so labelling runs; "Fail on violation" then fails the job.
    expect(r.rc).toBe(0);
    expect(r.out).toContain("violated=1");
    expect(r.violations).toEqual(["101"]);
    expect(r.checked).toEqual(["claude/a", "claude/b"]);
  });

  it("fails the step on a detector error", () => {
    const r = run({ "claude/a": 2, "claude/b": 0 });
    expect(r.rc).toBe(2);
    expect(r.out).not.toContain("violated=");
    expect(r.checked).toEqual(["claude/a"]);
  });
});
