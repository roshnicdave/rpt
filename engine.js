export const initial = () => ({
  devices: {
    SW1: { kind: "switch", x: 50, y: 28 },
    PC1: { kind: "pc", x: 23, y: 67, ip: "192.168.1.10/24" },
    PC2: { kind: "pc", x: 77, y: 67 },
  },
  links: { PC1: "SW1", PC2: "SW1" },
  arp: {},
  tables: {},
  trace: [],
});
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
  "show | add pc | add switch | connect PC2 SW1 | disconnect PC2 | ip PC2 192.168.1.20/24 | ping PC1 192.168.1.20 | arp PC1 | mac SW1 | remove PC2 | reset";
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
      Object.assign(s, initial());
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
      delete d[a];
      delete l[a];
      for (const k in l) if (l[k] === a) delete l[k];
      break;
    case "connect":
      need(a, "pc");
      need(b, "switch");
      if (l[a]) throw Error("Disconnect the existing cable first.");
      l[a] = b;
      break;
    case "disconnect":
      need(a, "pc");
      delete l[a];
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
      if (!sw) return "Link down.";
      if (!from.contains(b))
        return "No route. Destination is outside the local subnet.";
      const table = (s.tables[sw] ??= {});
      function frame(u, v, label) {
        const targets =
          v && table[mac(v)]
            ? [v]
            : Object.keys(l).filter((k) => l[k] === sw && k !== u);
        table[mac(u)] = u;
        s.trace.push(
          { label, from: u, to: [sw] },
          { label, from: sw, to: targets },
        );
      }
      if (!s.arp[a]?.[b]) {
        frame(a, null, "ARP · Who has " + b + "?");
        if (!dst || l[dst] !== sw) return "Timed out. No ARP reply.";
        (s.arp[dst] ??= {})[from.ip] = mac(a);
        frame(dst, a, "ARP · " + b + " is " + mac(dst));
        (s.arp[a] ??= {})[b] = mac(dst);
      }
      frame(a, dst, "ICMP · Echo request");
      if (!subnet(d[dst].ip).contains(from.ip))
        return "Timed out. No return route.";
      frame(dst, a, "ICMP · Echo reply");
      return "Reply from " + b;
    }
  }
  clear();
  return "Updated " + a;
}
