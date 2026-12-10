import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const prodDir = path.join(rootDir, "env-prod");
const prodState = path.join(rootDir, "data", "workspace-state.json");
const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");
const forceRebuild = process.argv.includes("--rebuild") || process.argv.includes("--build-only");
const buildOnly = process.argv.includes("--build-only");

function runGit(args, cwd = rootDir) {
  return execFileSync("git", args, { cwd, encoding: "utf-8" }).trim();
}

if (!existsSync(prodDir)) {
  console.log("[ORIGINAL] Criando ambiente isolado de producao em env-prod (branch main)...");
  runGit(["worktree", "add", "env-prod", "main"]);
}

const prodEnv = {
  ...process.env,
  NODE_ENV: "production",
  NEXT_PUBLIC_THISTAK_ENV: "prod",
  THISTAK_STATE_FILE: prodState,
  THISTAK_DATA_ROOT: rootDir
};

const buildIdPath = path.join(prodDir, ".next", "BUILD_ID");
if (forceRebuild || !existsSync(buildIdPath)) {
  console.log("[ORIGINAL] Compilando versao estavel de producao em env-prod...");
  const buildRes = spawnSync(process.execPath, [nextBin, "build"], {
    cwd: prodDir,
    stdio: "inherit",
    env: prodEnv
  });
  if (buildRes.status !== 0) {
    console.error("[ORIGINAL] Falha ao compilar a versao de producao.");
    process.exit(buildRes.status ?? 1);
  }
}

if (buildOnly) {
  console.log("[ORIGINAL] Build de producao concluido com sucesso em env-prod/.next");
  process.exit(0);
}

let versionLabel = "main";
try {
  versionLabel = runGit(["describe", "--tags", "--always"], prodDir);
} catch {
  // segue com label padrao
}

console.log("");
console.log("==============================================================");
console.log(`  thistakOS - SISTEMA ORIGINAL / PRODUCAO (${versionLabel})`);
console.log("  Local:     http://localhost:4000");
console.log("  Tailscale: https://notezin.tail35b4f7.ts.net");
console.log("  Dados:     data/workspace-state.json (originais)");
console.log("==============================================================");
console.log("");

const child = spawn(process.execPath, [nextBin, "start", "--port", "4000"], {
  cwd: prodDir,
  stdio: "inherit",
  env: prodEnv
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
