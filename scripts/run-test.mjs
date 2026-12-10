import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const dataDir = path.join(rootDir, "data");
const testState = path.join(dataDir, "workspace-state.test.json");
const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");

mkdirSync(dataDir, { recursive: true });

if (!existsSync(testState)) {
  writeFileSync(
    testState,
    JSON.stringify(
      {
        openAppIds: [],
        focusedAppId: null,
        theme: "light",
        dockItems: [],
        windows: {},
        apps: {}
      },
      null,
      2
    ),
    "utf-8"
  );
  console.log("[TESTE] Banco de testes zerado criado em data/workspace-state.test.json.");
}

console.log("");
console.log("==============================================================");
console.log("  thistakOS - AMBIENTE DE TESTES E ATUALIZACOES (branch dev)");
console.log("  URL:   http://localhost:4001");
console.log("  Dados: data/workspace-state.test.json (isolado do original)");
console.log("==============================================================");
console.log("");

const child = spawn(process.execPath, [nextBin, "dev", "--port", "4001"], {
  cwd: rootDir,
  stdio: "inherit",
  env: {
    ...process.env,
    NEXT_PUBLIC_THISTAK_ENV: "test",
    THISTAK_STATE_FILE: testState,
    THISTAK_DATA_ROOT: rootDir
  }
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
