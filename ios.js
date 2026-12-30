import {
  defaultName,
  compress,
  allowed,
  vlanId,
  configurePort,
  portConfig,
} from "./vlan.js";
import { ports, portName, longName, cableAt, peer, status } from "./ports.js";
const pad = (s, n) => s.slice(0, n - 1).padEnd(n);
const config = (v) =>
  [
    "hostname " + (v.hostname || "Switch"),
    ...Object.entries(v.vlans)
      .filter(([n]) => n !== "1")
      .flatMap(([n, name]) => ["!", "vlan " + n, " name " + name]),
    ...ports.flatMap((p) => {
      const q = v.ports[p];
      return [
        "!",
        "interface " + longName(p),
        ...(q.description ? [" description " + q.description] : []),
        ...portConfig(q),
        ...(q.shutdown ? [" shutdown"] : []),
        ...(!q.auto ? [" no mdix auto"] : []),
      ];
    }),
    "!",
    "end",
  ].join("\n");
function show(s, id, what, priv) {
  const v = s.devices[id];
  const ids = Object.keys(v.vlans).map(Number);
  if (/^vlan( br| brief)?$/.test(what)) {
    return [
      "VLAN Name                             Status    Ports",
      ...ids.map(
        (n) =>
          String(n).padEnd(5) +
          v.vlans[n].padEnd(33) +
          "active    " +
          ports
            .filter(
              (p) => v.ports[p].mode === "access" && v.ports[p].access === n,
            )
            .join(", "),
      ),
    ].join("\n");
  }
  if (/^(int|interfaces?) trunk$/.test(what)) {
    const active = ports.filter(
      (p) => v.ports[p].mode === "trunk" && status(s, id, p) === "connected",
    );
    const list = (p) => compress(ids.filter((n) => allowed(v.ports[p], n)));
    return [
      "Port        Mode    Encapsulation  Status     Native vlan",
      ...active.map(
        (p) =>
          pad(p, 12) + "on      802.1q         trunking   " + v.ports[p].native,
      ),
      "",
      "Port        Vlans allowed on trunk",
      ...active.map((p) => pad(p, 12) + v.ports[p].allowed),
      "",
      "Port        Vlans allowed and active in management domain",
      ...active.map((p) => pad(p, 12) + list(p)),
    ].join("\n");
  }
  const detail = what.match(/^(?:int|interfaces?) (.+) switchport$/);
  if (detail) {
    const p = portName(detail[1]),
      q = v.ports[p];
    return [
      "Name: " + p,
      "Switchport: Enabled",
      "Administrative Mode: " +
        (q.mode === "trunk" ? "trunk" : "static access"),
      "Operational Mode: " +
        (status(s, id, p) === "connected" ? q.mode : "down"),
      "Access Mode VLAN: " +
        q.access +
        " (" +
        (v.vlans[q.access] || "Inactive") +
        ")",
      "Trunking Native Mode VLAN: " + q.native,
      "Trunking VLANs Enabled: " + q.allowed,
    ].join("\n");
  }
  if (/^(int|interfaces?) (stat|status)$/.test(what))
    return [
      "Port     Name            Status       Vlan   Duplex Speed Type",
      ...ports.map((p) => {
        const state = status(s, id, p),
          connected = state === "connected",
          gig = p === "Gi0/1";
        const speed =
          gig && connected && peer(cableAt(s, id, p), id)[1] === "Gi0/1"
            ? 1000
            : 100;
        return (
          pad(p, 9) +
          pad(v.ports[p].description, 16) +
          pad(state, 13) +
          pad(
            v.ports[p].mode === "trunk" ? "trunk" : String(v.ports[p].access),
            7,
          ) +
          (connected ? "a-full " + pad("a-" + speed, 6) : "auto   auto  ") +
          (gig ? "10/100/1000BaseTX" : "10/100BaseTX")
        );
      }),
    ].join("\n");
  if (/^ip (int|interface) (br|brief)$/.test(what))
    return [
      "Interface              IP-Address      OK? Method Status                Protocol",
      ...ports.map((p) => {
        const st = status(s, id, p);
        return (
          pad(longName(p), 23) +
          "unassigned      YES unset  " +
          pad(
            st === "disabled"
              ? "administratively down"
              : st === "connected"
                ? "up"
                : "down",
            22,
          ) +
          (st === "connected" ? "up" : "down")
        );
      }),
    ].join("\n");
  if (/^mac[- ]address-table( dynamic)?$/.test(what)) {
    const rows = Object.entries(s.tables[id] || {}).map(([key, p]) => {
      const [n, m] = key.includes("/") ? key.split("/") : ["1", key];
      return [m, p, n];
    });
    return [
      "Vlan    Mac Address       Type        Ports",
      "----    -----------       --------    -----",
      ...rows.map(
        ([mac, p, n]) =>
          n.padStart(4) +
          "    " +
          mac.replaceAll(":", "").match(/.{4}/g).join(".") +
          "    DYNAMIC     " +
          p,
      ),
      "Total Mac Addresses for this criterion: " + rows.length,
    ].join("\n");
  }
  if (priv && /^(run|running-config)$/.test(what)) return config(v);
  if (priv && /^(start|startup-config)$/.test(what))
    return v.startup || "startup-config is not present";
  const match = what.match(/^(?:int|interfaces?) (.+)$/);
  if (match) {
    const p = portName(match[1]),
      st = status(s, id, p),
      q = v.ports[p];
    return (
      longName(p) +
      " is " +
      (st === "disabled"
        ? "administratively down"
        : st === "connected"
          ? "up"
          : "down") +
      ", line protocol is " +
      (st === "connected" ? "up" : "down") +
      " (" +
      st +
      ")" +
      (q.description ? "\n  Description: " + q.description : "")
    );
  }
  throw Error("Unsupported show command");
}
export class Console {
  mode = "user";
  log = [];
  history = [];
  cursor = 0;
  scroll = 0;
  prompt(v) {
    return (
      (v.hostname || "Switch") +
      {
        user: ">",
        priv: "#",
        config: "(config)#",
        vlan: "(config-vlan)#",
        port: "(config-if)#",
      }[this.mode]
    );
  }
  run(s, id, raw) {
    const v = s.devices[id];
    if (!v?.ports) throw Error("Choose a switch.");
    const before = this.prompt(v);
    let output;
    try {
      output = this.execute(s, id, raw.trim().replace(/\s+/g, " ")) || "";
    } catch (e) {
      output = "% " + e.message;
    }
    this.log.push(before + raw, ...(output ? output.split("\n") : []));
    this.log = this.log.slice(-400);
    this.scroll = 0;
    if (raw && raw !== "?") this.history.push(raw);
    this.history = this.history.slice(-60);
    this.cursor = this.history.length;
    return { output, prompt: this.prompt(v) };
  }
  execute(s, id, line) {
    const v = s.devices[id],
      cmd = line.toLowerCase(),
      priv = this.mode === "priv",
      exec = priv || this.mode === "user";
    if (!cmd) return;
    if (cmd === "?")
      return {
        user: "enable   show   exit",
        priv: "configure terminal   show   write memory   disable   exit",
        config: "hostname   vlan   interface   do   exit   end",
        vlan: "name   no name   exit   end",
        port: "switchport   description   shutdown   mdix auto   no   do   exit   end",
      }[this.mode];
    if (cmd === "exit") {
      this.mode = ["port", "vlan"].includes(this.mode)
        ? "config"
        : this.mode === "config"
          ? "priv"
          : "user";
      return;
    }
    if (!exec && cmd === "end") {
      this.mode = "priv";
      return;
    }
    if (exec && /^(en|enable)$/.test(cmd)) {
      this.mode = "priv";
      return;
    }
    if (priv && cmd === "disable") {
      this.mode = "user";
      return;
    }
    if (priv && /^(conf|configure) (t|terminal)$/.test(cmd)) {
      this.mode = "config";
      return "Enter configuration commands, one per line. End with CNTL/Z.";
    }
    if (
      priv &&
      /^(wr|write|write memory|wr mem|copy (run|running-config) (start|startup-config))$/.test(
        cmd,
      )
    ) {
      v.startup = config(v);
      return "Building configuration...\n[OK]";
    }
    if (priv && cmd === "clear mac address-table dynamic") {
      s.tables[id] = {};
      return;
    }
    const check = cmd.match(/^(do )?(?:sh|show) (.+)$/);
    if (check && !!check[1] !== exec) {
      if (check[2] === "?")
        return (
          "interfaces status   interfaces trunk   vlan brief   ip interface brief   mac address-table" +
          (this.mode !== "user" ? "   running-config   startup-config" : "")
        );
      return show(s, id, check[2], this.mode !== "user");
    }
    const flush = () => {
      s.tables[id] = {};
      s.trace = [];
    };
    if (
      this.mode === "vlan" &&
      (cmd.startsWith("name ") || cmd === "no name")
    ) {
      const name = cmd === "no name" ? defaultName(this.vlan) : line.slice(5);
      if (
        !v.vlans[this.vlan] ||
        this.vlan === 1 ||
        !/^\S{1,32}$/.test(name) ||
        Object.entries(v.vlans).some(([n, t]) => +n !== this.vlan && t === name)
      )
        throw Error("Invalid or duplicate VLAN name");
      v.vlans[this.vlan] = name;
      return;
    }
    if (!exec && /^(no )?vlan /.test(cmd)) {
      const n = vlanId(cmd.split(" ").at(-1));
      if (!/^(no )?vlan \d+$/.test(cmd)) throw Error("Enter one VLAN ID");
      if (cmd.startsWith("no ")) {
        if (n === 1) throw Error("Cannot delete VLAN 1");
        delete v.vlans[n];
        this.mode = "config";
        flush();
        return;
      }
      if (!v.vlans[n]) {
        v.vlans[n] = defaultName(n);
        flush();
      }
      this.vlan = n;
      this.mode = "vlan";
      return;
    }
    if (!exec) {
      const match = cmd.match(/^(?:int|interface) (.+)$/);
      if (match) {
        this.port = portName(match[1]);
        this.mode = "port";
        return;
      }
      if (this.mode === "config" && cmd.startsWith("hostname ")) {
        const value = line.slice(9);
        if (!/^[a-z][a-z0-9-]{0,61}[a-z0-9]$|^[a-z]$/i.test(value))
          throw Error("Invalid hostname");
        v.hostname = value;
        return;
      }
    }
    if (this.mode === "port") {
      const p = this.port,
        q = v.ports[p];
      if (cmd === "switchport ?") return "access   mode   trunk";
      if (cmd === "switchport trunk ?") return "allowed   native";
      if (/^(no )?switchport /.test(cmd)) {
        const output = configurePort(v, q, cmd);
        flush();
        return output;
      }
      if (cmd === "no description") {
        q.description = "";
        return;
      }
      if (/^(desc|description) /.test(cmd)) {
        q.description = line.slice(line.indexOf(" ") + 1);
        return;
      }
      if (/^(no )?(shut|shutdown|mdix auto)$/.test(cmd)) {
        const was = status(s, id, p);
        if (cmd.endsWith("auto")) q.auto = !cmd.startsWith("no ");
        else q.shutdown = !cmd.startsWith("no ");
        if (was !== status(s, id, p)) {
          s.trace = [];
          for (const [m, port] of Object.entries(s.tables[id] || {}))
            if (port === p) delete s.tables[id][m];
          const c = cableAt(s, id, p);
          if (c) {
            const [next, other] = peer(c, id);
            for (const [m, port] of Object.entries(s.tables[next] || {}))
              if (port === other) delete s.tables[next][m];
          }
        }
        return;
      }
    }
    throw Error("Invalid input in this mode. Type ? for commands.");
  }
}
export function complete(mode, line) {
  const shared = ["exit"];
  const show = [
    "show interfaces status",
    "show vlan brief",
    "show interfaces trunk",
    "show interfaces",
    "show ip interface brief",
    "show mac address-table",
    "show mac address-table dynamic",
  ];
  const admin = [...show, "show running-config", "show startup-config"];
  const configs = ["interface", "end", ...admin.map((s) => "do " + s)];
  const choices = {
    user: [...show, "enable"],
    priv: [
      ...admin,
      "configure terminal",
      "disable",
      "write memory",
      "copy running-config startup-config",
      "clear mac address-table dynamic",
    ],
    config: [...configs, "hostname", "vlan", "no vlan"],
    vlan: [...configs, "name", "no name"],
    port: [
      ...configs,
      "switchport mode access",
      "switchport mode trunk",
      "switchport access vlan",
      "switchport trunk native vlan",
      "switchport trunk allowed vlan",
      "switchport trunk allowed vlan add",
      "switchport trunk allowed vlan remove",
      "shutdown",
      "no shutdown",
      "description",
      "no description",
      "mdix auto",
      "no mdix auto",
    ],
  };
  const words = line.trimStart().toLowerCase().split(/\s+/);
  const set = new Set(
    [...choices[mode], ...shared]
      .map((x) => x.split(" "))
      .filter((row) => words.every((w, i) => row[i]?.startsWith(w)))
      .map((row) => row[words.length - 1]),
  );
  if (set.size !== 1) return line;
  return [...words.slice(0, -1), ...set].join(" ") + " ";
}
