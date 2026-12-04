import fs from "node:fs";
const missing = new Set();
for (const dir of ["app", "components"]) {
  for (const path of fs.readdirSync(dir, { recursive: true }).filter(path => path.endsWith(".jsx"))) {
    const text = fs.readFileSync(`${dir}/${path}`, "utf8");
    for (const match of text.matchAll(/(?:src|image)="(\/images\/[^\"]+)"/g)) {
      if (!fs.existsSync(`public${match[1]}`)) missing.add(match[1]);
    }
  }
}
if (missing.size) { console.error([...missing].join("\n")); process.exitCode = 1; }
else console.log("All local image references resolve to existing files.");
