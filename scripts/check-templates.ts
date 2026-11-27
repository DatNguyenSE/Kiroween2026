/**
 * npm run check:templates [path/to/manifest.json]
 * Exits nonzero and names the failing entry when the manifest and files disagree.
 */
import fs from "node:fs";
import path from "node:path";
import { checkManifest } from "../lib/templates-check";

async function main() {
  const manifestPath = path.resolve(process.argv[2] ?? path.join(process.cwd(), "templates", "manifest.json"));
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const issues = await checkManifest(manifest, process.cwd());
  if (issues.length) {
    for (const i of issues) console.error(`FAIL ${i.entry}: ${i.message}`);
    process.exit(1);
  }
  console.log(`OK: ${manifest.templates.length} template(s) match their files and the audio and 30 s limits.`);
}

main().catch((e) => {
  console.error(`FAIL manifest: ${(e as Error).message}`);
  process.exit(1);
});
