# PasteShield — check before you paste it into AI

> Built for the **Terminal 3 Build+Scale Agent Micro Grant**
> (DoraHacks, deadline 24 Dec 2026).
> Live demo: https://terminal-3-pasteshield.vercel.app (local mode until
> live TEE activation below completes)

Every day, people paste emails, phone numbers, API keys and company secrets
into AI chats — where that text is stored, logged, and sometimes trained on.
PasteShield checks your text **before** you send it, and hands you back a
safe, redacted copy.

Your own identifiers stay sealed inside a **Terminal 3 (T3N) TEE contract**.
The agent asks the enclave yes/no questions only — it never sees your name,
your email, or your secrets.

## What it does

- **Generic scan** — emails, phones, API keys/tokens (OpenAI, Anthropic,
  Stripe, Google, AWS, GitHub, Slack), JWTs, private keys, card numbers
  (Luhn-checked), IBANs (mod-97), IPs, password assignments, credential
  URLs incl. DB connection strings, ID-shaped numbers. Returns masked
  findings, a risk level, and a redacted copy. Method in `docs/SCAN-METHOD.md`.
- **Stable placeholders + local restore** — or paste the placeholder version
  (`<EMAIL_1>`): the same value always maps to the same placeholder, so the
  AI can still reason about "the same address in both lines". The
  placeholder→value mapping never leaves your browser/device; paste the
  AI's answer back and real values are restored locally. Repo scanners
  (gitleaks/TruffleHog) never see a chat paste, and heavyweight PII stacks
  (Presidio) need an NLP pipeline — PasteShield is one click, no signup.
- **Sealed check** — seal your own identifiers (names, emails, phones,
  employee IDs, secrets). PasteShield answers booleans per category + a
  redacted copy. The agent never learns a sealed value.
- **Public dashboard** — the traction proof the grant is judged on: total
  scans, sealed checks, unique DIDs (SHA-256 hashed, never stored raw),
  scans/day. Pasted text is never stored.
- **MCP server** — `npm run mcp` serves PasteShield over stdio JSON-RPC
  (tools `scan_text`, `seal_identifiers`, `check_text`,
  `forget_identifiers`, `health`) for Claude Code / Desktop / Cursor.
  Agent card at `/.well-known/agent-card.json`.
- **No signup, no wallet** to try it: three fictional demo profiles
  (Ayu / Bimo / Sari) run against the local mirror, so anyone can click and
  see a sealed leak — or a clean result — in seconds.
- **Anonymous local session** — visitors scan/redact immediately under a
  random id kept only in their browser, labelled honestly
  “anonymous local session — not a DID”. It is never counted as a unique
  DID or as T3N traction, and live TEE sealing still waits for the
  operator's claimed Terminal 3 key (the UI and `/api/health` say so).
- **Copy Redacted + Open ChatGPT / Claude** — one click copies the
  placeholder (pseudonymized) text and opens the chat in a new tab; if the
  browser blocks the clipboard, the safe text is shown for manual copy.
- **Prompt leak score + shareable challenge** — every scan gets a 0–100
  leak score from the real detector (formula below), and
  `/?sample=dev-paste#try` preloads a fictional sample, scans it (47/100:
  API key + email), and shows its score so others can “test your prompt
  leak score” from one link. The HR-email sample scores 22/100.
- **One-click Share Result** — every result previews the exact share text
  (score + band + finding count + challenge link; the pasted text is never
  included), then **Share my leak score** opens the native share sheet
  (Web Share API) where available and falls back to copying the text for
  X / Reddit / Discord / Telegram. Logic in
  `dashboard/public/share-text.js`, tested directly by `test/share.test.ts`.
- **Distribution kit + owner checklist** — copy-ready launch posts for
  X / Reddit / Discord / Telegram in `docs/DISTRIBUTION-KIT.md` (honest
  "just launched" copy, no fake traction), and the exact human-only steps
  in `docs/OWNER-CHECKLIST.md` (Render deploy → claim key + `setup-live`
  → upload video → spread kit → submit BUIDL, with minute estimates).

## Leak score formula (transparent, no invented numbers)

Each finding adds `weight × confidence × 0.5^(repeat-1)` (repeats of the
same type count half each time), rounded and capped at 100. Confidence:
high ×1, medium ×0.8, low ×0.5. Weights: private key 40 · API key 35 ·
card 35 · IBAN 30 · JWT 30 · credential URL 30 · password assignment 25 ·
email 12 · phone 12 · ID number 10 · IP 6. Bands: 0 clean, 1–19 low,
20–39 moderate, 40–69 high, 70–100 severe. Example: one email + one phone
= 12 + 12×0.8 = 21.6 → **22/100**. Code: `leakScoreOf` in `src/detect.ts`;
the API returns the per-category breakdown with every scan.

## Quick start (local demo, no credentials)

```bash
npm install
npm run verify           # Rust tests (7) + TypeScript tests (48)
npm start                # http://localhost:3000
npm run mcp              # MCP server on stdio
```

## Going live (needs a human, once)

1. Claim a key at <https://www.terminal3.io/claim-page> (work email; the key
   is shown **once**).
2. `npm run contract:build` — builds the WASM component.
3. `npm run setup-live` — registers the `pasteshield-vault` contract on the
   T3N testnet and creates its private map. Save the printed `contract_id`.
4. Fill `.env` (see `.env.example`), restart — `/api/health` shows
   `"mode": "live"`.

Full steps, grants, and troubleshooting: `docs/SETUP-T3.md`.

## Deploy the public demo (free, 1-click — needs the owner's account)

**Chosen host: Vercel Hobby (free, no card)** — Render's free Blueprint
stops at a card-verification gate, Koyeb requires a card, and Hugging Face
Docker Spaces require a paid plan. `api/index.ts` + `vercel.json` run the
whole handler as one serverless function; local demo mode needs **no
secrets**. Import this repo at vercel.com (Continue with GitHub, framework
**Other**) and deploy — full steps in `docs/DEPLOY-VERCEL.md`. For live TEE
mode, add `T3N_API_KEY` and `T3N_CONTRACT_ID` in the Vercel dashboard only
— never commit them. `render.yaml`/`Dockerfile` remain for any Docker host:
`docker build -t pasteshield . && docker run -p 3000:3000 pasteshield`.

## Layout

```
contract/            Rust TEE contract (pasteshield-vault)
  wit/               world.wit + hand-written host-interface deps (from docs)
  src/logic.rs       sealed-profile validation + yes/no rules + redaction
  src/lib.rs         WASM glue (store / check / forget)
  tests/logic.rs     2 integration tests (same cases as the TS mirror)
src/                 TypeScript agent + HTTP server (no framework)
  detect.ts          generic PII/secret detectors + redaction
  seal.ts            local mirror of the contract rules (demo mode)
  t3n.ts             T3N live client (@terminal3/t3n-sdk v5.47.1)
  analytics.ts       counts-only traction store (DIDs hashed)
  server.ts          dashboard + JSON API
  mcp.ts             MCP server (stdio)
dashboard/public/    static dashboard (no build step)
scripts/             setup-live.mjs
docs/                SETUP-T3.md, SCAN-METHOD.md, LAUNCH-PLAN.md, EVIDENCE.md,
                     DISTRIBUTION-KIT.md, OWNER-CHECKLIST.md
video/               DEMO.md (2-min demo video script)
submission/          SUBMISSION.md (checklist + submission copy)
```

## API

| Route | What |
|---|---|
| `GET /api/health` | `{ ok, mode: "live" \| "local", t3n, time }` |
| `POST /api/scan` `{ text, did?, sessionId? }` | Generic scan + leak score + redacted/pseudonymized copy (anonymous `sessionId` is not a DID) |
| `GET /api/sample?sample=hr-email` | Challenge sample + detector-computed leak score + share path |
| `POST /api/seal` `{ did, profile }` | Seal identifiers (local mode) |
| `POST /api/check` `{ did, text }` | Sealed yes/no check + generic scan |
| `POST /api/forget` `{ did }` | Delete a sealed profile |
| `POST /api/demo-seal` `{ profileId }` | Seal a fictional demo profile |
| `GET /api/profiles` | Demo profiles + sample texts |
| `GET /api/analytics` | Traction summary (counts only) |
| `GET /.well-known/agent-card.json` | Agent card |

## Honesty notes

- The scanner is a deterministic heuristic, not an ML classifier and not a
  guarantee. It misses obfuscated secrets and can flag innocent numbers.
  Names are only caught if you seal them first.
- Demo-profile clicks are counted as scans but never as users. Unique DIDs
  come only from real DID calls; DIDs are SHA-256 hashed before storage.
  Anonymous local sessions and demo ids are explicitly excluded from the
  unique-DID count — they are not DIDs and not T3N traction.
- The WIT host bindings (`contract/wit/deps/`) are hand-written from the
  public T3 docs. Registration is the moment the node checks the import
  types — live registration is still pending a claimed key
  (see `docs/EVIDENCE.md`).
- Testnet only. No mainnet, no real funds, no financial or medical advice.
- Demo profiles are fictional people; never paste real secrets into any demo.

## Status

- Agent + dashboard: local end-to-end smoke test verified 11 Dec 2026
  (see `docs/EVIDENCE.md`); `npm run verify` green.
- TEE contract v0.1.0: tests 7/7, WASM component builds (261,599 bytes,
  sha256 `5c10a630…` — see `docs/EVIDENCE.md`), interface verified with
  `wasm-tools` (imports `host:tenant/tenant-context@2.0.0`,
  `host:interfaces/{logging,kv-store}@2.4.0`; exports
  `z:pasteshield/contracts@0.1.0`).
- Live contract registration: **pending env paste** — key claimed and
  20,000 test credits issued 12 Dec 2026, but the claim key is an ETH
  signing key for the SDK session, not a stateless `X-T3N-Api-Key`
  agent key (keyed discovery `whoami`/`contracts.list` returned HTTP
  400 `bad_request`, verified 12 Dec 2026). Registration therefore
  still needs the key in the Vercel host env plus
  `POST /api/admin/setup-live`, or `npm run setup-live` in a shell
  (`docs/SETUP-T3.md`). No tenant DID, contract id, or credit usage is
  claimed until that runs.
- Public deploy: **live** https://terminal-3-pasteshield.vercel.app
  (`/api/health` ok, mode local). Demo video:
  https://youtu.be/ntsgpTPXRf8. DoraHacks BUIDL submit: **pending**
  traction — see `submission/SUBMISSION.md`.

## License

MIT.
