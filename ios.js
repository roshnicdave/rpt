import { ports, portName, longName, cableAt, peer, status } from "./ports.js";
const pad = (s, n) => s.slice(0, n - 1).padEnd(n);
const config = (v) =>
  [
    "hostname " + (v.hostname || "Switch"),
    ...ports.flatMap((p) => {
      const q = v.ports[p];
      return [
        "!",
        "interface " + longName(p),
        ...(q.description ? [" description " + q.description] : []),
        ...(q.shutdown ? [" shutdown"] : []),
        ...(!q.auto ? [" no mdix auto"] : []),
      ];
    }),
    "!",
    "end",
  ].join("\n");
function show(s, id, what, priv) {
  const v = s.devices[id];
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
          "1      " +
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
    const rows = Object.entries(s.tables[id] || {});
    return [
      "Vlan    Mac Address       Type        Ports",
      "----    -----------       --------    -----",
      ...rows.map(
        ([mac, p]) =>
          "   1    " +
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
      { user: ">", priv: "#", config: "(config)#", port: "(config-if)#" }[
        this.mode
      ]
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
        config: "hostname   interface   do   exit   end",
        port: "description   shutdown   mdix auto   no   do   exit   end",
      }[this.mode];
    if (cmd === "exit") {
      this.mode =
        this.mode === "port"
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
          "interfaces status   ip interface brief   mac address-table" +
          (this.mode !== "user" ? "   running-config   startup-config" : "")
        );
      return show(s, id, check[2], this.mode !== "user");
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
    config: [...configs, "hostname"],
    port: [
      ...configs,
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
