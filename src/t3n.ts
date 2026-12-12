// PasteShield — Terminal 3 (T3N) live client.
//
// LIVE mode only. Everything here needs a human to claim a key once at
// https://www.terminal3.io/claim-page (work email; the key is shown ONCE)
// and to run `npm run setup-live` — see docs/SETUP-T3.md. The agent never
// invents a DID or a key: both come from the authenticated session.
//
// Without T3N_API_KEY the server runs in LOCAL mode (src/seal.ts mirror)
// and every live-only route answers 503 with a clear message. No secret is
// ever written to a file, a log, or a chat by this module.
//
// API shapes below are taken from the INSTALLED SDK — @terminal3/t3n-sdk
// v5.47.1 (TenantClient, contracts.register/execute, maps.create,
// token.getUsage) — not guessed. The SDK is imported lazily so `npm test`
// and local demo runs work with no network and no credentials.

import { readFileSync } from "node:fs";

export interface LiveStatus {
  mode: "local" | "live";
  sdkInstalled: boolean;
  keyPresent: boolean;
  tenantDid: string | null;
  contractId: string | null;
  contractTail: string | null;
}

export function liveStatus(): LiveStatus {
  return {
    mode: process.env.T3N_API_KEY && process.env.T3N_CONTRACT_ID ? "live" : "local",
    sdkInstalled: false, // filled in by liveStatusAsync() when the SDK loads
    keyPresent: Boolean(process.env.T3N_API_KEY),
    tenantDid: process.env.T3N_TENANT_DID ?? null,
    contractId: process.env.T3N_CONTRACT_ID ?? null,
    contractTail: process.env.T3N_CONTRACT_TAIL ?? "pasteshield-vault",
  };
}

export async function liveStatusAsync(): Promise<LiveStatus> {
  const s = liveStatus();
  try {
    await import("@terminal3/t3n-sdk");
    s.sdkInstalled = true;
  } catch {
    s.sdkInstalled = false;
  }
  return s;
}

// The SDK's public types are large; we type the surface we use as `any`
// at the boundary and validate the values we read back. Nothing secret
// passes through here: only DIDs, contract ids and booleans.
/* eslint-disable @typescript-eslint/no-explicit-any */

async function loadSdk(): Promise<any> {
  try {
    return await import("@terminal3/t3n-sdk");
  } catch {
    throw new Error("@terminal3/t3n-sdk is not installed (run npm install)");
  }
}

/** Authenticate to T3N testnet and return the tenant DID. Throws on failure. */
export async function connectLive(): Promise<{
  tenantDid: string;
  t3n: any;
  tenant: any;
}> {
  const key = process.env.T3N_API_KEY;
  if (!key) {
    throw new Error("T3N_API_KEY is not set (live mode needs a claimed key)");
  }
  const sdk = await loadSdk();
  sdk.setEnvironment("testnet");
  const wasmComponent = await sdk.loadWasmComponent();
  const address = sdk.eth_get_address(key);
  const t3n = new sdk.T3nClient({
    trustAnchor: await sdk.resolveTrustAnchor("testnet"),
    wasmComponent,
    handlers: {
      EthSign: sdk.metamask_sign(address, undefined, key),
    },
  });
  await t3n.handshake();
  const did = await t3n.authenticate(sdk.createEthAuthInput(address));
  const tenantDid: string = did.value;
  const tenant = new sdk.TenantClient({
    t3n,
    baseUrl: sdk.getNodeUrl(),
    tenantDid,
  });
  await tenant.tenant.me();
  return { tenantDid, t3n, tenant };
}

/**
 * Register the compiled pasteshield-vault WASM component and create its
 * private map (readable/writable only by this contract). Returns the
 * contract id the dashboard shows as traction proof. Idempotent-ish: a
 * second run registers a new version — keep the printed contract_id.
 */
export async function registerContract(opts: {
  wasmPath: string;
  version?: string;
  tail?: string;
}): Promise<{ name: string; contractId: number; tenantDid: string }> {
  const { tenantDid, tenant } = await connectLive();
  const sdk = await loadSdk();
  const tail = opts.tail ?? process.env.T3N_CONTRACT_TAIL ?? "pasteshield-vault";
  const version = opts.version ?? "0.1.0";
  const wasm = readFileSync(opts.wasmPath);
  const res = await tenant.contracts.register({
    tail,
    version,
    wasm: new Uint8Array(wasm),
  });
  const mapName = sdk.canonicalTenantName(tenantDid, "pasteshield-vault");
  await tenant.maps.create({
    name: mapName,
    visibility: "Private",
    readers: { only: [res.contract_id] },
    writers: { only: [res.contract_id] },
  });
  return { name: res.name, contractId: res.contract_id, tenantDid };
}

/**
 * Call the vault contract's `check` in the enclave for a user who granted
 * this agent. Returns the enclave's answer (booleans + redacted text only).
 * The agent never sees a sealed value.
 */
export async function checkViaEnclave(opts: {
  piiDid: string;
  text: string;
}): Promise<unknown> {
  const contractId = process.env.T3N_CONTRACT_ID;
  if (!contractId) {
    throw new Error(
      "T3N_CONTRACT_ID is not set — run npm run setup-live first (docs/SETUP-T3.md)",
    );
  }
  const { tenant } = await connectLive();
  const tail = process.env.T3N_CONTRACT_TAIL ?? "pasteshield-vault";
  return tenant.contracts.execute(tail, {
    version: "0.1.0",
    functionName: "check",
    input: { pii_did: opts.piiDid, text: opts.text },
  });
}

/** T3N usage report (credits consumed) — the grant's traction evidence. */
export async function getLiveUsage(): Promise<unknown> {
  const { tenant } = await connectLive();
  return tenant.token.getUsage();
}
