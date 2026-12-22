import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { once } from "node:events";
const exe = process.argv[2];
const dir = mkdtempSync(join(tmpdir(), "rpt-"));
const env = { ...process.env, RPT_HOME: dir };
const proc = spawn(exe, ["--stdio"], { env });
const lines = createInterface({ input: proc.stdout });
async function run(command) {
  const pending = once(lines, "line");
  proc.stdin.write(command + "\n");
  return JSON.parse((await pending)[0]);
}
try {
  assert.equal((await run("show")).state.devices.PC2.ip, undefined);
  execFileSync(exe, ["ip", "PC2", "192.168.1.37/24"], { env });
  const ping = await run("ping PC1 192.168.1.37");
  assert.equal(ping.result, "Reply from 192.168.1.37");
  assert.equal(ping.state.trace.length, 8);
  const cached = JSON.parse(
    execFileSync(exe, ["ping", "PC1", "192.168.1.37"], { env }),
  );
  assert.equal(cached.state.trace.length, 4);
} finally {
  proc.stdin.end();
  await once(proc, "exit");
  rmSync(dir, { recursive: true });
}
