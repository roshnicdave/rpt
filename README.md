# rpt

A small desktop network simulator. The graphical app and CLI read and update the same local lab. No browser, background service or Node.js runtime is needed to run the compiled app.

## Build

Install CMake 3.20+, a C++17 toolchain, Git and Node.js 22+ with npm. On Ubuntu install xorg-dev and libgl1-mesa-dev. The first build fetches raylib and QuickJS-NG.

```sh
npm ci
npm test
npm run build
ctest --test-dir build -C Release --output-on-failure
```

Open build/rpt.app on macOS, build/rpt on Linux or build/Release/rpt.exe with a Windows Visual Studio build.

After a ping, use the arrows to step through individual transmissions. Pause, resume or replay the trace without sending another ping or changing the ARP cache.

## Control a running lab

Run the binary without arguments to open the GUI. Select PC2, type an IPv4 address with prefix, and press Enter. Alternatively use the same executable from a terminal. On macOS, from the project directory:

```sh
RPT=./build/rpt.app/Contents/MacOS/rpt
"$RPT" show
"$RPT" ip PC2 192.168.1.20/24
"$RPT" ping PC1 192.168.1.20
"$RPT" arp PC1
"$RPT" help
```

Use `rpt --stdio` for automation. Send one command per line. Each output line is a JSON object with result and state, or an error. The CLI works with the window closed. Each command takes a file lock, refreshes the session and atomically replaces changed state. The GUI checks for external updates every 200 ms.

State lives in .rpt under the user home directory on macOS and Linux, or under LOCALAPPDATA on Windows. Set RPT_HOME to a separate directory for an isolated lab. The reset command clears the current session.

## Try a port outage

1. On a fresh lab, give PC2 the address `192.168.1.20/24`. Ping it from PC1.
2. Select SW1 and press **I**. Check which port connects to PC2. The default is Fa0/2.
3. Enter these commands one at a time.

```text
enable
show interfaces status
show mac address-table dynamic
configure terminal
interface FastEthernet0/2
description Workstation
shutdown
do show ip interface brief
```

4. Press Escape twice and ping again. The disabled port blocks delivery. Reopen SW1's IOS console in the same window and enter `no shutdown`, then `end`. Repeat the ping.
5. To practice rewiring, select Fa0/2 in the switch inspector, press **D**, then **C**. Choose SW1 and PC2, pick an available port and confirm. Check the learned port after another ping.

## VLAN trunk lab

Press **L** on the canvas to swap labs. Each lab retains its own topology and configuration. From the CLI use `lab trunk` or `lab first`.

The VLAN trunk lab starts with two switches and four PCs. **1** tests PC1 to PC2 on VLAN 10. **2** tests PC3 to PC4 on VLAN 20. Repair VLAN 10 while keeping VLAN 20 working. Check both ends of the uplink using `show interfaces trunk`, `show vlan brief` and `show interfaces gi0/1 switchport`. Use **1** again to verify both paths. The check for VLAN 20 runs on a copy of the lab so that it does not change the live ARP cache or MAC table.

The simulator implements static access ports, normal Ethernet VLANs 1–1001 and 802.1Q trunks. The native VLAN defaults to 1. Traffic on the native VLAN travels untagged. Trunks allow all VLANs until explicitly restricted. An allowed VLAN must exist on the receiving switch to forward traffic. See [Cisco's VLAN configuration guide](https://www.cisco.com/c/en/us/td/docs/switches/lan/catalyst2960/software/release/15-0_1_se/configuration/guide/scg2960/swvlan.pdf).

## Canvas

On a Mac trackpad, pinch to zoom at the pointer and slide two fingers to pan. With a mouse, drag empty space to pan or hold Control while scrolling to zoom. Press **0** to restore the original view without changing the lab.

Shift-click devices to add or remove them from a selection. Shift-drag from empty space to add everything inside the rectangle. Drag any selected device to move the group together. Escape or a blank click clears the selection. The CLI equivalent of moving a group five percentage points to the right is `translate PC1,PC2 5 0`.

## Keyboard

| Context | Keys |
| --- | --- |
| Canvas | Tab cycles devices. Enter opens the focused device or runs the next task. Escape backs out. |
| Topology | P adds a PC, S adds a switch, C starts a cable. Plus and minus zoom. |
| Switch | Up and Down choose a row. D disconnects a cable. Enter starts a cable on a free port. I opens IOS. |
| Copper cable | Arrows select a free port. Tab changes ends between switches. X changes cable type. Enter connects. |
| IOS | Tab completes unique words. Up and Down recall commands. Left and Right move the cursor. ? lists commands. Ctrl+Z exits configuration. |
| Playback | Space pauses or resumes. Left and Right step through the trace. |
| Simulator commands | Slash opens the lab console. |

## Automation

Each `--stdio` process has its own IOS command mode per switch. Use one process for a sequence. IOS responses include `result.prompt` and `result.output`. Physical connections and configuration are shared with the desktop.

```text
disconnect PC2
connect PC2 SW1 Fa0/5 straight
add switch
connect SW1 SW2 Gi0/1 Gi0/1 cross
ios SW1 enable
ios SW1 configure terminal
ios SW1 interface fa0/5
ios SW1 shutdown
ios SW1 do show interfaces status
ios SW1 no shutdown
ios SW1 end
ios SW1 copy running-config startup-config
```

## Scope

The first lab simulates IPv4 hosts on layer 2 switches, MAC learning, ARP and ICMP. The copper port layout follows the [Catalyst 2960-8TC-L](https://www.cisco.com/c/dam/en_us/solutions/small-business/products/routers-switches/catalyst-2960-series-switches/C78-481303-02-2960-LAN-DS-0402.pdf). Each PC has one fixed MDI FastEthernet NIC. Switch ports default to [auto-MDIX](https://www.cisco.com/c/en/us/td/docs/switches/lan/catalyst2960/software/release/15-0_1_se/configuration/guide/scg2960/swint.pdf). Try `no mdix auto` to test cable polarity.

The IOS-style console implements a subset of EXEC, global configuration and interface modes, including hostname, descriptions, administrative state, auto-MDIX and running/startup configuration snapshots. It uses simplified output and errors. The lab persists running state across launches. Device reload, SFP, DTP, VTP, STP, routing and timer-based aging are outside this version. New ports start in access VLAN 1. Links forward immediately and loops are rejected. Replay timing is illustrative.

The executable embeds [QuickJS-NG](https://github.com/quickjs-ng/quickjs) to run the shared simulation and uses [raylib](https://github.com/raysan5/raylib) for native graphics.
