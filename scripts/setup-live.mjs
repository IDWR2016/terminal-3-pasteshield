// PasteShield — go-live script (needs a HUMAN, once).
//
//   1. Claim a key at https://www.terminal3.io/claim-page (work email).
//      The key is shown ONCE — save it in your shell, never in a file.
//   2. export T3N_API_KEY=<key>        (same shell, never committed)
//   3. npm run contract:build           (builds the WASM component)
//   4. npm run setup-live              (this script)
//
// What it does: authenticates to the T3N testnet, prints your tenant DID,
// registers the pasteshield-vault WASM component, creates its private map
// (readable/writable only by the contract), and prints the contract id.
// It NEVER prints the API key. Put the printed values into .env and restart
// the server — /api/health then reports mode "live".

import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { connectLive, registerContract, getLiveUsage } from "../src/t3n.ts";

const here = dirname(fileURLToPath(import.meta.url));
const WASM_PATH = join(
  here,
  "..",
  "contract",
  "target",
  "wasm32-wasip2",
  "release",
  "pasteshield_vault.wasm",
);

async function main() {
  if (!process.env.T3N_API_KEY) {
    console.error(
      "T3N_API_KEY is not set.\n" +
        "Claim a key at https://www.terminal3.io/claim-page, then:\n" +
        "  export T3N_API_KEY=<key>   # same shell only, never commit it\n" +
        "  npm run setup-live",
    );
    process.exit(1);
  }
  if (!existsSync(WASM_PATH)) {
    console.error(
      `WASM component not found at ${WASM_PATH}\nRun first: npm run contract:build`,
    );
    process.exit(1);
  }
  const wasm = readFileSync(WASM_PATH);
  console.log(`WASM component: ${wasm.length} bytes`);

  console.log("Connecting to T3N testnet…");
  const { tenantDid } = await connectLive();
  console.log(`Connected. Tenant DID: ${tenantDid}`);

  console.log("Registering pasteshield-vault…");
  const res = await registerContract({ wasmPath: WASM_PATH });
  console.log(`Registered: ${res.name}`);
  console.log(`Contract ID: ${res.contractId}`);
  console.log("");
  console.log("Add to your .env (never commit it):");
  console.log(`  T3N_TENANT_DID=${tenantDid}`);
  console.log(`  T3N_CONTRACT_ID=${res.contractId}`);
  console.log("  T3N_CONTRACT_TAIL=pasteshield-vault");
  console.log("");
  console.log("Then restart the server and check:");
  console.log("  curl localhost:3000/api/health   # expect mode: live");

  try {
    const usage = await getLiveUsage();
    console.log("Live usage report:", JSON.stringify(usage));
  } catch (e) {
    console.log(
      "Usage report not available yet (this is fine before first use):",
      e instanceof Error ? e.message : String(e),
    );
  }
}

main().catch((e) => {
  console.error("setup-live failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
