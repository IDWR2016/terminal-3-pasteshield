# PasteShield — check before you paste it into AI

> Built for the **Terminal 3 Build+Scale Agent Micro Grant**
> (DoraHacks, deadline 24 Dec 2026).
> Live demo: *(deploy URL here after launch — see docs/LAUNCH-PLAN.md)*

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

## Quick start (local demo, no credentials)

```bash
npm install
npm run verify           # Rust tests (7) + TypeScript tests (27)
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
docs/                SETUP-T3.md, SCAN-METHOD.md, LAUNCH-PLAN.md, EVIDENCE.md
video/               DEMO.md (2-min demo video script)
submission/          SUBMISSION.md (checklist + submission copy)
```

## API

| Route | What |
|---|---|
| `GET /api/health` | `{ ok, mode: "live" \| "local", t3n, time }` |
| `POST /api/scan` `{ text, did? }` | Generic scan + redacted copy |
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
  come only from real `check` calls; DIDs are SHA-256 hashed before storage.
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
- Live contract registration: **pending** — needs a claimed key
  (`docs/SETUP-T3.md`).
- Public deploy + demo video + DoraHacks BUIDL submit: **pending** —
  see `submission/SUBMISSION.md`.

## License

MIT.
