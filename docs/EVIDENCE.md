# Evidence — what was actually verified, and what was not

Date: 11 Dec 2026 (build day). All commands run on this VM unless noted.

## Verified

- **TypeScript typecheck:** `npx tsc --noEmit` — clean.
- **TypeScript tests:** `npm test` — **21/21 pass** (detect 8, sealed vault 6,
  HTTP API 6, MCP 1). Run: `npm test`.
- **Rust tests:** `cargo test` — **7/7 pass** (5 unit in `contract/src/logic.rs`,
  2 integration in `contract/tests/logic.rs`). The Rust and TypeScript sealed
  checks are tested against the same cases.
- **WASM component builds:** `npm run contract:build` →
  `contract/target/wasm32-wasip2/release/pasteshield_vault.wasm`,
  261,599 bytes, sha256
  `5c10a63025f56650357c495affe58da73bfdd28603e121d032c06ca0134839f1`.
  `wasm-tools component wit` confirms:
  - imports `host:tenant/tenant-context@2.0.0`,
    `host:interfaces/logging@2.4.0`, `host:interfaces/kv-store@2.4.0`
  - exports `z:pasteshield/contracts@0.1.0`
  - (plus the usual `wasi:*` imports Rust std needs)
- **SDK:** `@terminal3/t3n-sdk@5.47.1` installed; `TenantClient`,
  `contracts.register/execute`, `maps.create`, `token.getUsage` signatures
  read from the installed `dist/index.d.ts` and used in `src/t3n.ts` —
  not guessed from docs alone.
- **End-to-end smoke test (local mode, 11 Dec 14:38 UTC):**
  - `GET /api/health` → `{"ok":true,"mode":"local",…,"sdkInstalled":true}`
  - `POST /api/scan` on “Ayu Lestari at ayu@example.id or 0812-3456-7890,
    key sk-proj-…” → `risk: critical`, 1 email + 1 phone + 1 API key,
    redacted copy with no secret visible.
  - `POST /api/demo-seal` (`demo:ayu`) → ok; `POST /api/check` on the HR
    email draft → all 5 sealed categories hit, redacted copy clean.
  - `GET /api/analytics` → totals counted (2 scans, 1 sealed check,
    1 unique DID hash), no text stored.
  - Landing page `GET /` → 200, 11,783 bytes; agent card → 200.
- **MCP smoke test:** `tools/list` returns all 5 tools; `scan_text` over
  stdio returns masked findings + redacted copy (covered by `npm test`).

## NOT yet verified (needs a human / the live network)

- **Live T3N registration.** The WIT host bindings
  (`contract/wit/deps/*.wit`) are hand-written from the public docs' interface
  names. Registration is the moment the node checks the import types — a
  mismatch there means adjusting the WIT and re-registering, exactly as
  happened to SignalVault's `kv-store key: list<u8>` fix. This needs Bos to
  claim a key and run `npm run setup-live` (docs/SETUP-T3.md, ~15 min).
- **Live enclave `check`.** Until registration, `/api/check` runs the local
  mirror. The mirror implements the same rules and is tested against the
  same cases, but it is not an enclave.
- **Public deploy + demo video + DoraHacks submit.** Not done — see
  `submission/SUBMISSION.md`.
- **Real users.** Zero so far. Traction work starts after deploy; see
  `docs/LAUNCH-PLAN.md`.

## Tooling notes (for the next builder)

- Rust was installed fresh on this VM via rustup (cargo 1.100.1) +
  `wasm32-wasip2` target. `cargo install wasm-tools` FAILS to compile
  `wit-component` from source on this toolchain — use the prebuilt release
  binary instead (`~/.local/bin/wasm-tools`, v1.264.0).
- `/tmp` is a 512 MB tmpfs and filled up during the build (cargo install
  leftovers, 422 MB). If a build fails with “No space left on device”,
  check `df -h /tmp` first.
