/**
 * npm run check:docs
 * - every relative Markdown link in README.md and docs/*.md resolves
 * - DEMO_SCRIPT.md shot list fits in 180 s and shows the product by 15 s
 * - DEVPOST.md has the live app, GitHub and YouTube fields
 * - TEST_REPORT.md mentions every verification scenario 27.1–27.10
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const errors: string[] = [];
const docs = ["README.md", ...fs.readdirSync(path.join(root, "docs")).filter((f) => f.endsWith(".md")).map((f) => `docs/${f}`)];

for (const rel of docs) {
  const text = fs.readFileSync(path.join(root, rel), "utf8");
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = m[1];
    if (/^(https?:|mailto:|#|kiro-)/.test(target)) continue;
    const clean = target.split("#")[0];
    if (!clean) continue;
    if (!fs.existsSync(path.resolve(root, path.dirname(rel), clean))) errors.push(`${rel}: broken link ${target}`);
  }
}

const demo = fs.readFileSync(path.join(root, "docs/DEMO_SCRIPT.md"), "utf8");
const times = [...demo.matchAll(/^\|\s*(\d+):(\d{2})–(\d+):(\d{2})\s*\|/gm)].map((m) => ({ start: +m[1] * 60 + +m[2], end: +m[3] * 60 + +m[4] }));
if (times.length === 0) errors.push("DEMO_SCRIPT.md: no timed shot list found");
else {
  const end = Math.max(...times.map((t) => t.end));
  if (end > 180) errors.push(`DEMO_SCRIPT.md: ends at ${end} s, over 180 s`);
  if (times[0].start > 15) errors.push("DEMO_SCRIPT.md: the first shot starts after 15 s");
}

const devpost = fs.readFileSync(path.join(root, "docs/DEVPOST.md"), "utf8");
for (const label of ["Live app", "Public GitHub repo", "Demo video"]) if (!devpost.includes(label)) errors.push(`DEVPOST.md: missing field "${label}"`);

const report = fs.readFileSync(path.join(root, "docs/TEST_REPORT.md"), "utf8");
for (let i = 1; i <= 10; i++) if (!report.includes(`27.${i}`)) errors.push(`TEST_REPORT.md: scenario 27.${i} not mentioned`);

if (errors.length) {
  for (const e of errors) console.error(`FAIL ${e}`);
  process.exit(1);
}
console.log(`OK: ${docs.length} docs, links resolve, demo script ${Math.max(...times.map((t) => t.end))} s, Devpost fields present, scenarios 27.1–27.10 reported.`);
