# Launch plan — getting real users before 24 Dec 2026

The grant is judged 80% on traction (credits consumed across unique DIDs
+ dashboard/analytics proof) and 20% on visibility (X follows, Telegram
participation, social impressions tagging @terminal3io). The product is
designed for that: no signup, no wallet, one click to a shocking result.

## Day 0 — ship the demo (done in this repo)

- [x] Local demo runs with zero credentials (`npm install && npm start`)
- [x] Public dashboard at `/` with live analytics (`/api/analytics`)
- [x] MCP server for Claude Code / Cursor (`npm run mcp`)
- [x] Agent card at `/.well-known/agent-card.json`
- [ ] Public deploy (Netlify / any static+Node host) — needs Bos: pick a host
- [ ] Demo video (~2 min, script in `video/DEMO.md`) — record + upload
- [ ] DoraHacks BUIDL submit (repo link + video)

## The one-click hook

The HR-email sample is the shareable moment: one click, 4 leaks found
(name, email, phone, employee ID + internal code), redacted copy ready.
Every X post should carry that screenshot or a link to the live demo with
the sample preloaded. Tag `@terminal3io` on every post so Terminal 3 can
amplify it.

## Daily until 24 Dec (13 days)

- 1 X post/day with a fresh “paste” (different leak each day: API key,
  JWT, card number, salary code, client rate) + demo link, tag @terminal3io.
- Answer in Telegram `@terminal3developer`: help others, mention
  PasteShield only when relevant — no spam.
- Post the dashboard numbers every 3 days (scans, unique DIDs) as proof.
- Ask 3–5 real people (friends who use ChatGPT daily) to try the demo and
  seal a profile; their honest feedback goes in `docs/EVIDENCE.md`.

## What counts as traction — and what does not

Counts: real people scanning real text, sealing real profiles, repeat use.
The dashboard separates demo-profile clicks from real DIDs: unique DIDs
come only from real `check` calls, and demo scans are never reported as
users. Do NOT inflate numbers with bots, repeated self-clicks, or fake
accounts — the grant explicitly excludes bounty-hunter spam, and the
numbers are checkable against the T3N usage report in live mode.

## Risks

- **No user base yet.** Honest assessment in the README: top-2 depends on
  traction we do not have on day 1. The mitigation is the demo's
  zero-friction design + daily posting, not promises.
- **Live mode needs Bos's key claim (~15 min).** Until then the demo runs
  on the local mirror and traction is counted locally, not in T3N credits.
  Claiming the key early matters: T3N credits only count once live.
- **A stronger entry already exists in trading (SignalVault) and escrow
  scoring (EscrowLens).** PasteShield competes on a different, broader
  problem (everyone pastes into AI chat) — say so plainly in the submission.
