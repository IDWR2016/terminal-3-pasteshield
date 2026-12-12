# Deploy on Vercel Hobby (free, no card) — chosen host

Render's free Blueprint now stops at a card-verification gate ($1
authorization), Koyeb requires a credit card ($29 hold), and Hugging Face
Docker Spaces require a paid PRO plan to create. **Vercel Hobby is the
host that is actually free with no card**: sign up with GitHub, import
this repo, deploy. Hobby is personal/non-commercial use; exceeding a
limit pauses the feature instead of billing.

## How it runs

- `api/index.ts` — the whole PasteShield handler (`src/server.ts`) as one
  Node serverless function. `vercel.json` rewrites every path to it and
  ships `dashboard/**` via `includeFiles`.
- No build command, framework preset **Other**, install `npm install`.
- Vercel's filesystem is read-only except `/tmp`: analytics + the local
  vault mirror go to `/tmp` (set in `api/index.ts`). Counts are ephemeral
  per instance and reset on cold start — judged T3N traction comes from
  the enclave usage report, never from this file. Live TEE mode needs no
  disk at all.
- Verified locally by simulating the function handler: `/api/health`
  ok (mode local), `/?sample=dev-paste` scores 47/100, `/api/scan`,
  `/api/analytics`, dashboard root 200. Tests 48/48.

## Deploy steps (browser, ~5 min)

1. vercel.com → **Sign Up / Log In → Continue with GitHub** (account
   `IDWR2016`). Hobby plan, no card.
2. **Add New → Project → Import Git Repository** →
   `IDWR2016/terminal-3-pasteshield` (Adjust GitHub App Permissions if
   the repo is not listed).
3. Framework Preset **Other**; leave Root Directory `./`; Build Command
   empty/off; Install Command `npm install` (from `vercel.json`).
4. **Deploy**. Open the production URL and verify:
   - `<URL>/api/health` → `"ok": true`, `"mode": "local"` first.
   - `<URL>/?sample=dev-paste#try` → 47/100 + Share Result.
5. Live TEE env (after `npm run setup-live` prints contract id + DID):
   Project → **Settings → Environment Variables** → add for Production:
   `T3N_API_KEY` (paste only here, never git/chat), `T3N_CONTRACT_ID`,
   `T3N_TENANT_DID`, `T3N_CONTRACT_TAIL=pasteshield-vault` → **Save** →
   Deployments → **Redeploy** latest → `<URL>/api/health` must say
   `"mode": "live"`.

Every push to `main` redeploys automatically.
