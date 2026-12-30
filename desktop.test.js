import test from "node:test";
import assert from "node:assert/strict";
import "./desktop.js";
let visible = [];
globalThis.paint = (...args) => {
  if (args[6]) visible.push(args[6]);
};
const state = () => JSON.parse(snapshot()).state;
function press(keys = "", x = 0, y = 0, click = 0) {
  visible = [];
  const line = frame(
    "1080 720 " + x + " " + y + " " + click + " 0 2 0 0 0 0 " + keys,
  );
  if (line) {
    const data = JSON.parse(command(line));
    assert.equal(data.error, undefined, line);
    return data.result;
  }
}
test("keyboard-only lab, disconnect, rewire, and inspect live IOS output", () => {
  loadSession("");
  press("\n");
  press("192.168.1.20/24\n");
  assert.match(press("\n"), /^Reply/);
  press("\t\n");
  press("\x02");
  press("d");
  assert.equal(state().links.PC2, undefined);
  press("\n");
  press("\t\t\t\n");
  press("5");
  press("\n");
  assert.equal(state().cables.at(-1).ap, "Fa0/5");
  press("\ti");
  assert.equal(press("ena\t\n").prompt, "Switch#");
  press("conf t\n");
  press("int fa0/5\n");
  press("shut\n");
  assert.match(press("do sh int status\n").output, /Fa0\/5 +disabled/);
  press("no shut\n");
  press("\x1a");
  assert.match(press("sh int status\n").output, /Fa0\/5 +connected/);
  press("\x1b");
  assert.match(press("\n"), /^Reply/);
  press("", 540, 202, 1);
  press("", 540, 202);
  assert.ok(visible.includes("Fa0/5"));
});
function pointer(
  x,
  y,
  { click = 0, down = 0, shift = 0, dx = 0, dy = 0, pinch = 0 } = {},
) {
  visible = [];
  const line = frame(
    [1080, 720, x, y, click, down, 2, shift, dx, dy, pinch, ""].join(" "),
  );
  if (line) assert.equal(JSON.parse(command(line)).error, undefined);
}
test("pan and pinch at PC1 keep device positions and drag targets aligned", () => {
  loadSession("");
  const before = state();
  pointer(300, 480, { dx: 48, dy: -42 });
  pointer(350, 440, { pinch: Math.log(2) });
  assert.deepEqual(state(), before);
  pointer(350, 440, { click: 1, down: 1 });
  pointer(458, 440);
  assert.equal(state().devices.PC1.x, 33);
  press("0");
  pointer(356, 482, { click: 1, shift: 1 });
  assert.ok(visible.includes("1 selected   Esc"));
});
test("Shift toggles, box selection and group drag leave wiring intact", () => {
  loadSession("");
  const before = state();
  for (const x of [302, 778, 778]) pointer(x, 482, { click: 1, shift: 1 });
  assert.ok(visible.includes("1 selected   Esc"));
  pointer(210, 380, { click: 1, down: 1, shift: 1 });
  pointer(870, 540, { shift: 1 });
  assert.ok(visible.includes("2 selected   Esc"));
  pointer(302, 482, { click: 1, down: 1 });
  pointer(410, 554);
  assert.deepEqual(state().cables, before.cables);
  assert.equal(state().devices.PC1.x, 38);
  assert.equal(state().devices.PC2.x, 82);
  assert.equal(state().devices.PC2.y, 77);
  assert.equal(state().devices.SW1.x, 50);
  press("\x1b");
  press("");
  assert.ok(!visible.some((t) => t.includes("selected")));
});
test("a group stops as a unit at the edge and invalid moves are atomic", () => {
  loadSession("");
  const before = state();
  assert.ok(JSON.parse(command("translate PC1,missing 5 10")).error);
  assert.deepEqual(state(), before);
  command("translate PC1,PC2 200 0");
  assert.equal(state().devices.PC2.x - state().devices.PC1.x, 44);
});
test("Shift selection recolors the device without drawing a surrounding rectangle", () => {
  loadSession("");
  const previous = globalThis.paint;
  const paints = [];
  globalThis.paint = (...args) => paints.push(args);
  try {
    pointer(302, 482, { click: 1, shift: 1 });
    paints.length = 0;
    pointer(0, 0);
    assert.ok(
      paints.some(
        ([type, x, y, w, h, c]) => type === 0 && c === 0x93ebcf && x < 350,
      ),
    );
    assert.ok(
      !paints.some(
        ([type, x, y]) =>
          [4, 7].includes(type) && x < 340 && y > 390 && y < 530,
      ),
    );
  } finally {
    globalThis.paint = previous;
  }
});
test("two lab slots survive a restart without overwriting the original network", () => {
  loadSession("");
  command("add switch");
  press("l");
  assert.equal(state().lab, "trunk");
  assert.match(press("\n"), /No ARP/);
  for (const c of [
    "enable",
    "configure terminal",
    "interface gi0/1",
    "switchport trunk allowed vlan add 10",
  ])
    command("ios SW2 " + c);
  assert.match(press("\n"), /^Reply/);
  assert.ok(JSON.parse(snapshot()).passed);
  const save = snapshot();
  loadSession("");
  loadSession(save);
  press("l");
  assert.equal(state().lab, "first");
  assert.ok(state().devices.SW2);
  assert.equal(state().devices.PC2.ip, undefined);
  press("l");
  assert.ok(JSON.parse(snapshot()).passed);
});
