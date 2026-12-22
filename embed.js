import { build } from "esbuild";
import { writeFileSync } from "node:fs";
const js = (
  await build({
    entryPoints: ["desktop.js"],
    bundle: true,
    write: false,
    minify: true,
  })
).outputFiles[0].text;
writeFileSync(
  process.argv[2] || "bundle.h",
  'static const char source[]=R"rpt(' + js + ')rpt";',
);
