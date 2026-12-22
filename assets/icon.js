// Run with Node 22+ on macOS to regenerate all native icon formats.
import { crc32, deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync as save, rmSync, mkdtempSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
process.chdir(import.meta.dirname);
function draw(size) {
  const data = Buffer.alloc(size * (4 * size + 1));
  const rect = (x, y, w, h, c) => {
    const k = size / 32;
    for (let j = Math.round(y * k); j < Math.round((y + h) * k); j++)
      for (let i = Math.round(x * k); i < Math.round((x + w) * k); i++)
        data.writeUInt32BE(c * 256 + 255, j * (4 * size + 1) + 1 + 4 * i);
  };
  const d = 0x321d31,
    shade = 0xb5645a,
    face = 0xffb875,
    rim = 0xffebbd,
    orange = 0xffad43;
  const pair = (x, y, w, h, c) => {
    rect(x, y, w, h, c);
    rect(32 - x - w, y, w, h, c);
  };
  if (size === 16) {
    rect(4, 4, 24, 26, d);
    rect(2, 8, 28, 20, d);
    pair(4, 2, 6, 6, d);
    pair(6, 4, 2, 4, face);
    rect(4, 10, 24, 16, face);
    rect(6, 8, 20, 20, face);
    rect(6, 10, 20, 12, d);
    pair(10, 14, 2, 4, orange);
    rect(14, 18, 4, 2, orange);
    rect(20, 24, 4, 2, d);
  } else {
    // silhouette, paws and stepped ears
    rect(4, 8, 24, 20, d);
    rect(2, 10, 28, 16, d);
    rect(3, 9, 26, 18, d);
    pair(5, 27, 7, 3, d);
    pair(6, 27, 5, 2, shade);
    for (let i = 0; i < 7; i++) {
      pair(4, 2 + i, 4 + i, 1, d);
      pair(5, 3 + i, 2 + i, 1, rim);
    }
    for (let i = 0; i < 4; i++) pair(6, 5 + i, 1 + i, 1, 0xf28472);
    rect(4, 9, 24, 17, shade);
    rect(5, 8, 22, 19, shade);
    rect(3, 10, 26, 15, shade);
    rect(4, 9, 23, 16, face);
    rect(5, 8, 21, 17, face);
    rect(3, 10, 25, 14, face);
    rect(5, 8, 21, 1, rim);
    rect(4, 9, 2, 1, rim);
    rect(3, 10, 1, 13, rim);
    rect(6, 10, 20, 13, rim);
    rect(5, 11, 22, 11, rim);
    rect(6, 10, 20, 12, shade);
    rect(5, 11, 22, 10, shade);
    rect(7, 11, 18, 11, d);
    rect(6, 12, 20, 9, d);
    rect(7, 13, 18, 7, 0x46253a);
    rect(8, 12, 16, 9, 0x46253a);
    pair(10, 14, 2, 4, orange);
    pair(10, 14, 2, 1, rim);
    pair(8, 18, 3, 1, 0xf47d80);
    pair(14, 17, 1, 1, orange);
    rect(15, 18, 2, 1, orange);
    rect(7, 24, 6, 1, shade);
    rect(22, 23, 3, 2, d);
    rect(23, 23, 2, 1, 0x98f6ae);
  }
  const int = (n) => {
    const b = Buffer.alloc(4);
    b.writeUInt32BE(n);
    return b;
  };
  function chunk(name, bytes) {
    const b = Buffer.concat([Buffer.from(name), bytes]);
    return Buffer.concat([int(bytes.length), b, int(crc32(b))]);
  }
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk(
      "IHDR",
      Buffer.concat([int(size), int(size), Buffer.from([8, 6, 0, 0, 0])]),
    ),
    chunk("IDAT", deflateSync(data)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
save("rpt.png", draw(256));
const sizes = [16, 32, 48, 64, 128, 256],
  header = Buffer.alloc(6 + 16 * sizes.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
const images = sizes.map((n, i) => {
  const img = draw(n),
    p = 6 + i * 16;
  header[p] = header[p + 1] = n % 256;
  header[p + 4] = 1;
  header[p + 6] = 32;
  header.writeUInt32LE(img.length, p + 8);
  header.writeUInt32LE(offset, p + 12);
  offset += img.length;
  return img;
});
save("rpt.ico", Buffer.concat([header, ...images]));
const dir = mkdtempSync(join(tmpdir(), "rpt-")),
  set = join(dir, "rpt.iconset");
mkdirSync(set);
for (const n of [16, 32, 128, 256, 512])
  for (const scale of [1, 2])
    save(
      join(set, "icon_" + n + "x" + n + (scale === 2 ? "@2x" : "") + ".png"),
      draw(n * scale),
    );
execFileSync("iconutil", ["-c", "icns", set, "-o", "rpt.icns"]);
rmSync(dir, { recursive: true });
