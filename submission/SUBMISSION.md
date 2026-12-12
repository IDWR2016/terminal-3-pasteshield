# Submission checklist — Terminal 3 Build+Scale Agent Micro Grant

Hackathon: <https://dorahacks.io/hackathon/t3-build-scale-grant/detail>
Deadline: **24 Dec 2026 15:59 UTC (22:59 WIB)**.
Prize: $1,800 cash pool, top 2 builders. Judging: traction 80%, visibility 20%.

## Ready now

- [x] Public GitHub repo (MIT): https://github.com/IDWR2016/terminal-3-pasteshield
- [x] README with setup/run, architecture, honesty notes
- [x] Agent runs locally with zero credentials: `npm install && npm start`
- [x] Tests green: `npm run verify` (48 TS + 7 Rust); `tsc --noEmit` clean
- [x] One-click Share Result (Web Share API + copy fallback) on every result
- [x] Distribution kit (`docs/DISTRIBUTION-KIT.md`) + owner checklist
      (`docs/OWNER-CHECKLIST.md`) — exact human steps, in order, timed
- [x] WASM TEE contract builds + interface verified (`wasm-tools component wit`)
- [x] MCP server (5 tools) + agent card (`/.well-known/agent-card.json`)
- [x] Public traction dashboard (`/api/analytics` on the landing page)
- [x] Demo video script (`video/DEMO.md`)

## Still needs Bos (a human)

- [ ] **Claim a T3 key** (~15 min, work email) at
  https://www.terminal3.io/claim-page — key shown ONCE, keep it in the
  shell only. Then `npm run setup-live` to register the contract and get
  the `contract_id`. Until this is done the demo runs on the local mirror
  and no T3N credits are consumed.
- [ ] **Public deploy** of the demo (host of Bos's choice) + put the URL in
  the README and the DoraHacks submission. Localhost does not count for
  traction.
- [ ] **Record + upload the demo video** (script in `video/DEMO.md`, ~2 min).
- [ ] **Join + participate**: follow Terminal 3 on X, join Telegram
  `@terminal3developer`, post the demo tagging `@terminal3io`.
- [ ] **Submit the BUIDL on DoraHacks**: repo link + demo video link.
  (Do NOT auto-submit — Bos does this, or confirms it.)
- [ ] **Traction push** until 24 Dec: daily X posts (see `docs/LAUNCH-PLAN.md`).

## Submission copy (paste into DoraHacks)

**Name:** PasteShield — check before you paste it into AI

**One-liner:** PasteShield checks text before you paste it into an AI chat;
your own identifiers stay sealed in a Terminal 3 TEE contract, and the
agent only ever learns yes/no per category.

**Problem:** People paste emails, phones, API keys and company secrets
into AI chats, where the text is stored, logged and trained on. Existing
guards can find generic patterns, but they cannot check text against YOUR
secrets without someone holding those secrets.

**Solution:** A TEE vault contract (`pasteshield-vault`, Rust → WASM) holds
your identifiers. The agent asks yes/no questions only and returns a
redacted copy. Plus a generic PII/secret scan, an MCP server, and a public
traction dashboard. No signup, no wallet — one click to a result.

**Traction:** [fill in after deploy — scans, unique DIDs, T3N credits
consumed, dashboard screenshot]

**Links:** repo + live demo + video (fill in after deploy).
