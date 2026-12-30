import { reachable, connect } from "./ports.js";
export const lesson = {
  title: "First ping",
  devices: {
    SW1: { kind: "switch", x: 50, y: 28 },
    PC1: { kind: "pc", x: 28, y: 67, ip: "192.168.1.10/24" },
    PC2: { kind: "pc", x: 72, y: 67 },
  },
  links: { PC1: "SW1", PC2: "SW1" },
  source: "PC1",
  destination: "PC2",
  suggestions: { PC1: "192.168.1.10/24", PC2: "192.168.1.20/24" },
};
export function objective(s, passed, lab = lesson) {
  if (s.lab === "trunk") {
    const repair =
      "Restore VLAN 10 between PC1 and PC2. Keep VLAN 20 working. Compare show interfaces trunk on both switches.";
    if (
      !["PC1", "PC2", "PC3", "PC4", "SW1", "SW2"].every((id) => s.devices[id])
    )
      return { label: "Restore lab", action: "reset", hint: repair };
    return {
      label: passed ? "Verified" : "VLAN 10",
      command: "ping PC1 192.168.10.12",
      hint: passed
        ? "Both VLANs passed. Inspect the tagged frames on Gi0/1."
        : repair,
    };
  }
  const { source, destination } = lab;
  for (const id of [source, destination]) {
    if (s.devices[id]?.kind !== "pc")
      return {
        label: "Restore lab",
        action: "reset",
        hint: "Reset to bring back the original devices.",
      };
  }
  const sw = s.links[source];
  if (!sw || !reachable(s, source, destination, true))
    return {
      label: "Connect hosts",
      action: "cable",
      hint: `Connect ${source} and ${destination} to linked switches or the same switch. Disconnect any incorrect cables first.`,
    };
  for (const id of [source, destination]) {
    if (!s.devices[id].ip)
      return {
        label: "Configure " + id,
        device: id,
        hint: `Try ${lab.suggestions[id]}. With a /24 prefix the first three numbers identify the network.`,
      };
  }
  const ip = s.devices[destination].ip.split("/")[0];
  return {
    label: passed ? "Ping again" : "Ping " + destination,
    command: `ping ${source} ${ip}`,
    hint: passed
      ? "The ARP cache stores the destination MAC address. A second ping can skip ARP."
      : "Both hosts need unique addresses on the same subnet. Click either PC to edit its address.",
  };
}

export const trunkLab = {
  title: "VLAN trunk",
  devices: {
    SW1: { kind: "switch", x: 26, y: 30 },
    SW2: { kind: "switch", x: 74, y: 30 },
    PC1: { kind: "pc", x: 14, y: 64, ip: "192.168.10.11/24" },
    PC2: { kind: "pc", x: 62, y: 64, ip: "192.168.10.12/24" },
    PC3: { kind: "pc", x: 38, y: 64, ip: "192.168.20.11/24" },
    PC4: { kind: "pc", x: 86, y: 64, ip: "192.168.20.12/24" },
  },
  links: { PC1: "SW1", PC2: "SW2", PC3: "SW1", PC4: "SW2" },
  source: "PC1",
  destination: "PC2",
  suggestions: {},
};
export function configureTrunkLab(s) {
  for (const id of ["SW1", "SW2"]) {
    const v = s.devices[id];
    v.hostname = id;
    v.vlans[10] = "Design";
    v.vlans[20] = "Sales";
    v.ports["Fa0/1"].access = 10;
    v.ports["Fa0/2"].access = 20;
    Object.assign(v.ports["Gi0/1"], {
      mode: "trunk",
      allowed: id === "SW1" ? "10,20" : "20",
    });
  }
  connect(s, "SW1", "SW2", "Gi0/1", "Gi0/1", "cross");
}
