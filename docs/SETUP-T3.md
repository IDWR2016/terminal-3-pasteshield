# Going live on Terminal 3 (T3N testnet)

Local demo mode needs nothing. Live mode needs a human, once — about 15
minutes. No payment, no mainnet, no real funds. Testnet only.

## 1. Claim a key

1. Go to <https://www.terminal3.io/claim-page> and sign in with a work email.
2. You get an API key and test credits instantly — no approval wait.
3. **The key is shown ONCE.** Copy it into your shell only:
   `export T3N_API_KEY=<key>`
   Never paste it into a file, a log, or a chat. There is no way to view it again.

## 2. Build the contract

```bash
npm run contract:build
# -> contract/target/wasm32-wasip2/release/pasteshield_vault.wasm
```

Verify the component interface before registering:

```bash
wasm-tools component wit contract/target/wasm32-wasip2/release/pasteshield_vault.wasm
# expect: import host:tenant/tenant-context@2.0.0
#         import host:interfaces/logging@2.4.0
#         import host:interfaces/kv-store@2.4.0
#         export z:pasteshield/contracts@0.1.0
```

## 3. Register + create the map

```bash
npm run setup-live
```

This authenticates (printing your `did:t3n:…` tenant DID), registers the
WASM component as tail `pasteshield-vault`, and creates the private map
`z:<tid>:pasteshield-vault` readable/writable only by the contract. It
prints a numeric `contract_id` — keep it.

Add the printed values to `.env` (never commit `.env`):

```
T3N_TENANT_DID=did:t3n:…
T3N_CONTRACT_ID=<number from setup-live>
T3N_CONTRACT_TAIL=pasteshield-vault
```

Restart the server and confirm:

```bash
curl localhost:3000/api/health   # expect "mode": "live"
```

### Deployed-app path (no shell, key never in chat)

Live mode needs **both** `T3N_API_KEY` and `T3N_CONTRACT_ID` — the key
alone keeps `/api/health` at `mode: local`, because sealed checks execute
against the registered contract. On the Vercel deployment
(https://terminal-3-pasteshield.vercel.app) registration can run from the
app itself instead of a shell:

1. In the host dashboard env (Production), set `T3N_API_KEY` by copying the
   shown-once key **directly from the claim tab into the env field** — never
   via chat, git, or a file. Also set `PASTESHIELD_SETUP_TOKEN` to a fresh
   random string of 16+ characters. Redeploy.
2. `POST /api/admin/setup-live` with header `x-setup-token: <token>`. The
   endpoint 404s without the token env, 401s on a wrong token, and 409s
   once a contract id exists, so it cannot re-register or burn credits.
   It returns the tenant DID + contract id (neither is secret).
3. Set `T3N_TENANT_DID`, `T3N_CONTRACT_ID`, `T3N_CONTRACT_TAIL=pasteshield-vault`
   in host env, **delete `PASTESHIELD_SETUP_TOKEN`**, redeploy.
4. `GET /api/health` must now say `"mode": "live"`.

## 4. How the live check works

`POST /api/check { did, text }` in live mode calls the enclave's `check`
through `tenant.contracts.execute` (see `src/t3n.ts`). The contract keys
records by `hex(calling_user_did)` — the customer who granted the agent —
never by a DID taken from the input. `store` and `forget` refuse delegated
calls: only the owner seals or deletes their own identifiers.

A user grants the agent from their own T3N session (member delegation in
the ADK walkthrough); until a grant exists, live `check` answers
`sealed: false` for that caller — which is the safe default, not an error.

## 5. Traction evidence (what the grant judges)

- **Credits consumed across unique DIDs:** `npm run setup-live` prints the
  live usage report at the end; the same numbers come from
  `tenant.token.getUsage()` (`src/t3n.ts:getLiveUsage`). Quote them in the
  DoraHacks submission with a screenshot of the dashboard.
- **User dashboard / analytics:** `GET /api/analytics` (rendered on the
  landing page) — totals, unique DIDs (SHA-256 hashed, never raw), scans
  per day. Demo-profile clicks are counted as scans but never as users:
  unique DIDs come only from real `check` calls.
- **Visibility (20%):** post from X tagging `@terminal3io`, join the
  developer Telegram group `@terminal3developer`, link the live demo.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `T3N_API_KEY is not set` | Key not exported in this shell |
| `trustAnchor` / handshake error | Wrong environment; the SDK defaults to testnet — check `setEnvironment("testnet")` in `src/t3n.ts` |
| Register rejects the WASM | Import-type mismatch — the node checks the WIT imports at registration. Compare `wasm-tools component wit` output with the docs' `host:interfaces@2.4.0` / `host:tenant@2.0.0`; see `docs/EVIDENCE.md` |
| `map does not exist` on first `store` | Re-run `npm run setup-live` — it creates the map |
| `check` returns `sealed: false` for a real user | No delegation grant yet, or the profile was sealed under a different DID |

## What is NOT done by this repo

- No key is ever stored in the repo. `.env` is gitignored.
- No mainnet, no real money, no production data. Everything is testnet.
- The demo profiles (`demo:ayu`, `demo:bimo`, `demo:sari`) are fictional.
