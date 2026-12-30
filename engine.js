import { lesson, trunkLab, configureTrunkLab } from "./lesson.js";
import {
  connect,
  detach,
  upgrade,
  cableAt,
  portName,
  initSwitch,
  transmit,
  up,
} from "./ports.js";
export function initial(lab = lesson) {
  const s = upgrade({
    lab: lab === trunkLab ? "trunk" : "first",
    devices: JSON.parse(JSON.stringify(lab.devices)),
    links: { ...lab.links },
    arp: {},
    tables: {},
    trace: [],
  });
  if (lab === trunkLab) configureTrunkLab(s);
  return s;
}
export function verified(s) {
  if (s.lab !== "trunk") return true;
  if (!s.devices.PC3?.ip || !s.devices.PC4?.ip || !s.devices.PC2?.ip)
    return false;
  if (
    s.devices.PC2.ip.split("/")[0] !== "192.168.10.12" ||
    s.devices.PC4.ip.split("/")[0] !== "192.168.20.12"
  )
    return false;
  const probe = JSON.parse(JSON.stringify(s));
  probe.arp = {};
  probe.tables = {};
  if (!s.trace.some((step) => step.tags?.includes(10))) return false;
  return (
    run(probe, "ping PC3 192.168.20.12").startsWith("Reply") &&
    probe.trace.some((step) => step.tags?.includes(20))
  );
}
export const mac = (id) =>
  "02:00:00:00:" +
  Number(id.slice(2)).toString(16).padStart(4, "0").match(/../g).join(":");
function address(ip) {
  if (
    !/^(0|[1-9]\d{0,2})(\.(0|[1-9]\d{0,2})){3}$/.test(ip) ||
    ip.split(".").some((n) => +n > 255)
  )
    throw Error("Use a dotted IPv4 address.");
  return ip.split(".").reduce((n, b) => n * 256 + Number(b), 0);
}
function subnet(cidr) {
  const [ip, p, ...extra] = cidr.split("/"),
    n = address(ip);
  if (extra.length || !/^([89]|[12]\d|30)$/.test(p))
    throw Error("Use a prefix from /8 to /30.");
  const size = 2 ** (32 - p);
  if (
    [0, 127].includes(n >>> 24) ||
    n >>> 24 >= 224 ||
    n % size === 0 ||
    n % size === size - 1
  )
    throw Error("Choose a usable unicast host address.");
  return {
    ip,
    contains: (target) =>
      Math.floor(address(target) / size) === Math.floor(n / size),
  };
}
export const help =
  "lab first | lab trunk | show | translate PC1,PC2 dx dy | add pc | add switch | connect PC2 SW1 Fa0/2 straight | connect SW1 SW2 Gi0/1 Gi0/1 cross | disconnect PC2 | disconnect SW1 Fa0/2 | ios SW1 show interfaces status | ip PC2 192.168.1.20/24 | ping PC1 192.168.1.20 | arp PC1 | mac SW1 | remove PC2 | reset";
export function run(s, line) {
  let [cmd, a, b, c, ...rest] = line.trim().split(/\s+/);
  const d = s.devices,
    l = s.links;
  const need = (id, kind) => {
    if (!Object.hasOwn(d, id) || (kind && d[id].kind !== kind))
      throw Error("Choose a valid " + (kind || "device") + ".");
    return d[id];
  };
  const clear = () => {
    s.tables = {};
    s.arp = {};
    s.trace = [];
  };
  if (cmd === "translate") {
    if (
      !a ||
      !b ||
      !c ||
      rest.length ||
      !Number.isFinite(+b) ||
      !Number.isFinite(+c)
    )
      throw Error("Expected translate PC1,PC2 dx dy");
    const devices = [...new Set(a.split(","))].map((id) => need(id));
    const clamp = (n, axis) =>
      Math.max(
        -Math.min(...devices.map((v) => v[axis])),
        Math.min(n, 100 - Math.max(...devices.map((v) => v[axis]))),
      );
    const dx = clamp(+b, "x"),
      dy = clamp(+c, "y");
    for (const v of devices) {
      v.x += dx;
      v.y += dy;
    }
    return a;
  }
  if (cmd === "connect") {
    need(a);
    need(b);
    if (d[a].ports && d[b].ports) {
      if (rest.length > 2) throw Error(help);
      connect(s, a, b, c, rest[0], rest[1]);
    } else {
      if (rest.length > 1) throw Error(help);
      if (d[a].ports) connect(s, a, b, c, "Fa0", rest[0]);
      else connect(s, a, b, "Fa0", c, rest[0]);
    }
    s.trace = [];
    return "Connected";
  }
  if (cmd === "disconnect") {
    const v = need(a);
    if (c || (!v.ports && b)) throw Error(help);
    detach(s, cableAt(s, a, v.ports ? portName(b) : "Fa0"));
    s.trace = [];
    return "Disconnected";
  }
  if (
    rest.length ||
    {
      reset: 0,
      help: 0,
      show: 0,
      add: 1,
      remove: 1,
      disconnect: 1,
      arp: 1,
      mac: 1,
      move: 3,
      ping: 2,
      ip: 2,
      connect: 2,
    }[cmd] !== [a, b, c].filter(Boolean).length
  )
    throw Error(help);
  switch (cmd) {
    case "help":
      return help;
    case "reset":
      Object.assign(s, initial(s.lab === "trunk" ? trunkLab : lesson));
      return "Lab restored.";
    case "show":
      return Object.entries(d)
        .map(([id, v]) => [id, v.ip, l[id]].filter(Boolean).join(" "))
        .join("\n");
    case "add": {
      if (!["pc", "switch"].includes(a)) throw Error(help);
      let i = 1,
        p = a === "pc" ? "PC" : "SW";
      while (d[p + i]) i++;
      for (const y of [48, 15, 80, 32, 63])
        for (const x of [50, 16, 84, 33, 67]) {
          if (
            Object.values(d).every(
              (v) => Math.abs(v.x - x) > 15 || Math.abs(v.y - y) > 19,
            )
          ) {
            d[p + i] = { kind: a, x, y };
            if (a === "switch") initSwitch(d[p + i]);
            clear();
            return p + i;
          }
        }
      throw Error("Make more space on the canvas.");
    }
    case "move":
      if (!(+b >= 0 && +b <= 100 && +c >= 0 && +c <= 100))
        throw Error("Invalid position");
      Object.assign(need(a), { x: +b, y: +c });
      return a;
    case "remove":
      need(a);
      for (const c of [...s.cables]) if (c.a === a || c.b === a) detach(s, c);
      delete d[a];
      delete l[a];
      for (const k in l) if (l[k] === a) delete l[k];
      break;
    case "ip": {
      const pc = need(a, "pc"),
        { ip } = subnet(b);
      if (
        Object.entries(d).some(
          ([id, v]) => id !== a && v.ip?.split("/")[0] === ip,
        )
      )
        throw Error("Address already in use.");
      pc.ip = b;
      break;
    }
    case "arp":
      need(a, "pc");
      return JSON.stringify(s.arp[a] || {}, null, 2);
    case "mac":
      need(a, "switch");
      return JSON.stringify(s.tables[a] || {}, null, 2);
    case "ping": {
      address(b);
      const src = need(a, "pc");
      if (!src.ip) throw Error("Set the source IP first.");
      const from = subnet(src.ip),
        sw = l[a],
        dst = Object.keys(d).find((id) => d[id].ip?.split("/")[0] === b);
      s.trace = [];
      if (dst === a) return "Local reply.";
      if (!sw || !up(s, cableAt(s, a, "Fa0"))) return "Link down.";
      if (!from.contains(b))
        return "No route. Destination is outside the local subnet.";
      const frame = (u, v, label) => transmit(s, u, mac(u), v && mac(v), label);
      if (!s.arp[a]?.[b]) {
        const received = frame(a, null, "ARP · Who has " + b + "?");
        if (!dst || !received.has(dst)) return "Timed out. No ARP reply.";
        (s.arp[dst] ??= {})[from.ip] = mac(a);
        if (!frame(dst, a, "ARP · " + b + " is " + mac(dst)).has(a))
          return "Timed out. No ARP reply.";
        (s.arp[a] ??= {})[b] = mac(dst);
      }
      if (!dst || !frame(a, dst, "ICMP · Echo request").has(dst))
        return "Timed out. No echo reply.";
      if (!subnet(d[dst].ip).contains(from.ip))
        return "Timed out. No return route.";
      if (!frame(dst, a, "ICMP · Echo reply").has(a))
        return "Timed out. No echo reply.";
      return "Reply from " + b;
    }
  }
  clear();
  return "Updated " + a;
}
