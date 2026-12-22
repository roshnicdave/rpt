import { initial, run } from "./engine.js";
import { createInterface } from "node:readline";
const state = initial();
for await (const line of createInterface({ input: process.stdin })) {
  try {
    console.log(JSON.stringify({ result: run(state, line), state }));
  } catch (e) {
    console.log(JSON.stringify({ error: e.message }));
  }
}
