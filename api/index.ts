// Vercel serverless entry — the whole PasteShield handler as one function.
// vercel.json rewrites every path here; static dashboard files ship via
// includeFiles. Vercel's filesystem is read-only except /tmp, so analytics
// and the local vault mirror live there (ephemeral per instance — counts
// reset on cold start; judged T3N traction comes from the enclave usage
// report, not this file). Live TEE mode is unaffected: it needs only the
// T3N_API_KEY / T3N_CONTRACT_ID env vars from the Vercel dashboard.

process.env.PASTESHIELD_ANALYTICS_PATH ??= "/tmp/pasteshield-analytics.json";
process.env.PASTESHIELD_VAULT_PATH ??= "/tmp/pasteshield-vault.json";

import { createHandler } from "../src/server.js";

export default createHandler();
