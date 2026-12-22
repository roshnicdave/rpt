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

## Scope

The first lab simulates IPv4 hosts on layer 2 switches, MAC learning, ARP and ICMP. Configuration changes clear learned tables. Replay timing is illustrative. The console uses simulator commands and does not emulate Cisco IOS.

The executable embeds [QuickJS-NG](https://github.com/quickjs-ng/quickjs) to run the shared simulation and uses [raylib](https://github.com/raysan5/raylib) for native graphics.
