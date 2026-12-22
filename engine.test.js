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
  assert.equal(s.tables.SW1[mac("PC1")], "PC1");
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
