import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");
const prodState = path.join(dataDir, "workspace-state.json");
const testState = path.join(dataDir, "workspace-state.test.json");
const testBackup = path.join(dataDir, "workspace-state.test.bak.json");

mkdirSync(dataDir, { recursive: true });

if (!existsSync(prodState)) {
  console.error("[ERRO] Arquivo original data/workspace-state.json nao encontrado.");
  process.exit(1);
}

if (existsSync(testState)) {
  copyFileSync(testState, testBackup);
  console.log("[SYNC] Backup dos dados de teste antigos salvo em data/workspace-state.test.bak.json");
}

copyFileSync(prodState, testState);
console.log("[SYNC] Dados do sistema original copiados para o ambiente de testes (data/workspace-state.test.json).");
