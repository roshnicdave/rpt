import { Camera } from "./camera.js";
const camera = new Camera(),
  group = new Set();
let background;
import { Console } from "./ios.js";
import { upgrade, cableAt, peer, up, ports } from "./ports.js";
import { inspector, terminal, newCable, patchPanel } from "./panels.js";
let chosenPort = 0,
  pinned = "",
  replaceInput = false;
const sessions = new Map(),
  entry = { value: "" };
let patch,
  focus = "",
  iosId = "";
function getTerm(id) {
  if (!sessions.has(id)) sessions.set(id, new Console());
  return sessions.get(id);
}
import { initial, run, mac, help, verified } from "./engine.js";
import { objective, lesson, trunkLab } from "./lesson.js";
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
  selected = "",
  until = 0;
const mint = 0x93ebcf;
const palette = {
  372332: 0x18363a,
  996465: 0x408881,
  ffcda1: 0xd7fff0,
  eaa883: mint,
  f3bb91: 0xb8f4de,
  ffaf53: mint,
  "46303a": 0x1b383b,
  392633: 0x253e41,
  "85545a": 0x317570,
};
const icons = { pc: art(true), switch: art(false) };
function notify(text) {
  msg = text;
  until = now + 4;
}
let otherLab;
function clearView() {
  sessions.clear();
  group.clear();
  camera.reset();
  drag = background = patch = null;
  selected = mode = focus = iosId = link = pinned = msg = input = "";
  lastPing = 0;
  replay.start = -Infinity;
  replay.held = null;
}
globalThis.loadSession = (data) => {
  const saved = data ? JSON.parse(data) : { state: initial() };
  if (!data || s?.lab !== saved.state.lab) clearView();
  otherLab = saved.otherLab;
  s = upgrade(saved.state);
  s.lab ??= "first";
  for (const id of group) if (!s.devices[id]) group.delete(id);
  if (!data) {
    group.clear();
    camera.reset();
    drag = background = null;
    selected = mode = focus = "";
  }
  if (!s.devices[iosId]) iosId = "";
  if (!s.devices[link]) link = "";
  if (patch && (!s.devices[patch.a] || !s.devices[patch.b])) patch = null;
  passed = saved.passed;
  if (!s.devices[selected]) selected = "";
  if (drag && !s.devices[drag.id]) drag = null;
  if (saved.lastPing && saved.lastPing !== lastPing)
    replay.play(now, Math.max(0, (Date.now() - saved.lastPing) / 1000));
  lastPing = saved.lastPing;
};
let lastPing;
globalThis.snapshot = () =>
  JSON.stringify({ state: s, passed, lastPing, otherLab });
globalThis.command = (line) => {
  try {
    if (line === "lab trunk" || line === "lab first") {
      const name = line.split(" ")[1];
      if (s.lab !== name) {
        const prior = { state: s, passed };
        s = otherLab?.state ?? initial(name === "trunk" ? trunkLab : lesson);
        passed = otherLab?.passed ?? false;
        otherLab = prior;
        clearView();
      }
      return JSON.stringify({ result: name, state: s });
    }
    const ios = line.match(/^ios\s+(\S+)(?:\s+(.*))?$/i);
    if (ios) {
      const [, id, cmd] = ios;
      if (!s.devices[id]?.ports) throw Error("Choose a switch.");
      const term = getTerm(id);
      const trace = s.trace;
      const result = cmd
        ? term.run(s, id, cmd)
        : { prompt: term.prompt(s.devices[id]), output: "" };
      if (s.trace !== trace) {
        passed = false;
        lastPing = 0;
      }
      if (mode === "console") notify(result.output || result.prompt);
      return JSON.stringify({ result, state: s });
    }
    const result = run(s, line);
    if (line === "reset") {
      sessions.clear();
      group.clear();
      camera.reset();
    }
    if (line.startsWith("remove ")) sessions.delete(line.split(" ")[1]);

    const [cmd] = line.split(/\s+/);
    if (cmd === "ip" && mode !== "console") selected = "";
    if (cmd === "ping") {
      replay.play(now);
      lastPing = Date.now();
      const primary = objective(s, false).command === line;
      if (primary) passed = result.startsWith("Reply") && verified(s);
      notify(
        s.lab === "trunk" && primary && !passed && result.startsWith("Reply")
          ? "Check both VLANs on the trunk"
          : result,
      );
      until += s.trace.length * 0.6;
    } else if (
      !["show", "help", "arp", "mac", "move", "translate"].includes(cmd)
    ) {
      passed = false;
      lastPing = 0;

      msg = "";
    }
    if (!s.devices[selected]) selected = "";
    if (drag && !s.devices[drag.id]) drag = null;
    if (mode === "console")
      notify(result === help ? help.split(" | ").join("\n") : result);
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
    [W, H, x, y, pressed, down, t, shift, dx, dy, pinch] = fields
      .splice(0, 11)
      .map(Number);
  now = t;
  let out = "";
  let keys = fields.join(" ");
  const modal = !!(patch || iosId);
  let click = modal ? false : pressed;
  if (pressed || !s.devices[focus]) focus = "";
  if (keys.includes("\x1b")) {
    if (modal) {
      patch = null;
      iosId = "";
    } else if (mode) {
      mode = "";
      link = "";
      input = s.devices[selected]?.ip || "";
    } else {
      group.clear();
      drag = background = null;
      selected = "";
      input = "";
      focus = "";
    }
    keys = "";
    return "";
  }
  let pick = "",
    activate = false,
    portAction = false;
  function openIos(id) {
    iosId = id;
    entry.value = "";
    entry.pos = 0;
    entry.replace = false;
    mode = "";
    drag = null;
    focus = "";
  }
  if (!modal && mode !== "console" && s.devices[selected]?.kind !== "pc") {
    const ids = Object.keys(s.devices);
    for (const k of keys) {
      if (k.toLowerCase() === "l" && !selected)
        return s.lab === "trunk" ? "lab first" : "lab trunk";
      if (!selected && !mode && s.lab === "trunk" && k === "2")
        out = "ping PC3 192.168.20.12";
      if (!selected && !mode && s.lab === "trunk" && k === "1") activate = true;
      if (k === "\t") {
        focus = ids[(ids.indexOf(focus) + 1) % ids.length];
      }
      if (k === "\n") {
        if (focus) pick = focus;
        else if (selected) portAction = true;
        else if (!mode) activate = true;
      }
      if (selected && (k === "\x01" || k === "\x02"))
        chosenPort = (chosenPort + (k === "\x01" ? 8 : 1)) % 9;
      if (
        k.toLowerCase() === "d" &&
        selected &&
        cableAt(s, selected, ports[chosenPort])
      )
        out = "disconnect " + selected + " " + ports[chosenPort];
      if (k.toLowerCase() === "p" && !selected) out = "add pc";
      if (k.toLowerCase() === "s" && !selected) out = "add switch";
      if (k === "/" && !selected) {
        mode = "console";
        input = "";
      }
      if (k === "+" || k === "=" || k === "-")
        camera.update(0, 0, k === "-" ? 1 / 1.15 : 1.15);
      if (k === "0") camera.reset();
      if (k === "\x07" && !selected) {
        for (const id of ids) group.add(id);
      }
      if (k.toLowerCase() === "c") {
        mode = mode === "cable" ? "" : "cable";
        link = "";
        pinned = "";
        selected = "";
      }
      if (k.toLowerCase() === "i" && s.devices[focus || selected]?.ports)
        openIos(focus || selected);
      if (k === " " && s.trace.length) replay.toggle(t, s.trace.length);
      if ((k === "\x05" || k === "\x06") && s.trace.length)
        replay.step(t, s.trace.length, k === "\x05" ? -1 : 1);
    }
    keys = "";
  }

  const w = W - (selected ? 260 : 0);
  const hit = (a, b, c, d) => x >= a && x < a + c && y >= b && y < b + d;
  function button(label, a, b, width, color = ink) {
    const hover = hit(a, b, width, 34);
    if (hover) paint(4, a, b, width, 34, edge);
    text(label, a + width / 2, b + 8, color, 16, true);
    return hover && click;
  }
  function select(id) {
    group.clear();
    chosenPort = 0;
    replaceInput = false;
    selected = id;
    mode = "";
    input = s.devices[id]?.ip || "";
    msg = "";
  }
  const canvas =
    !modal && mode !== "console" && x >= 0 && x < w && y > 54 && y < H - 74;
  if (canvas && !drag && !background && (dx || dy || pinch)) {
    camera.update(dx / w, dy / H, Math.exp(pinch), x / w, y / H);
  }
  if (background?.pan) {
    camera.update((x - background.x) / w, (y - background.y) / H, 1);
    background.x = x;
    background.y = y;
  }
  const zoom = camera.zoom;
  const pos = (id) => camera.project(s.devices[id], w, H);
  let gap = 22 * zoom;
  while (gap < 16) gap *= 2;
  while (gap > 32) gap /= 2;
  const phase = (v) => ((v % gap) + gap) % gap;
  for (
    let i = phase(w * (0.5 + camera.x) + (12 - w * 0.5) * zoom);
    i < w;
    i += gap
  )
    for (
      let j = 54 + phase(H * (0.5 + camera.y) + (68 - H * 0.5) * zoom - 54);
      j < H;
      j += gap
    )
      box(i, j, 1.5, 1.5, edge);
  const inside = (a, b) =>
    background &&
    !background.pan &&
    a >= Math.min(background.x, x) &&
    a <= Math.max(background.x, x) &&
    b >= Math.min(background.y, y) &&
    b <= Math.max(background.y, y);
  for (const c of s.cables) {
    const a = pos(c.a),
      b = pos(c.b),
      active = up(s, c);
    paint(1, ...a, ...b, active ? 0x926357 : 0xff7568);
    const mx = (a[0] + b[0]) / 2,
      my = (a[1] + b[1]) / 2;
    if (
      !modal &&
      (hit(mx - 55, my - 22, 110, 44) ||
        mode === "cable" ||
        focus === c.a ||
        focus === c.b)
    ) {
      paint(4, mx - 96, my - 14, 192, 28, base);
      text(
        c.ap +
          "   " +
          (c.type === "cross" ? "Cross" : "Straight") +
          "   " +
          c.bp,
        mx,
        my - 8,
        active ? ink : 0xff7568,
        14,
        true,
      );
    }
  }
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
  let picked = pick;
  for (const [id, v] of Object.entries(s.devices)) {
    const [a, b] = pos(id);
    const hot = hit(a - 32 * z, b - 24 * z, 64 * z, 48 * z + 38);
    if (hot && click && y > 104 && y < H - 84) picked = id;
    const marked =
      group.has(id) ||
      inside(a, b) ||
      id === focus ||
      id === link ||
      id === selected;
    for (const [dx, dy, dw, dh, c] of icons[v.kind])
      box(
        Math.round(a + (dx - 32) * z),
        Math.round(b + (dy - 24) * z),
        Math.ceil(dw * z),
        Math.ceil(dh * z),
        v.ports && dy === 24
          ? up(s, cableAt(s, id, ports[(dx - 7) / 6]))
            ? 0x99d59b
            : 0x654453
          : (marked && palette[c]) || parseInt(c, 16),
      );
    text(id, a, b + 24 * z + 4, marked ? mint : hot ? orange : ink, 16, true);
    if (v.ip)
      text(
        v.ip.split("/")[0],
        a,
        b + 24 * z + 25,
        muted,
        Math.min(14, w / 53),
        true,
      );
  }
  if (picked) {
    if (mode === "cable") {
      group.clear();
      if (!link) {
        link = picked;
        pinned = "";
      } else {
        if (picked === link) {
          link = "";
          return "";
        }
        if (!s.devices[link]?.ports && !s.devices[picked].ports) {
          notify("Choose a switch");
          mode = "";
          link = "";
          return "";
        }
        patch = newCable(s, link, picked);
        if (pinned) patch.ap = pinned;
        pinned = "";
        focus = "";
        link = "";
        mode = "";
      }
    } else if (shift) {
      if (selected) group.add(selected);
      selected = "";
      if (group.has(picked)) group.delete(picked);
      else group.add(picked);
    } else if (pick) {
      select(pick);
      focus = "";
      return "";
    } else {
      if (!group.has(picked)) group.clear();
      drag = { id: picked, ids: group.size ? [...group] : [picked], x, y };
    }
  } else if (canvas && pressed && y > 104 && y < H - 84 && !mode) {
    if (!shift) group.clear();
    background = { x, y, pan: !shift };
  }
  if (background) {
    if (!background.pan) {
      if (!down) {
        for (const id of Object.keys(s.devices))
          if (inside(...pos(id))) group.add(id);
        selected = "";
      }
    }
    if (!down) background = null;
  }
  if (drag) {
    if (Math.hypot(x - drag.x, y - drag.y) > 4) drag.moved = true;
    if (drag.moved) {
      if (x !== drag.x || y !== drag.y)
        out =
          "translate " +
          drag.ids.join(",") +
          " " +
          (100 * (x - drag.x)) / (w * zoom) +
          " " +
          (100 * (y - drag.y)) / (H * zoom);
      drag.x = x;
      drag.y = y;
    } else if (!down) select(drag.id);
    if (!down) drag = null;
  }
  box(0, 0, W, 54, base);
  text("rpt", 22, 15, orange, 21);
  const helpers = {
    W,
    H,
    w,
    text,
    box,
    button,
    close: () => {
      patch = null;
      iosId = "";
    },
  };
  if (iosId || patch) {
    click = modal ? pressed : false;
    paint(6, 0, 0, W, H, 0x170e16);
    return iosId
      ? terminal(s, iosId, getTerm(iosId), entry, keys, helpers)
      : patchPanel(s, patch, helpers, keys);
  }
  text("/", 63, 18, muted);
  text(s.lab === "trunk" ? trunkLab.title : lesson.title, 92, 18);
  if (
    button(
      s.lab === "trunk" ? "First ping  [L]" : "VLAN trunk  [L]",
      196,
      10,
      138,
      muted,
    )
  )
    return s.lab === "trunk" ? "lab first" : "lab trunk";
  if (button("Reset", W - 224, 10, 70, muted)) mode = "reset";
  if (button(">_   /", W - 135, 10, 52)) {
    select("");
    mode = "console";
    input = "";
  }
  if (button("?", W - 64, 10, 44)) mode = mode === "hint" ? "" : "hint";
  const task = objective(s, passed);
  if (s.lab === "trunk" && task.command) {
    if (button("VLAN 20  [2]", 158, 66, 119, muted))
      out = "ping PC3 192.168.20.12";
  } else if (!selected && !mode && !focus) text("Enter", 160, 76, muted, 13);
  if (
    button(
      task.label + (s.lab === "trunk" && task.command ? "  [1]" : "  >"),
      12,
      66,
      144,
      passed && s.lab === "trunk" ? mint : orange,
    ) ||
    activate
  ) {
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
    camera.reset();
  }
  if (mode === "hint") {
    const parts = task.hint.match(/.{1,60}(?:\s|$)/g) || [task.hint];
    parts.forEach((part, i) =>
      text(part, w / 2, 112 + 17 * i, muted, 14, true),
    );
  }
  const controls = ["+ PC", "+ Switch", "Cable", "-", "+"];
  if (!modal && !mode && (camera.x || camera.y || zoom !== 1)) {
    if (
      button(
        Math.round(zoom * 100) + "%   [0]",
        w - 119,
        w < 680 ? 106 : H - 58,
        100,
        muted,
      )
    )
      camera.reset();
  }
  if (group.size && !selected && !mode)
    text(group.size + " selected   Esc", 22, H - 48, orange, 14);
  else if (!selected && mode !== "console" && W > 890)
    text(
      focus
        ? "Enter  Open" + (s.devices[focus]?.ports ? "    I  IOS" : "")
        : "Tab  Devices     Shift  Select",
      22,
      H - 48,
      muted,
      14,
    );
  if (
    !camera.x &&
    !camera.y &&
    zoom === 1 &&
    s.trace.length &&
    mode !== "console" &&
    !selected &&
    W > 940
  )
    text("Space  Play / pause", W - 169, H - 48, muted, 14);

  paint(4, w / 2 - 210, H - 66, 420, 48, base);
  controls.forEach((v, i) => {
    const x0 = w / 2 - 203 + [0, 90, 207, 316, 362][i],
      width = [85, 112, 101, 44, 44][i];
    const hitButton = button(i < 3 ? "" : v, x0, H - 59, width);
    if (i < 3) {
      text(v, x0 + 8, H - 51, mode === "cable" && i === 2 ? orange : ink, 16);
      paint(4, x0 + width - 30, H - 53, 21, 21, edge);
      text("PSC"[i], x0 + width - 19, H - 50, muted, 13, true);
    }
    if (hitButton) {
      if (i < 2) out = "add " + (i ? "switch" : "pc");
      else if (i === 2) {
        selected = "";
        pinned = "";
        link = "";
        mode = mode === "cable" ? "" : "cable";
      } else camera.update(0, 0, i === 3 ? 1 / 1.15 : 1.15);
    }
  });
  let enter = false;
  if (mode === "console" || selected)
    for (const ch of keys) {
      if (ch === "\x07") {
        replaceInput = true;
        continue;
      }
      if (replaceInput && (ch === "\b" || ch >= " ")) {
        input = "";
        replaceInput = false;
      }
      if (ch === "\b") input = input.slice(0, -1);
      else if (ch === "\n") enter = true;
      else if (
        ch >= " " &&
        (mode === "console"
          ? input.length < 64
          : /^[0-9./]$/.test(ch) && input.length < 18)
      )
        input += ch;
    }
  if (selected) {
    const v = s.devices[selected],
      pc = v.kind === "pc";
    box(w, 54, 260, H - 54, base);
    text(selected, w + 20, 80, ink, 20);
    if (button("Esc", W - 65, 70, 55, muted)) {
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
        replaceInput ? orange : input ? ink : muted,
      );
      if (button("Apply  Enter", w + 10, 230, 108, orange) || enter) {
        out =
          "ip " +
          selected +
          " " +
          (input || lesson.suggestions[selected] || "");
      }
      if (s.links[selected] && button("Disconnect", w + 112, 230, 120, muted))
        out = "disconnect " + selected;
    }
    if (!pc) {
      out =
        inspector(s, selected, {
          ...helpers,
          index: chosenPort,
          choose: (i) => (chosenPort = i),
          portAction,
          connect: (p) => {
            link = selected;
            pinned = p;
            selected = "";
            mode = "cable";
          },
          open: () => openIos(selected),
        }) || out;
    } else {
      const cable = cableAt(s, selected, "Fa0");
      text(
        cable
          ? "Fa0  >  " + peer(cable, selected).join("  ")
          : "Fa0   disconnected",
        w + 20,
        282,
        cable && !up(s, cable) ? 0xff7568 : muted,
        14,
      );
      text("ARP cache", w + 20, 314, muted);
      Object.entries((pc ? s.arp : s.tables)[selected] || {})
        .slice(0, 4)
        .forEach(([a, b], i) =>
          text(a + "   " + b, w + 20, 342 + 24 * i, ink, 12),
        );
    }
    if (button("Remove", w + 14, H - 52, 80, muted)) out = "remove " + selected;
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
    (mode !== "console" &&
      step &&
      step.label.replace(" · ", "  -  ") +
        (step.tags?.some(Boolean)
          ? "    802.1Q  " + step.tags.find(Boolean)
          : "")) ||
    (mode === "cable"
      ? link
        ? link + "  >  Select second device"
        : "Select first device"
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
