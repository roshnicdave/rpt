// Static 802.1Q switching. A null tag denotes an untagged Ethernet frame.
export function defaults(v) {
  v.vlans ??= { 1: "default" };
  for (const q of Object.values(v.ports)) {
    q.mode ??= "access";
    q.access ??= 1;
    q.native ??= 1;
    q.allowed ??= "1-4094";
  }
}
export function vlanId(raw, limit = 1001) {
  if (!/^\d+$/.test(raw) || +raw < 1 || +raw > limit)
    throw Error("Expected VLAN ID 1-" + limit);
  return +raw;
}
export const defaultName = (n) => "VLAN" + String(n).padStart(4, "0");
function ranges(list) {
  if (list === "none") return [];
  return list.split(",").map((pair) => {
    const [a, b = a, ...extra] = pair.split("-");
    vlanId(a, 4094);
    vlanId(b, 4094);
    if (extra.length || +b < +a) throw Error("Invalid VLAN range");
    return [+a, +b];
  });
}
export function allowed(q, n) {
  return (
    q.allowed === "1-4094" ||
    ranges(q.allowed).some(([a, b]) => a <= n && n <= b)
  );
}
export function compress(ids) {
  const parts = [];
  for (let i = 0; i < ids.length; i++) {
    const a = ids[i];
    while (ids[i + 1] === ids[i] + 1) i++;
    parts.push(a === ids[i] ? a : a + "-" + ids[i]);
  }
  return parts.join(",") || "none";
}
export function updateList(old, op, list) {
  if (!op && ["none", "all"].includes(list))
    return list === "all" ? "1-4094" : "none";
  const flags = new Uint8Array(4095);
  if (op === "except") flags.fill(1);
  if (op === "add" || op === "remove")
    for (const [a, b] of ranges(old)) flags.fill(1, a, b + 1);
  for (const [a, b] of ranges(list))
    flags.fill(op === "remove" || op === "except" ? 0 : 1, a, b + 1);
  const ids = [];
  for (let i = 1; i <= 4094; i++) if (flags[i]) ids.push(i);
  return compress(ids);
}
export function ingressVlan(v, q, tag) {
  const trunk = q.mode === "trunk";
  if (!trunk && tag !== null) return null;
  const n = trunk ? (tag ?? q.native) : q.access;
  return v.vlans[n] && (!trunk || allowed(q, n)) ? n : null;
}
export function canSend(q, n) {
  return q.mode === "trunk" ? allowed(q, n) : q.access === n;
}
export function configurePort(v, q, cmd) {
  const mode = cmd.match(/^switchport mode (access|trunk)$/);
  const access = cmd.match(/^switchport access vlan (\d+)$/);
  const native = cmd.match(/^switchport trunk native vlan (\d+)$/);
  const list = cmd.match(
    /^switchport trunk allowed vlan (?:(add|remove|except) )?(\S+)$/,
  );
  if (mode) q.mode = mode[1];
  else if (access) {
    const n = vlanId(access[1]);
    q.access = n;
    if (!v.vlans[n]) {
      v.vlans[n] = defaultName(n);
      return "% Access VLAN does not exist. Creating vlan " + n;
    }
  } else if (native) q.native = vlanId(native[1]);
  else if (list) q.allowed = updateList(q.allowed, list[1], list[2]);
  else if (cmd === "no switchport access vlan") q.access = 1;
  else if (cmd === "no switchport trunk native vlan") q.native = 1;
  else if (cmd === "no switchport trunk allowed vlan") q.allowed = "1-4094";
  else throw Error("Unsupported switchport command");
}
export function portConfig(q) {
  return [
    ...(q.access !== 1 ? [" switchport access vlan " + q.access] : []),
    ...(q.native !== 1 ? [" switchport trunk native vlan " + q.native] : []),
    ...(q.allowed !== "1-4094"
      ? [" switchport trunk allowed vlan " + q.allowed]
      : []),
    " switchport mode " + q.mode,
  ];
}
