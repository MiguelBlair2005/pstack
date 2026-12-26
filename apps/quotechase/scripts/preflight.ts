// Go-live env preflight for QuoteChase.
//
// Reads the Vercel side from process.env, overlaying apps/quotechase/.env.local
// for local runs, and the Convex side from `bunx convex env list
// --include-values`, parsed in memory only. The report names variables and
// sides. It never prints a value, so the output is safe to paste anywhere.
//
// Exit 0 means no errors. Exit 1 means errors, or the Convex env list failed.
//
// Run: bun run verify:preflight
// Extra args after `--` go to `convex env list`, for example `-- --prod`.

import { readFileSync } from "node:fs";
import { checkPreflight } from "../src/lib/preflight";

function parseDotenv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

function loadVercelEnv(): Record<string, string | undefined> {
  const merged: Record<string, string | undefined> = {};
  try {
    Object.assign(merged, parseDotenv(readFileSync(".env.local", "utf8")));
  } catch {
    // No .env.local. process.env alone is the Vercel side, as in production.
  }
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) merged[key] = value;
  }
  return merged;
}

function loadConvexEnv(extraArgs: string[]): Record<string, string> | null {
  const proc = Bun.spawnSync(["bunx", "convex", "env", "list", "--include-values", ...extraArgs], {
    stdout: "pipe",
    stderr: "pipe",
  });
  if (proc.exitCode !== 0) return null;
  return parseDotenv(new TextDecoder().decode(proc.stdout));
}

const extraArgs = process.argv.slice(2).filter((arg) => arg !== "--");
const convex = loadConvexEnv(extraArgs);

if (convex === null) {
  console.log("preflight: FAILED to list Convex env vars (bunx convex env list --include-values)");
  console.log("preflight: run `bunx convex dev --once` once, then retry");
  process.exit(1);
}

const report = checkPreflight({ vercel: loadVercelEnv(), convex });

console.log(`preflight: polar mode ${report.polarMode}, ok ${report.ok}`);
for (const warning of report.warnings) console.log(`preflight warning: ${warning}`);
for (const error of report.errors) console.log(`preflight error: ${error}`);
console.log(
  report.ok
    ? "preflight: PASS (warnings above do not block go-live)"
    : `preflight: FAIL (${report.errors.length} error${report.errors.length === 1 ? "" : "s"})`,
);

process.exit(report.ok ? 0 : 1);
