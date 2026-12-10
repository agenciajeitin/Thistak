import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const prodDir = path.join(rootDir, "env-prod");
const prodState = path.join(rootDir, "data", "workspace-state.json");
const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");
const tscBin = path.join(rootDir, "node_modules", "typescript", "bin", "tsc");

const rawArgs = process.argv.slice(2);
const forceRelease = rawArgs.includes("--force");
const customMessage = rawArgs.filter((a) => a !== "--force").join(" ").trim();

function git(args, cwd = rootDir) {
  return execFileSync("git", args, { cwd, encoding: "utf-8" }).trim();
}

function getNextTag() {
  const tagsRaw = git(["tag", "-l", "v*"]);
  const tags = tagsRaw
    .split(/\r?\n/)
    .map((t) => t.trim())
    .filter((t) => /^v\d+\.\d+\.\d+$/.test(t));

  if (tags.length === 0) return "v1.0.1";

  tags.sort((a, b) => {
    const pa = a.slice(1).split(".").map(Number);
    const pb = b.slice(1).split(".").map(Number);
    for (let i = 0; i < 3; i++) {
      if (pa[i] !== pb[i]) return pb[i] - pa[i];
    }
    return 0;
  });

  const [maj, min, pat] = tags[0].slice(1).split(".").map(Number);
  return `v${maj}.${min}.${pat + 1}`;
}

console.log("");
console.log("==============================================================");
console.log("  thistakOS - LIBERAR ATUALIZACAO PARA O SISTEMA ORIGINAL");
console.log("==============================================================");

const currentBranch = git(["rev-parse", "--abbrev-ref", "HEAD"]);
if (currentBranch !== "dev") {
  console.error(`[ERRO] Voce esta na branch '${currentBranch}'. Troque para 'dev' antes de liberar.`);
  process.exit(1);
}

console.log("\n[1/5] Verificando TypeScript na versao de testes (dev)...");
const tc = spawnSync(process.execPath, [tscBin, "--noEmit"], {
  cwd: rootDir,
  stdio: "inherit"
});
if (tc.status !== 0) {
  console.error("\n[ABORTADO] Existem erros de TypeScript na versao de testes. O sistema original nao foi tocado.");
  process.exit(1);
}

console.log("\n[2/5] Salvando alteracoes da versao de testes (dev)...");
const status = git(["status", "--porcelain"]);
if (status) {
  git(["add", "-A"]);
  const stamp = new Date().toISOString().replace("T", " ").slice(0, 16);
  const msg = customMessage || `Atualizacao testada (${stamp})`;
  git(["commit", "-m", msg]);
  console.log(`      Commit criado em dev: "${msg}"`);
} else {
  console.log("      Nenhuma alteracao pendente fora de commit em dev.");
}

const aheadCount = Number(git(["rev-list", "--count", "main..dev"]));
if (aheadCount === 0 && !forceRelease) {
  console.log("\n[AVISO] A versao de testes (dev) ja esta identica ao sistema original (main). Nada a liberar.");
  process.exit(0);
}

if (!existsSync(prodDir)) {
  console.log("\n[3/5] Criando pasta isolada env-prod (branch main)...");
  git(["worktree", "add", "env-prod", "main"]);
}

const prevMainCommit = git(["rev-parse", "HEAD"], prodDir);
const nextTag = getNextTag();

console.log(`\n[3/5] Promovendo dev -> main (${aheadCount} commit(s) -> ${nextTag})...`);
try {
  git(["merge", "--no-edit", "dev"], prodDir);
} catch (err) {
  console.error("\n[ERRO] Conflito ao mesclar dev em main. Revertendo env-prod...");
  try {
    git(["merge", "--abort"], prodDir);
  } catch {
    git(["reset", "--hard", prevMainCommit], prodDir);
  }
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}

console.log("\n[4/5] Compilando build de producao em env-prod...");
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
  console.error("\n[ERRO] Build de producao falhou! Revertendo sistema original para a versao anterior segura...");
  git(["reset", "--hard", prevMainCommit], prodDir);
  console.error("       Dica: se o Sistema Original (:4000) estiver aberto, feche a janela dele e rode novamente.");
  process.exit(1);
}

console.log(`\n[5/5] Registrando versao ${nextTag}...`);
const tagMsg = customMessage || `Release ${nextTag}`;
git(["tag", "-a", nextTag, "-m", tagMsg], prodDir);

const dataDir = path.join(rootDir, "data");
mkdirSync(dataDir, { recursive: true });
writeFileSync(
  path.join(dataDir, "release-meta.json"),
  JSON.stringify({ version: nextTag, releasedAt: Date.now(), acknowledged: false }, null, 2),
  "utf-8"
);

console.log("");
console.log("==============================================================");
console.log(`  SUCESSO! Versao ${nextTag} liberada no Sistema Original!`);
console.log("  Para aplicar agora na porta 4000:");
console.log("  -> Feche (se estiver aberto) e abra 'Abrir-Original-4000.cmd'");
console.log("     ou rode 'npm run prod'.");
console.log("  -> Para desfazer a qualquer momento: 'npm run rollback'");
console.log("==============================================================");
console.log("");
