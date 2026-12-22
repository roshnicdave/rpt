export const ports = [
  ...Array.from({ length: 8 }, (_, i) => "Fa0/" + (i + 1)),
  "Gi0/1",
];
export const longName = (p) =>
  p.replace("Fa", "FastEthernet").replace("Gi", "GigabitEthernet");
export function portName(raw) {
  const n = raw?.toLowerCase().replace(/\s/g, "");
  const p = ports.find((id) =>
    [id, longName(id)].some((v) => v.toLowerCase() === n),
  );
  if (!p) throw Error("Invalid interface. Use Fa0/1 through Fa0/8 or Gi0/1.");
  return p;
}
export function initSwitch(v) {
  v.ports = Object.fromEntries(
    ports.map((p) => [p, { shutdown: false, auto: true, description: "" }]),
  );
}
export function upgrade(s) {
  if (s.cables) return s;
  s.cables = [];
  for (const v of Object.values(s.devices))
    if (v.kind === "switch") initSwitch(v);
  for (const [pc, sw] of Object.entries(s.links)) connect(s, pc, sw);
  s.tables = {};
  return s;
}
export const endpoints = (s, id) =>
  s.devices[id]?.kind === "pc" ? ["Fa0"] : ports;
export function cableAt(s, id, p) {
  return s.cables.find(
    (c) => (c.a === id && c.ap === p) || (c.b === id && c.bp === p),
  );
}
export function peer(c, id) {
  return c.a === id ? [c.b, c.bp] : [c.a, c.ap];
}
export function up(s, c) {
  if (!c) return false;
  const a = s.devices[c.a].ports?.[c.ap],
    b = s.devices[c.b].ports?.[c.bp];
  if (a?.shutdown || b?.shutdown) return false;
  return a?.auto || b?.auto || c.type === (a && b ? "cross" : "straight");
}
export function status(s, id, p) {
  if (s.devices[id].ports[p].shutdown) return "disabled";
  return up(s, cableAt(s, id, p)) ? "connected" : "notconnect";
}
export function reachable(s, a, b, physical = false) {
  const seen = new Set([a]);
  for (const id of seen) {
    if (id === b) return true;
    for (const c of s.cables)
      if ((c.a === id || c.b === id) && (physical || up(s, c)))
        seen.add(peer(c, id)[0]);
  }
  return false;
}
export function connect(s, a, b, ap, bp, type = "straight") {
  if (!Object.hasOwn(s.devices, a) || !Object.hasOwn(s.devices, b) || a === b)
    throw Error("Choose two different devices.");
  if (!s.devices[a].ports && !s.devices[b].ports)
    throw Error("Choose a switch for one end.");
  if (!["straight", "cross"].includes(type))
    throw Error("Choose straight or cross.");
  function resolve(id, p) {
    const all = endpoints(s, id);
    const name = p
      ? all.length === 1 && p.toLowerCase() === "fa0"
        ? "Fa0"
        : portName(p)
      : all.find((v) => !cableAt(s, id, v));
    if (!all.includes(name) || cableAt(s, id, name))
      throw Error(id + " port unavailable.");
    return name;
  }
  const cable = { a, b, ap: resolve(a, ap), bp: resolve(b, bp), type };
  if (reachable(s, a, b, true))
    throw Error("Loops require spanning tree, which is not simulated yet.");
  s.cables.push(cable);
  if (!s.devices[a].ports) s.links[a] = b;
  if (!s.devices[b].ports) s.links[b] = a;
}
export function detach(s, c) {
  if (!c) throw Error("No cable connected.");
  s.cables.splice(s.cables.indexOf(c), 1);
  delete s.links[c.a];
  delete s.links[c.b];
  for (const id of [c.a, c.b]) {
    const port = id === c.a ? c.ap : c.bp;
    for (const [m, p] of Object.entries(s.tables[id] || {}))
      if (p === port) delete s.tables[id][m];
  }
}
// A single broadcast domain with no loops. Learn on ingress and flood
// unknown destinations through forwarding ports except the receiving port.
export function transmit(s, from, source, dest, label) {
  const first = cableAt(s, from, "Fa0");
  if (!up(s, first)) return new Set();
  const [sw, p] = peer(first, from);
  const received = new Set();
  s.trace.push({ label, from, to: [sw], ingress: p });
  const queue = [[sw, p]];
  for (const [id, ingress] of queue) {
    const table = (s.tables[id] ??= {});
    table[source] = ingress;
    const to = [],
      egress = [];
    for (const port of ports) {
      if (port === ingress || (dest && table[dest] && table[dest] !== port))
        continue;
      const c = cableAt(s, id, port);
      if (!up(s, c)) continue;
      const [next, input] = peer(c, id);
      to.push(next);
      egress.push(port);
      if (s.devices[next].ports) queue.push([next, input]);
      else received.add(next);
    }
    s.trace.push({ label, from: id, to, ingress, egress });
  }
  return received;
}
