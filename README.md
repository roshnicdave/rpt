# rpt

An offline network simulator for learning how computers communicate on a LAN.

Build with Node.js 22 or later and npm.

```sh
npm ci
npm run build
```

Open `dist/rpt.html` in a modern browser. This single file includes the simulator, styles and graphics. You can copy it to another computer without installing Node.js there.

Choose PC2, assign it `192.168.1.20/24`, then ping it from PC1. Repeat the ping to see the effect of the ARP cache.

## Development

- `npm test` runs the network and lesson tests.
- `npx playwright install chromium` followed by `node smoke.js` checks the built file with networking disabled.
- `node cli.js` reads one command per line and returns JSON. Enter `help` for the command list.

The first lab models PC-to-switch links, IPv4 addressing, MAC learning, ARP and ICMP. Configuration changes clear learned tables. Replay timing is illustrative. The console uses simulator commands and does not emulate Cisco IOS.
