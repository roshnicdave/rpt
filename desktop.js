import { initial, run, mac } from "./engine.js";
import { objective, lesson } from "./lesson.js";
import { art } from "./art.js";
import { Replay } from "./replay.js";
const replay = new Replay();
let s,
  passed,
  mode = "",
  input = "",
  msg = "",
  drag,
  link = "",
  now = 0,
  zoom = 1,
  selected = "",
  until = 0;
const icons = { pc: art(true), switch: art(false) };
function notify(text) {
  msg = text;
  until = now + 4;
}
globalThis.loadSession = (data) => {
  const saved = data ? JSON.parse(data) : { state: initial() };
  s = saved.state;
  passed = saved.passed;
  if (!s.devices[selected]) selected = "";
  if (drag && !s.devices[drag.id]) drag = null;
  if (saved.lastPing && saved.lastPing !== lastPing)
    replay.play(now, Math.max(0, (Date.now() - saved.lastPing) / 1000));
  lastPing = saved.lastPing;
};
let lastPing;
globalThis.snapshot = () => JSON.stringify({ state: s, passed, lastPing });
globalThis.command = (line) => {
  try {
    const result = run(s, line);
    const [cmd] = line.split(/\s+/);
    if (cmd === "ip" && mode !== "console") selected = "";
    if (cmd === "ping") {
      replay.play(now);
      lastPing = Date.now();
      passed =
        objective(s, false).command === line && result.startsWith("Reply");
      notify(result);
      until += s.trace.length * 0.6;
    } else if (!["show", "help", "arp", "mac", "move"].includes(cmd)) {
      passed = false;
      lastPing = 0;

      msg = "";
    }
    if (!s.devices[selected]) selected = "";
    if (drag && !s.devices[drag.id]) drag = null;
    if (mode === "console") notify(result);
    return JSON.stringify({ result, state: s });
  } catch (e) {
    notify(e.message);
    return JSON.stringify({ error: e.message });
  }
};
const ink = 0xffeedf,
  muted = 0xc6abb7,
  orange = 0xff9b38,
  base = 0x291a24,
  edge = 0x503643;
const box = (x, y, w, h, c) => paint(0, x, y, w, h, c);
const text = (t, x, y, c = ink, size = 16, center = false) =>
  paint(2, x, y, size, +center, c, String(t));
globalThis.frame = (raw) => {
  const fields = raw.split(" "),
    [W, H, x, y, click, down, t] = fields.splice(0, 7).map(Number);
  now = t;
  let out = "";
  const w = W - (selected ? 260 : 0);
  const hit = (a, b, c, d) => x >= a && x < a + c && y >= b && y < b + d;
  function button(label, a, b, width, color = ink) {
    const hover = hit(a, b, width, 34);
    if (hover) paint(4, a, b, width, 34, edge);
    text(label, a + width / 2, b + 8, color, 16, true);
    return hover && click;
  }
  function select(id) {
    selected = id;
    mode = "";
    input = s.devices[id]?.ip || "";
    msg = "";
  }
  const pos = (id) => {
    const v = s.devices[id];
    return [
      w * (0.5 + zoom * (v.x / 100 - 0.5)),
      H * (0.5 + zoom * (v.y / 100 - 0.5)),
    ];
  };
  for (let i = 12; i < w; i += 22)
    for (let j = 68; j < H; j += 22) box(i, j, 1.5, 1.5, edge);
  for (const [a, b] of Object.entries(s.links))
    paint(1, ...pos(a), ...pos(b), 0x926357);
  const progress = replay.position(t),
    step = s.trace[Math.floor(progress)];
  if (step) {
    const [a, b] = pos(step.from);
    for (const dest of step.to) {
      const [c, d] = pos(dest),
        k = progress % 1;
      paint(3, a + (c - a) * k, b + (d - b) * k, 6, 0, orange);
    }
  }
  const z = Math.min(w / 560, H / 380, 2) * zoom;
  let picked = "";
  for (const [id, v] of Object.entries(s.devices)) {
    const [a, b] = pos(id);
    const hot = hit(a - 32 * z, b - 24 * z, 64 * z, 48 * z + 38);
    if (hot && click && y > 104 && y < H - 84) picked = id;
    for (const [dx, dy, dw, dh, c] of icons[v.kind])
      box(
        Math.round(a + (dx - 32) * z),
        Math.round(b + (dy - 24) * z),
        Math.ceil(dw * z),
        Math.ceil(dh * z),
        parseInt(c, 16),
      );
    text(
      id,
      a,
      b + 24 * z + 4,
      hot || selected === id ? orange : ink,
      16,
      true,
    );
    if (v.ip) text(v.ip.split("/")[0], a, b + 24 * z + 25, muted, 14, true);
  }
  if (picked) {
    if (mode === "cable") {
      if (!link) link = picked;
      else {
        out =
          "connect " +
          (s.devices[link].kind === "pc"
            ? link + " " + picked
            : picked + " " + link);
        link = "";
        mode = "";
      }
    } else drag = { id: picked, x, y };
  }
  if (drag) {
    if (Math.hypot(x - drag.x, y - drag.y) > 5) drag.moved = true;
    if (drag.moved) {
      const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
      out = `move ${drag.id} ${clamp(50 + ((x / w - 0.5) * 100) / zoom, 10, 90)} ${clamp(50 + ((y / H - 0.5) * 100) / zoom, 25, 72)}`;
    } else if (!down) select(drag.id);
    if (!down) drag = null;
  }
  box(0, 0, W, 54, base);
  text("rpt", 22, 15, orange, 21);
  text("/    " + lesson.title, 69, 18, muted);
  if (button("Reset", W - 224, 10, 70, muted)) mode = "reset";
  if (button(">_", W - 135, 10, 52)) {
    select("");
    mode = "console";
    input = "";
  }
  if (button("?", W - 64, 10, 44)) mode = mode === "hint" ? "" : "hint";
  const task = objective(s, passed);
  if (button(task.label + "  >", 12, 66, 144, orange)) {
    if (task.device) select(task.device);
    else if (task.command) out = task.command;
    else {
      mode = task.action;
      link = "";
    }
  }
  if (s.trace.length && mode !== "reset" && mode !== "console") {
    const count = s.trace.length;
    const action = !step ? "Replay" : replay.held === null ? "Pause" : "Play";
    if (button("<", w - 202, 66, 34, muted)) replay.step(t, count, -1);
    if (button(action, w - 168, 66, 72)) replay.toggle(t, count);
    if (button(">", w - 96, 66, 34, muted)) replay.step(t, count, 1);
    text(
      Math.min(count, Math.floor(progress) + 1) + "/" + count,
      w - 54,
      76,
      muted,
      14,
    );
  }
  if (mode === "reset" && button("Confirm reset", W - 225, 60, 144, orange)) {
    out = "reset";
    select("");
    zoom = 1;
  }
  if (mode === "hint") text(task.hint, w / 2, 112, muted, 14, true);
  const controls = ["+ PC", "+ Switch", "Cable", "-", "+"];
  paint(4, w / 2 - 179, H - 66, 358, 48, base);
  controls.forEach((v, i) => {
    if (
      button(
        v,
        w / 2 - 175 + i * 70,
        H - 59,
        70,
        mode === "cable" && i === 2 ? orange : ink,
      )
    ) {
      if (i < 2) out = "add " + (i ? "switch" : "pc");
      else if (i === 2) {
        link = "";
        mode = mode === "cable" ? "" : "cable";
      } else zoom = Math.max(0.7, Math.min(1.2, zoom + (i === 3 ? -0.1 : 0.1)));
    }
  });
  let enter = false;
  if (mode === "console" || selected)
    for (const ch of fields.join(" ")) {
      if (ch === "\b") input = input.slice(0, -1);
      else if (ch === "\n") enter = true;
      else if (input.length < 64) input += ch;
    }
  if (selected) {
    const v = s.devices[selected],
      pc = v.kind === "pc";
    box(w, 54, 260, H - 54, base);
    text(selected, w + 20, 80, ink, 20);
    if (button("x", W - 53, 70, 40)) {
      select("");
      return "";
    }
    if (pc) {
      text(mac(selected), w + 20, 113, muted, 14);
      text("IPv4 / prefix", w + 20, 155);
      paint(4, w + 16, 185, 228, 38, 0x21131d);
      text(
        input ? input + "|" : lesson.suggestions[selected] || "|",
        w + 24,
        195,
        input ? ink : muted,
      );
      if (button("Apply", w + 16, 230, 90, orange) || enter) {
        out = "ip " + selected + " " + input;
      }
      if (s.links[selected] && button("Disconnect", w + 112, 230, 120, muted))
        out = "disconnect " + selected;
    }
    text(pc ? "ARP cache" : "MAC table", w + 20, 284, muted);
    Object.entries((pc ? s.arp : s.tables)[selected] || {})
      .slice(0, 4)
      .forEach(([a, b], i) =>
        text(a + "   " + b, w + 20, 314 + 24 * i, ink, 12),
      );
    if (button("Remove", w + 16, H - 60, 90, muted)) out = "remove " + selected;
  }
  if (mode === "console") {
    box(0, H - 74, W, 74, base);
    text("> " + input + "|", 25, H - 48);
    if (enter) {
      out = input;
      input = "";
    }
    if (button("x", W - 54, H - 55, 42)) select("");
  }
  const label =
    (mode !== "console" && step?.label.replace(" · ", "  -  ")) ||
    (mode === "cable"
      ? link
        ? link + "  >  ..."
        : "Select devices"
      : t < until
        ? msg
        : "");
  if (label)
    label
      .split("\n")
      .slice(0, 6)
      .reverse()
      .forEach((line, i) =>
        text(line, w / 2, H - 103 - 19 * i, orange, 15, true),
      );
  return out;
};
