import { test } from "node:test";
import assert from "node:assert/strict";
import { initial, run, mac } from "./engine.js";
const ping = "ping PC1 192.168.1.20";
function pair() {
  const s = initial();
  run(s, "ip PC2 192.168.1.20/24");
  return s;
}
test("first ping floods ARP and learns MACs, second uses cache", () => {
  const s = pair();
  run(s, "add pc");
  run(s, "connect PC3 SW1");
  assert.match(run(s, ping), /^Reply/);
  assert.deepEqual(s.trace[1].to, ["PC2", "PC3"]);
  assert.equal(s.tables.SW1[mac("PC1")], "Fa0/1");
  run(s, ping);
  assert.equal(s.trace.length, 4);
  assert.deepEqual(s.trace[1].to, ["PC2"]);
});
test("unreachable hosts", () => {
  const s = pair();
  run(s, "disconnect PC2");
  assert.match(run(s, ping), /No ARP/);
  assert.match(run(s, "ping PC1 10.1.1.1"), /No route/);
});
test("invalid addresses leave state unchanged", () => {
  const s = pair();
  for (const ip of [
    "192.168.1.10",
    "192.168.1.255",
    "192.168.1.0",
    "192.168.1.300",
  ])
    assert.throws(() => run(s, "ip PC2 " + ip + "/24"));
  assert.deepEqual(s, pair());
});
import { objective } from "./lesson.js";
test("lesson follows actual host configuration", () => {
  const s = initial();
  run(s, "ip PC2 192.168.1.37/24");
  assert.equal(objective(s, false).command, "ping PC1 192.168.1.37");
  run(s, "disconnect PC2");
  assert.equal(objective(s, false).action, "cable");
});
import { Console } from "./ios.js";
import { status, upgrade } from "./ports.js";
test("port allocation and migration are stable and exclusive", () => {
  const s = pair();
  delete s.cables;
  delete s.devices.SW1.ports;
  upgrade(s);
  assert.equal(s.cables[1].bp, "Fa0/2");
  run(s, "add pc");
  assert.throws(() => run(s, "connect PC3 SW1 Fa0/2"));
  assert.throws(() => run(s, "connect PC3 SW1 Gi0/2"));
  run(s, "connect PC3 SW1 Fa0/7 cross");
  assert.equal(status(s, "SW1", "Fa0/7"), "connected");
  run(s, "disconnect SW1 Fa0/7");
  assert.equal(status(s, "SW1", "Fa0/7"), "notconnect");
});
test("IOS mode boundaries, MAC learning, shutdown, startup and recovery", () => {
  const s = pair(),
    term = new Console(),
    ios = (line) => term.run(s, "SW1", line);
  assert.match(ios("conf t").output, /^%/);
  assert.equal(ios("enable").prompt, "Switch#");
  run(s, ping);
  assert.match(
    ios("show mac address-table").output,
    /0200.0000.0002 +DYNAMIC +Fa0\/2/,
  );
  ios("conf t");
  ios("hostname Lab");
  assert.equal(ios("interface FastEthernet 0/2").prompt, "Lab(config-if)#");
  ios("description Studio");
  ios("shutdown");
  assert.match(ios("do sh int status").output, /Studio +disabled/);
  assert.equal(s.tables.SW1[mac("PC2")], undefined);
  assert.match(run(s, ping), /Timed out/);
  ios("no shut");
  ios("end");
  ios("copy running-config startup-config");
  assert.match(ios("show startup-config").output, /description Studio/);
  assert.match(run(s, ping), /^Reply/);
});
test("uplinks learn on the receiving port and honor auto-MDIX", () => {
  const s = pair();
  run(s, "add switch");
  run(s, "disconnect PC2");
  run(s, "connect PC2 SW2 Fa0/4");
  run(s, "connect SW1 SW2 Gi0/1 Gi0/1 straight");
  assert.throws(() => run(s, "connect SW1 SW2 Fa0/3 Fa0/3 cross"), /Loops/);
  assert.match(run(s, ping), /^Reply/);
  assert.equal(s.tables.SW1[mac("PC2")], "Gi0/1");
  assert.equal(s.tables.SW2[mac("PC2")], "Fa0/4");
  for (const id of ["SW1", "SW2"]) {
    const t = new Console();
    for (const cmd of ["en", "conf t", "int gi0/1", "no mdix auto"])
      t.run(s, id, cmd);
  }
  assert.match(run(s, ping), /Timed out/);
  run(s, "disconnect SW1 Gi0/1");
  run(s, "connect SW1 SW2 Gi0/1 Gi0/1 cross");
  assert.match(run(s, ping), /^Reply/);
});
