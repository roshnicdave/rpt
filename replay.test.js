import { test } from "node:test";
import assert from "node:assert/strict";
import { Replay } from "./replay.js";

test("pause freezes progress and resume preserves it", () => {
  const r = new Replay();
  r.play(0);
  r.toggle(0.9, 8);
  assert.equal(r.position(100), 1.5);
  r.toggle(100, 8);
  assert.equal(Math.floor(r.position(100.4)), 2);
});
test("review from either end and restart on new ping", () => {
  const r = new Replay();
  r.step(7, 4, -1);
  assert.equal(r.position(9), 3.5);
  r.step(9, 4, 1);
  assert.equal(r.position(10), 3.5);
  r.play(10);
  assert.equal(r.position(10), 0);
  r.step(20, 4, 1);
  assert.equal(r.position(21), 0.5);
  r.toggle(21, 4);
  r.toggle(25, 4);
  assert.equal(r.position(25), 0);
});
