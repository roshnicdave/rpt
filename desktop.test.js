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
  const line = frame("1080 720 " + x + " " + y + " " + click + " 0 2 " + keys);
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
