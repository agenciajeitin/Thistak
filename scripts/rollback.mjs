import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const prodDir = path.join(rootDir, "env-prod");
const prodState = path.join(rootDir, "data", "workspace-state.json");
const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");

function git(args, cwd = rootDir) {
  return execFileSync("git", args, { cwd, encoding: "utf-8" }).trim();
}

const tags = git(["tag", "-l", "v*", "--sort=-creatordate"])
  .split(/\r?\n/)
  .map((t) => t.trim())
  .filter(Boolean);

const arg = process.argv[2]?.trim();

if (arg === "--list" || tags.length === 0) {
  console.log("Versoes disponiveis:", tags.length ? tags.join(", ") : "(nenhuma)");
  process.exit(0);
}

let targetTag = arg;
if (!targetTag) {
  if (tags.length < 2) {
    console.log(`Apenas uma versao registrada (${tags[0]}). Nao ha versao anterior para rollback.`);
    process.exit(0);
  }
  targetTag = tags[1];
}

if (!tags.includes(targetTag)) {
  console.error(`[ERRO] Versao '${targetTag}' nao encontrada. Disponiveis: ${tags.join(", ")}`);
  process.exit(1);
}

if (!existsSync(prodDir)) {
  git(["worktree", "add", "env-prod", "main"]);
}

console.log(`\n[ROLLBACK] Restaurando Sistema Original (main / env-prod) para ${targetTag}...`);
git(["reset", "--hard", targetTag], prodDir);

console.log("[ROLLBACK] Recompilando build de producao...");
const buildRes = spawnSync(process.execPath, [nextBin, "build"], {
  cwd: prodDir,
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_ENV: "production",
    NEXT_PUBLIC_THISTAK_ENV: "prod",
    THISTAK_STATE_FILE: prodState,
    THISTAK_DATA_ROOT: rootDir
  }
});

if (buildRes.status !== 0) {
  console.error("[ERRO] Falha ao recompilar apos rollback.");
  process.exit(1);
}

console.log(`\n[OK] Sistema Original restaurado para ${targetTag}! Reinicie 'Abrir-Original-4000.cmd' (ou 'npm run prod').`);
