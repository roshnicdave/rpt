import { complete } from "./ios.js";
import { ports, peer, cableAt, status, up, endpoints } from "./ports.js";
const green = 0x99d59b,
  red = 0xff8277,
  amber = 0xff9b38,
  muted = 0xc6abb7,
  dark = 0x21131d,
  base = 0x30202c,
  ink = 0xffeedf;
const dot = (x, y, color) => paint(3, x, y, 4, 0, color);
function portColor(s, id, p) {
  const state = status(s, id, p);
  return state === "connected"
    ? green
    : state === "disabled" || cableAt(s, id, p)
      ? red
      : 0x735463;
}
export function inspector(
  s,
  id,
  { w, H, button, text, open, index, choose, connect, portAction },
) {
  const v = s.devices[id];
  text((v.hostname || "Switch").slice(0, 16), w + 20, 115, muted);
  if (button("IOS   [I]", w + 148, 105, 96, amber)) open();
  let command = "";
  const stride = Math.min(39, (H - 242) / 9);
  ports.forEach((p, i) => {
    const c = cableAt(s, id, p),
      y = 149 + i * stride;
    if (index === i) paint(4, w + 12, y, 236, stride, 0x49303d);
    if (button("", w + 12, y, 236)) choose(i);
    dot(w + 28, y + 16, portColor(s, id, p));
    text(p, w + 39, y + 8, ink, 15);
    text(
      v.ports[p].mode === "trunk" ? "trunk" : String(v.ports[p].access),
      w + 222,
      y + 9,
      muted,
      13,
      true,
    );
    text(
      c ? peer(c, id).join("  ") : v.ports[p].shutdown ? "disabled" : "-",
      w + 116,
      y + 8,
      muted,
      14,
    );
  });
  const p = ports[index],
    c = cableAt(s, id, p);
  text(
    p +
      "    " +
      (c
        ? (c.type === "cross" ? "Crossover" : "Straight-through") +
          "    " +
          (up(s, c) ? "up" : "down")
        : "Free"),
    w + 20,
    H - 83,
    muted,
    14,
  );
  if (c) {
    if (button("Disconnect  [D]", w + 108, H - 52, 140, amber))
      command = "disconnect " + id + " " + p;
  } else if (
    button("Cable  [Enter]", w + 108, H - 52, 140, amber) ||
    portAction
  )
    connect(p);
  return command;
}
export function newCable(s, a, b) {
  const free = (id) => endpoints(s, id).find((p) => !cableAt(s, id, p));
  return {
    a,
    b,
    ap: free(a),
    bp: free(b),
    type: s.devices[a].ports && s.devices[b].ports ? "cross" : "straight",
  };
}
export function patchPanel(s, c, { W, H, text, button, box, close }, keys) {
  const x = W / 2 - 306,
    y = H / 2 - 154;
  paint(4, x, y, 612, 308, base);
  text("Copper Ethernet", x + 26, y + 22, ink, 19);
  if (button("Esc", x + 532, y + 12, 60, muted)) {
    close();
    return "";
  }
  c.focus ??= s.devices[c.a].ports ? "ap" : "bp";
  for (const k of keys) {
    if (k === "\t" && s.devices[c.a].ports && s.devices[c.b].ports)
      c.focus = c.focus === "ap" ? "bp" : "ap";
    if (k.toLowerCase() === "x")
      c.type = c.type === "cross" ? "straight" : "cross";
    const id = c.focus === "ap" ? c.a : c.b;
    const available = ports.filter((p) => !cableAt(s, id, p));
    if (k === "\x05" || k === "\x06" || k === "\x01" || k === "\x02") {
      const delta = { "\x05": -1, "\x06": 1, "\x01": -3, "\x02": 3 }[k];
      const pos = ports.indexOf(c[c.focus]);
      const next = ports[pos + delta];
      if (available.includes(next)) c[c.focus] = next;
    }
    if (/^[1-9]$/.test(k) && available.includes(ports[+k - 1]))
      c[c.focus] = ports[+k - 1];
  }
  text(
    (s.devices[c.a].ports && s.devices[c.b].ports ? "Tab  End    " : "") +
      "Arrows  Port    X  Type",
    x + 192,
    y + 26,
    muted,
    13,
  );
  for (const [id, key, offset] of [
    [c.a, "ap", 24],
    [c.b, "bp", 320],
  ]) {
    const left = x + offset;
    text(id, left + 8, y + 66, c.focus === key ? amber : muted);
    endpoints(s, id).forEach((port, i) => {
      const l = left + (i % 3) * 86,
        t = y + 95 + Math.floor(i / 3) * 40;
      const used = cableAt(s, id, port);
      paint(4, l, t, 81, 34, c[key] === port ? 0x5d392f : dark);
      if (used) text(port, l + 40, t + 8, 0x806579, 16, true);
      else if (button(port, l, t, 81, c[key] === port ? amber : ink)) {
        c[key] = port;
        c.focus = key;
      }
    });
  }
  box(x + 26, y + 232, 560, 1, 0x563946);
  if (
    button(
      "Straight-through",
      x + 16,
      y + 252,
      154,
      c.type === "straight" ? amber : muted,
    )
  )
    c.type = "straight";
  if (
    button(
      "Crossover",
      x + 175,
      y + 252,
      108,
      c.type === "cross" ? amber : muted,
    )
  )
    c.type = "cross";
  if (!c.ap || !c.bp) text("No free port", x + 453, y + 261, red);
  else if (
    button("Connect   Enter", x + 432, y + 252, 160, green) ||
    keys.includes("\n")
  ) {
    close();
    return s.devices[c.a].ports && s.devices[c.b].ports
      ? ["connect", c.a, c.b, c.ap, c.bp, c.type].join(" ")
      : ["connect", c.a, c.b, s.devices[c.a].ports ? c.ap : c.bp, c.type].join(
          " ",
        );
  }
  return "";
}
export function terminal(
  s,
  id,
  term,
  entry,
  keys,
  { W, H, button, text, box, close },
) {
  const width = Math.min(W - 64, 860),
    height = Math.min(H - 60, 530),
    x = (W - width) / 2,
    y = (H - height) / 2;
  const mono = (str, a, b, color = ink) => paint(5, a, b, 15, 0, color, str);
  paint(4, x, y, width, height, base);
  box(x + 1, y + 54, width - 2, height - 95, 0x1e121b);
  text(id + "    /    IOS", x + 24, y + 18);
  if (button("?", x + width - 115, y + 9, 42, muted)) keys += "?";
  if (button("Esc", x + width - 70, y + 9, 60)) {
    close();
    return "";
  }
  const rows = Math.floor((height - 117) / 20);
  const cols = Math.floor((width - 48) / 9.6);
  const wrap = (line) =>
    line.match(new RegExp(".{1," + cols + "}", "g")) || [""];
  let cmd = "";
  for (const ch of keys) {
    if (ch === "\x07") {
      entry.replace = true;
      continue;
    }
    if (entry.replace && (ch >= " " || ch === "\b")) {
      entry.value = "";
      entry.pos = 0;
    }
    entry.replace = false;
    if (ch === "\t") {
      entry.value = complete(term.mode, entry.value);
      entry.pos = entry.value.length;
    } else if (ch === "\x05") entry.pos = Math.max(0, entry.pos - 1);
    else if (ch === "\x06")
      entry.pos = Math.min(entry.value.length, entry.pos + 1);
    else if (ch === "\b") {
      if (entry.pos > 0) {
        entry.value =
          entry.value.slice(0, entry.pos - 1) + entry.value.slice(entry.pos);
        entry.pos--;
      }
    } else if (ch === "\n" || ch === "\x1a") {
      cmd = ch === "\x1a" ? "end" : entry.value;
      entry.value = "";
      entry.pos = 0;
      break;
    } else if (ch === "\x01" || ch === "\x02") {
      term.cursor = Math.min(
        term.history.length,
        Math.max(0, term.cursor + (ch === "\x01" ? -1 : 1)),
      );
      entry.value = term.history[term.cursor] || "";
      entry.pos = entry.value.length;
    } else if (ch === "\x03") term.scroll += 3;
    else if (ch === "\x04") term.scroll -= 3;
    else if (ch === "?") {
      cmd = entry.value + "?";
      break;
    } else if (ch >= " " && entry.value.length < 128) {
      entry.value =
        entry.value.slice(0, entry.pos) + ch + entry.value.slice(entry.pos);
      entry.pos++;
    }
  }
  const lines = term.log.flatMap(wrap);
  text(
    "Tab  Complete       Up / Down  History       Scroll  Output",
    x + 22,
    y + height - 29,
    muted,
    14,
  );
  term.scroll = Math.min(
    Math.max(0, lines.length - rows),
    Math.max(0, term.scroll),
  );
  if (term.scroll)
    text(
      "+" + term.scroll + " lines below",
      x + width - 146,
      y + height - 29,
      amber,
      13,
    );
  const end = lines.length - term.scroll;
  const shown = lines.slice(Math.max(0, end - rows), end);
  shown.forEach((line, i) =>
    mono(line, x + 22, y + 70 + i * 20, line.startsWith("%") ? red : muted),
  );
  const prompt = term.prompt(s.devices[id]);
  mono(
    (
      prompt +
      entry.value.slice(0, entry.pos) +
      "|" +
      entry.value.slice(entry.pos)
    )
      .slice(Math.max(0, prompt.length + entry.pos - cols + 1))
      .slice(0, cols),
    x + 22,
    y + 70 + shown.length * 20,
    entry.replace ? ink : amber,
  );
  return cmd ? "ios " + id + " " + cmd : "";
}
