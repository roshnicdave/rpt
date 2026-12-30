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
  assert.equal((await run("ios SW1 en")).result.prompt, "Switch#");
  await run("ios SW1 conf t");
  await run("ios SW1 int fa0/2");
  await run("ios SW1 shutdown");
  const down = JSON.parse(
    execFileSync(exe, ["ping", "PC1", "192.168.1.37"], { env }),
  );
  assert.match(down.result, /Timed out/);
  await run("ios SW1 no shutdown");
  assert.match((await run("ping PC1 192.168.1.37")).result, /Reply/);
  await run("lab trunk");
  assert.match((await run("ping PC1 192.168.10.12")).result, /No ARP/);
  assert.match((await run("ping PC3 192.168.20.12")).result, /Reply/);
  for (const cmd of [
    "enable",
    "configure terminal",
    "interface gi0/1",
    "switchport trunk allowed vlan add 10",
  ])
    await run("ios SW2 " + cmd);
  assert.match((await run("ping PC1 192.168.10.12")).result, /Reply/);
  assert.equal(
    (await run("lab first")).state.devices.PC2.ip,
    "192.168.1.37/24",
  );
} finally {
  proc.stdin.end();
  await once(proc, "exit");
  rmSync(dir, { recursive: true });
}
