/**
 * npm run check:release
 * Pre-judging checklist. Fails on missing docs, licenses or attributions;
 * reports (without failing) the external items still open, such as Devpost URLs.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const fails: string[] = [];
const open: string[] = [];
const ok: string[] = [];
const exists = (p: string) => fs.existsSync(path.join(root, p));
const text = (p: string) => (exists(p) ? fs.readFileSync(path.join(root, p), "utf8") : "");

for (const d of ["README.md", "LICENSE", "docs/DEPLOYMENT.md", "docs/TEMPLATES.md", "docs/JUDGE_GUIDE.md", "docs/TEST_REPORT.md", "docs/KIRO_USAGE.md", "docs/DEVPOST.md", "docs/DEMO_SCRIPT.md", "docs/ATTRIBUTIONS.md"]) {
  if (exists(d)) ok.push(`doc ${d}`);
  else fails.push(`missing ${d}`);
}

const attributions = text("docs/ATTRIBUTIONS.md");
const manifest = JSON.parse(text("templates/manifest.json")) as { templates: Array<{ kind: string; greeting?: { file: string }; scare?: { file: string } }> };
for (const t of manifest.templates) {
  for (const f of [t.greeting?.file, t.scare?.file]) {
    if (f && !attributions.includes(path.basename(f))) fails.push(`no attribution for ${f}`);
  }
}
const pkg = JSON.parse(text("package.json")) as { dependencies: Record<string, string> };
for (const dep of Object.keys(pkg.dependencies).filter((d) => d.startsWith("@fontsource/"))) {
  if (!attributions.includes(dep)) fails.push(`no attribution for font ${dep}`);
}
if (!/MIT License/.test(text("LICENSE"))) fails.push("LICENSE is not MIT");

const vercel = JSON.parse(text("vercel.json") || "{}") as { crons?: Array<{ path: string }> };
if (vercel.crons?.some((c) => c.path === "/api/cron/cleanup")) ok.push("daily cleanup cron configured");
else fails.push("vercel.json has no /api/cron/cleanup cron");

const envEx = text(".env.example");
for (const v of ["DATABASE_URL", "DIRECT_URL", "SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "BREVO_API_KEY", "EMAIL_FROM", "CRON_SECRET", "DEMO_ENABLED", "APP_BASE_URL", "HASH_SALT"]) {
  if (!new RegExp(`^${v}=$`, "m").test(envEx)) fails.push(`.env.example must list ${v}= with no value`);
}

ok.push(`email mode here: ${process.env.BREVO_API_KEY ? "Brevo (real provider configured)" : "mock mailbox (no BREVO_API_KEY): real email NOT verified"}`);
ok.push(`demo switch here: DEMO_ENABLED=${process.env.DEMO_ENABLED ?? "(unset = on)"}`);

const devpost = text("docs/DEVPOST.md");
for (const m of devpost.matchAll(/\[(TODO[^\]]*)\]/g)) open.push(`DEVPOST placeholder: ${m[1]}`);
const report = text("docs/TEST_REPORT.md");
if (/NOT VERIFIED/i.test(report)) open.push("TEST_REPORT.md lists items marked NOT VERIFIED (external setup)");

for (const s of ok) console.log(`OK    ${s}`);
for (const s of open) console.log(`OPEN  ${s}`);
for (const s of fails) console.error(`FAIL  ${s}`);
process.exit(fails.length ? 1 : 0);
