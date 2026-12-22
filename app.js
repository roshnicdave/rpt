import { initial, run, mac } from "./engine.js";
import { art } from "./art.js";
const $ = (id) => document.getElementById(id);
const icon = (k) => icons[k];
document
  .querySelectorAll("i")
  .forEach((i) => (i.outerHTML = icon(i.textContent)));
let s = initial(),
  selected,
  cable,
  zoom = 1,
  epoch = 0,
  passed = false;
const side = $("side"),
  world = $("world"),
  statusBox = $("status");
try {
  const saved = JSON.parse(localStorage.getItem("rpt.v1"));
  if (saved) {
    s = saved.s;
    passed = saved.passed;
  }
} catch {}
function persist() {
  try {
    localStorage.setItem("rpt.v1", JSON.stringify({ s, passed }));
  } catch {}
}
const target = "192.168.1.20/24";
function note(msg = "") {
  statusBox.textContent = msg;
  statusBox.hidden = !msg;
}
function draw() {
  $("devices").innerHTML = Object.entries(s.devices)
    .map(
      ([id, v]) =>
        `<button class="node ${selected === id ? "selected" : ""}" data-id="${id}" style="left:${v.x}%;top:${v.y}%">${art(v.kind === "pc")}<label>${id}<small class="${!v.ip && v.kind === "pc" ? "orange" : ""}">${v.kind === "pc" ? v.ip?.split("/")[0] || "Set IP address" : "L2 switch"}</small></label></button>`,
    )
    .join("");
  document.querySelectorAll(".node").forEach((el) => {
    el.onclick = () => choose(el.dataset.id);
    el.onpointerdown = (e) => {
      const id = el.dataset.id,
        box = world.getBoundingClientRect();
      el.setPointerCapture(e.pointerId);
      el.onpointermove = (t) => {
        if (Math.hypot(t.clientX - e.clientX, t.clientY - e.clientY) < 5)
          return;
        const x = Math.min(
            90,
            Math.max(10, (100 * (t.clientX - box.left)) / box.width),
          ),
          y = Math.min(
            80,
            Math.max(14, (100 * (t.clientY - box.top)) / box.height),
          );
        run(s, `move ${id} ${x} ${y}`);
        el.style.left = x + "%";
        el.style.top = y + "%";
        wires();
        el.onclick = null;
      };
      el.onlostpointercapture = () => {
        el.onpointermove = null;
        if (!el.onclick)
          setTimeout(() => {
            draw();
            persist();
          }, 0);
      };
    };
  });
  wires();
}
function wires() {
  $("wires").innerHTML = Object.entries(s.links)
    .map(([a, b]) => {
      const p = s.devices[a],
        q = s.devices[b];
      return `<line x1="${p.x}%" y1="${p.y}%" x2="${q.x}%" y2="${q.y}%" stroke="#bc8270" stroke-width="2"/>`;
    })
    .join("");
}
function choose(id) {
  if (cable) {
    if (cable === true) {
      cable = id;
      note("Now choose the other device");
      return;
    }
    const [pc, sw] = s.devices[id].kind === "pc" ? [id, cable] : [cable, id];
    tool("select");
    execute("connect " + pc + " " + sw);
    return;
  }
  selected = id;
  side.hidden = false;
  render();
}
function panel() {
  const v = s.devices[selected];
  side.innerHTML = `<div class="row">${icon(v ? "network" : "book-open")}${v ? "Device" : "Lab guide"}<div class="grow"></div><button id="dismiss" title="Close">${icon("x")}</button></div>`;
  const body = document.createElement("div");
  side.append(body);
  $("dismiss").onclick = () => {
    if (v) choose(null);
    else side.hidden = true;
  };
  if (v) {
    const pc = v.kind === "pc";
    body.innerHTML = `<div class="kicker">${pc ? "END HOST" : "LAYER 2 SWITCH"}</div><h1>${selected}</h1>
 <p>${pc ? mac(selected) + " · " + (s.links[selected] || "Disconnected") : "Learned MAC addresses and connected hosts"}</p>
 ${
   pc
     ? `<label>IPv4 address / prefix<input id="address" placeholder="192.168.1.20/24" value="${v.ip || ""}"></label>
 <p>${selected === "PC2" ? "For this lab, enter <code>" + target + "</code>. The /24 prefix means the first three octets identify the network." : "Use a unique address in the same subnet as the other PC."}</p>
 <button class="primary" id="save">Apply address</button>
 <label>Ping destination<input id="dest" value="${selected === "PC1" ? "192.168.1.20" : "192.168.1.10"}"></label><button id="send">${icon("play")}Send ping</button><h4>ARP cache</h4>`
     : ""
 }
 <pre>${run(s, (pc ? "arp " : "mac ") + selected)}</pre>
 ${pc && s.links[selected] ? '<button id="unlink">' + icon("unplug") + "Disconnect</button>" : ""}
 <button id="remove">${icon("trash-2")}Remove device</button>`;
    if (pc) {
      $("save").onclick = () => {
        if (execute("ip " + selected + " " + $("address").value.trim()))
          choose(null);
      };
      $("address").onkeydown = (e) => {
        if (e.key === "Enter") $("save").click();
      };
      $("send").onclick = () =>
        execute("ping " + selected + " " + $("dest").value.trim());
      if ($("unlink"))
        $("unlink").onclick = () => execute("disconnect " + selected);
    }
    $("remove").onclick = () => execute("remove " + selected);
    return;
  }
  const linked = s.links.PC1 === "SW1" && s.links.PC2 === "SW1";
  const ready =
    linked &&
    s.devices.PC2.ip === target &&
    s.devices.PC1.ip === "192.168.1.10/24";
  const n = passed ? 3 : ready ? 2 : linked ? 1 : 0;
  const steps = [
    [
      "Connect the devices",
      linked
        ? "Both PCs are wired to SW1."
        : "Use the cable tool to connect both PCs to SW1.",
    ],
    [
      "Assign IP addresses",
      ready
        ? "Both PCs share a /24 subnet."
        : "Set PC2 to <code>" +
          target +
          "</code>. PC1 should use <code>192.168.1.10/24</code>.",
    ],
    [
      "Ping PC2",
      passed
        ? "PC1 received an echo reply."
        : "Send a ping from PC1 and watch the packets travel.",
    ],
  ];
  body.innerHTML = `<div class="kicker">LAB 01 &nbsp; / &nbsp; FUNDAMENTALS</div><h1>First ping</h1><p>Get two computers talking to each other through a switch.</p>
 <div class="row"><small>${n} of 3 complete</small></div><div class="progress">${steps.map((_, i) => `<span class="${i < n ? "done" : ""}"></span>`).join("")}</div>
 ${steps.map(([title, hint], i) => `<div class="step"><span class="num ${i < n ? "done" : i === n ? "current" : ""}">${i < n ? icon("check") : i + 1}</span><div>${title}<p>${hint}</p></div></div>`).join("")}
 <button class="primary" id="action">${["Connect devices", "Configure PC2", "Send ping", "Ping again"][n]} ${icon("arrow-right")}</button>
 ${passed ? "<p>PC1 now remembers PC2’s MAC address. Ping again to see how the ARP cache saves a broadcast.</p>" : ""}`;
  $("action").onclick = () => {
    if (!s.devices.PC1 || !s.devices.PC2 || !s.devices.SW1) {
      $("reset").click();
      return;
    }
    if (!linked) tool("cable");
    else if (!ready) choose(s.devices.PC2.ip === target ? "PC1" : "PC2");
    else execute("ping PC1 192.168.1.20");
  };
}
function render() {
  draw();
  panel();
}
async function replay(result, key, success) {
  for (const step of s.trace) {
    if (epoch !== key) return;
    note(step.label);
    const start = s.devices[step.from];
    const dots = step.to.map((id) => {
      const dot = document.createElement("b"),
        end = s.devices[id];
      dot.style.cssText =
        "position:absolute;width:12px;height:12px;background:#ff9b38;box-shadow:0 0 14px #ff9b38;transform:translate(-50%,-50%);pointer-events:none";
      world.append(dot);
      dot.animate(
        [start, end].map((p) => ({ left: p.x + "%", top: p.y + "%" })),
        { duration: 620, fill: "forwards" },
      );
      return dot;
    });
    await new Promise((r) => setTimeout(r, 640));
    dots.forEach((d) => d.remove());
  }
  if (epoch === key) {
    note(result);
    if (success) {
      passed = true;
      persist();
      if (!selected) panel();
    }
  }
}
function execute(line) {
  try {
    const result = run(s, line),
      [cmd, a, b] = line.split(/\s+/);
    if (!["show", "help", "mac", "arp"].includes(cmd)) {
      epoch++;
      note();
      if (cmd === "ping") {
        const success =
          a === "PC1" &&
          b === "192.168.1.20" &&
          result.startsWith("Reply") &&
          s.devices.PC2?.ip === target &&
          s.devices.PC1.ip === "192.168.1.10/24" &&
          s.links.PC2 === "SW1";
        replay(result, epoch, success);
      } else if (cmd !== "move") passed = false;
      if (cmd === "reset") {
        selected = null;
        tool("select");
        setZoom(1);
      }
      persist();
      if (!s.devices[selected]) selected = null;
      render();
    }
    return result;
  } catch (e) {
    note(e.message);
    return false;
  }
}
function tool(name) {
  cable = name === "cable";
  document
    .querySelectorAll("[data-tool]")
    .forEach((b) =>
      b.classList.toggle(
        "active",
        b.dataset.tool === (cable ? "cable" : "select"),
      ),
    );
  note(cable ? "Choose a PC and a switch" : "");
  if (["pc", "switch"].includes(name)) {
    const id = execute("add " + name);
    if (id) choose(id);
  }
}
document
  .querySelectorAll("[data-tool]")
  .forEach((b) => (b.onclick = () => tool(b.dataset.tool)));
$("reset").onclick = () => {
  if (confirm("Restore the original topology and clear progress?"))
    execute("reset");
};
$("guide").onclick = () => {
  side.hidden = !selected && !side.hidden;
  selected = null;
  render();
};
$("terminal").onclick = () => {
  $("shell").showModal();
  $("line").focus();
};
$("close").onclick = () => $("shell").close();
$("log").textContent =
  "rpt · Simulator commands (not Cisco IOS)\n" + run(s, "help") + "\n";
$("command").onsubmit = (e) => {
  e.preventDefault();
  const line = $("line").value.trim();
  $("log").textContent +=
    "\n› " + line + "\n" + (execute(line) || statusBox.textContent) + "\n";
  $("line").value = "";
  $("log").scrollTop = $("log").scrollHeight;
};
function setZoom(z) {
  zoom = Math.max(0.6, Math.min(1.4, z));
  world.style.transform = "scale(" + zoom + ")";
  $("scale").textContent = Math.round(100 * zoom) + "%";
}
$("in").onclick = () => setZoom(zoom + 0.1);
$("out").onclick = () => setZoom(zoom - 0.1);
$("fit").onclick = () => setZoom(1);
tool("select");
setZoom(1);
render();
