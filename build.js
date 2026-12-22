import { build } from "esbuild";
import { readFileSync as read, writeFileSync, mkdirSync } from "node:fs";
const js = (
  await build({
    entryPoints: ["app.js"],
    bundle: true,
    minify: true,
    write: false,
  })
).outputFiles[0].text;
const icons = Object.fromEntries(
  "layers terminal rotate-ccw monitor cable mouse-pointer-2 x plus minus scan play arrow-right unplug trash-2 router circle-help"
    .split(" ")
    .map((i) => [
      i,
      read("node_modules/lucide-static/icons/" + i + ".svg", "utf8"),
    ]),
);
mkdirSync("dist", { recursive: true });
writeFileSync(
  "dist/rpt.html",
  read("index.html", "utf8")
    .replace("/*CSS*/", read("style.css", "utf8"))
    .replace(
      "/*JS*/",
      () => "const icons=" + JSON.stringify(icons) + ";\n" + js,
    ) +
    "<!--" +
    read("node_modules/lucide-static/LICENSE", "utf8") +
    "-->",
);
const bytes = read("dist/rpt.html").length;
console.log("Offline app size:", bytes, "bytes");
if (bytes > 50 * 1024)
  throw Error("Offline build exceeds 50 KiB. Review bundle growth.");
