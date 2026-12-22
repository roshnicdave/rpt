import { reachable } from "./ports.js";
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
