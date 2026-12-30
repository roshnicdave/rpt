import test from "node:test";
import assert from "node:assert/strict";
import { initial, run, verified } from "./engine.js";
import { trunkLab } from "./lesson.js";
import { Console } from "./ios.js";
import { updateList } from "./vlan.js";
const design = "ping PC1 192.168.10.12",
  sales = "ping PC3 192.168.20.12";
function cli(s, id = "SW1") {
  const session = new Console();
  const ios = (cmd) => session.run(s, id, cmd).output;
  ios("enable");
  ios("conf t");
  return ios;
}
test("a trunk filters inbound tagged traffic even with the link up", () => {
  const s = initial(trunkLab),
    ios = cli(s, "SW2");
  assert.match(run(s, sales), /^Reply/);
  assert.match(run(s, design), /No ARP/);
  assert.equal(s.trace.at(-1).tag, 10);
  ios("interface gi0/1");
  ios("switchport trunk allowed vlan add 10");
  assert.match(ios("do show int trunk"), /10,20/);
  assert.match(run(s, design), /^Reply/);
  assert.ok(verified(s));
  assert.match(
    ios("do show mac address-table"),
    /10 +0200.0000.0001 +DYNAMIC +Gi0\/1/,
  );
  ios("switchport trunk allowed vlan 10");
  assert.match(run(s, design), /^Reply/);
  assert.equal(verified(s), false);
  assert.match(run(s, sales), /Timed out/);
});
test("access isolation, deletion, and reactivation", () => {
  const s = initial(),
    ios = cli(s);
  run(s, "ip PC2 192.168.1.20/24");
  const ping = "ping PC1 192.168.1.20";
  ios("vlan 37");
  ios("name Studio");
  ios("exit");
  ios("int fa0/1");
  ios("switchport mode access");
  ios("switchport access vlan 37");
  assert.match(run(s, ping), /No ARP/);
  ios("int fa0/2");
  ios("switchport access vlan 37");
  assert.match(ios("do show vlan brief"), /37 +Studio +active +Fa0\/1, Fa0\/2/);
  assert.match(run(s, ping), /^Reply/);
  ios("exit");
  ios("no vlan 37");
  assert.match(ios("do show interfaces status"), /Fa0\/1 +inactive/);
  assert.match(run(s, ping), /Timed out/);
  ios("vlan 37");
  assert.match(run(s, ping), /^Reply/);
});
test("native traffic crosses untagged and is classified by the receiver", () => {
  const s = initial(trunkLab);
  for (const id of ["SW1", "SW2"]) {
    const ios = cli(s, id);
    ios("int gi0/1");
    ios("switchport trunk native vlan 10");
    ios("no switchport trunk allowed vlan");
  }
  assert.match(run(s, design), /^Reply/);
  assert.deepEqual(s.trace[1].tags, [null]);
  assert.equal(s.trace[2].vlan, 10);
  assert.match(run(s, sales), /^Reply/);
  assert.deepEqual(s.trace[1].tags, [20]);
});
test("allowed lists reject invalid ranges without partially applying them", () => {
  assert.equal(updateList("1-4094", "remove", "2-19,21"), "1,20,22-4094");
  assert.equal(updateList("none", "add", "11,10,12,30"), "10-12,30");
  const s = initial(trunkLab),
    ios = cli(s);
  ios("int gi0/1");
  for (const arg of ["0", "20-1", "4095", "10,,20", "remove 1-3,x"]) {
    assert.match(ios("switchport trunk allowed vlan " + arg), /^%/);
    assert.equal(s.devices.SW1.ports["Gi0/1"].allowed, "10,20");
  }
});
