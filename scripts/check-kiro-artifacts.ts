/**
 * npm run check:kiro
 * Validates the tracked .kiro workspace: spec files, steering front matter,
 * skill frontmatter (name matches folder), the custom agent, hook JSON, and
 * that every repo path or npm script they mention exists. Also guards the
 * Supabase service role key from client exposure.
 */
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const errors: string[] = [];
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as { scripts: Record<string, string> };

function read(rel: string): string | null {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) {
    errors.push(`missing ${rel}`);
    return null;
  }
  return fs.readFileSync(p, "utf8");
}

function frontMatter(rel: string, text: string): Record<string, string> | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!m) {
    errors.push(`${rel}: no YAML front matter`);
    return null;
  }
  const out: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (kv) out[kv[1]] = kv[2].trim();
  }
  return out;
}

/** Check backticked repo paths and `npm run x` scripts mentioned in a doc. */
function checkReferences(rel: string, text: string) {
  for (const m of text.matchAll(/npm run ([a-z][\w:-]*)/g)) {
    if (!pkg.scripts[m[1]]) errors.push(`${rel}: npm script "${m[1]}" does not exist`);
  }
  for (const m of text.matchAll(/`((?:app|lib|components|db|scripts|tests|e2e|docs|templates|fixtures|public|drizzle)\/[^`*<>\s#]+)`/g)) {
    const p = m[1].replace(/[),.:]+$/, "");
    if (!fs.existsSync(path.join(root, p))) errors.push(`${rel}: path ${p} does not exist`);
  }
  for (const m of text.matchAll(/#\[\[file:([^\]]+)\]\]/g)) {
    if (!fs.existsSync(path.join(root, m[1]))) errors.push(`${rel}: file reference ${m[1]} does not exist`);
  }
}

// Specs
for (const f of ["requirements.md", "design.md", "tasks.md"]) read(`.kiro/specs/wish-and-dread/${f}`);

// Steering
for (const f of ["product.md", "tech.md", "structure.md"]) read(`.kiro/steering/${f}`);
for (const f of fs.readdirSync(path.join(root, ".kiro/steering"))) {
  const rel = `.kiro/steering/${f}`;
  const t = read(rel);
  if (!t) continue;
  const fm = frontMatter(rel, t);
  if (fm && !["always", "fileMatch", "manual", "auto"].includes(fm.inclusion)) errors.push(`${rel}: inclusion must be always, fileMatch, manual or auto`);
  if (fm?.inclusion === "fileMatch" && !fm.fileMatchPattern) errors.push(`${rel}: fileMatch needs fileMatchPattern`);
  checkReferences(rel, t);
}

// Skills
for (const name of ["wish-dread-media-qa", "wish-dread-release-check"]) {
  const rel = `.kiro/skills/${name}/SKILL.md`;
  const t = read(rel);
  if (!t) continue;
  const fm = frontMatter(rel, t);
  if (fm?.name !== name) errors.push(`${rel}: name must be "${name}"`);
  if (!fm?.description || fm.description.length < 40) errors.push(`${rel}: description should say what it covers and when to use it`);
  if (!/^[a-z0-9-]+$/.test(fm?.name ?? "")) errors.push(`${rel}: name must be lowercase letters, digits and hyphens`);
  checkReferences(rel, t);
}

// Agent
const agents = fs.existsSync(path.join(root, ".kiro/agents")) ? fs.readdirSync(path.join(root, ".kiro/agents")) : [];
if (agents.length === 0) errors.push("no custom agent in .kiro/agents");
for (const f of agents) {
  const rel = `.kiro/agents/${f}`;
  const t = read(rel)!;
  const fm = frontMatter(rel, t);
  if (!fm?.name || !fm.description) errors.push(`${rel}: needs name and description`);
  if (/"write"|@builtin|"\*"/.test(fm?.tools ?? "")) errors.push(`${rel}: QA agent should not have write or wildcard tools`);
  for (const m of t.matchAll(/(?:file|skill):\/\/([^\s"]+)/g)) {
    if (!m[1].includes("*") && !fs.existsSync(path.join(root, m[1]))) errors.push(`${rel}: resource ${m[1]} does not exist`);
  }
}

// Hooks
const hookDir = path.join(root, ".kiro/hooks");
const hooks = fs.existsSync(hookDir) ? fs.readdirSync(hookDir).filter((f) => f.endsWith(".json")) : [];
if (hooks.length === 0) errors.push("no hooks in .kiro/hooks");
const triggers = ["PreToolUse", "PermissionRequest", "PostToolUse", "SessionStart", "Stop", "SubagentStop", "UserPromptSubmit", "PreTaskExec", "PostTaskExec", "PreCompact", "PostCompact", "PostFileCreate", "PostFileSave", "PostFileDelete"];
for (const f of hooks) {
  const rel = `.kiro/hooks/${f}`;
  try {
    const j = JSON.parse(read(rel)!) as { version?: string; hooks?: Array<{ name?: string; trigger?: string; action?: { type?: string; command?: string } }> };
    if (j.version !== "v1" || !Array.isArray(j.hooks)) errors.push(`${rel}: expected { version: "v1", hooks: [...] }`);
    for (const h of j.hooks ?? []) {
      if (!h.name || !triggers.includes(h.trigger ?? "")) errors.push(`${rel}: hook needs a name and a supported trigger`);
      const script = /npm run ([\w:-]+)/.exec(h.action?.command ?? "")?.[1];
      if (script && !pkg.scripts[script]) errors.push(`${rel}: npm script ${script} does not exist`);
    }
  } catch (e) {
    errors.push(`${rel}: invalid JSON (${(e as Error).message})`);
  }
}

// .gitignore keeps .kiro tracked and secrets out
const gi = read(".gitignore") ?? "";
if (/^\.kiro\/?$/m.test(gi)) errors.push(".gitignore must not ignore .kiro");
for (const s of [".env", ".env.local"]) if (!new RegExp(`^${s.replace(".", "\\.")}$`, "m").test(gi)) errors.push(`.gitignore must ignore ${s}`);

// Service role key stays server-only
const walk = (dir: string): string[] =>
  fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : /\.(ts|tsx)$/.test(d.name) ? [path.join(dir, d.name)] : []));
for (const f of [...walk("app"), ...walk("components"), ...walk("lib")]) {
  const t = fs.readFileSync(path.join(root, f), "utf8");
  if (/NEXT_PUBLIC_[A-Z_]*(KEY|SECRET|SERVICE)/.test(t)) errors.push(`${f}: secret exposed through NEXT_PUBLIC_`);
  if (t.startsWith('"use client"') && /supabase-adapter|SUPABASE_SERVICE_ROLE_KEY|BREVO_API_KEY/.test(t)) errors.push(`${f}: client component references a server secret`);
}

if (errors.length) {
  for (const e of errors) console.error(`FAIL ${e}`);
  process.exit(1);
}
console.log(`OK: specs, ${fs.readdirSync(path.join(root, ".kiro/steering")).length} steering files, 2 skills, ${agents.length} agent(s), ${hooks.length} hook file(s) are valid.`);
