# Demo video script (~2:00) — record a screen capture, do NOT paste real secrets

Target: a judge or a first user understands the problem, the TEE idea, and
the one-click demo in 2 minutes. Record at 1080p, voiceover in clear
English (or Indonesian with English captions). No real personal data on
screen at any point — every profile and sample is fictional.

## 0:00–0:15 — The problem (screen: a chat window)

“Every day we paste things into AI chats — an email draft, a bug report, a
customer message. That text gets stored, logged, and sometimes trained on.
Last year Samsung engineers pasted proprietary code into ChatGPT. Once you
hit send, you can't take it back.”

[Show a chat box with a draft containing a name, email, phone and an API key.]

## 0:15–0:45 — The demo: generic scan (screen: PasteShield landing)

“This is PasteShield. Paste the same text here first. One click — it finds
the email, the phone number, and the API key, calls it critical risk, and
hands you a redacted copy that's safe to send. Your original text is never
stored — only the count is kept.”

[Click “HR email draft” sample → Scan → show findings + redacted copy.]

## 0:45–1:20 — The sealed check (screen: Sealed check tab)

“But generic patterns can't know YOUR name. So you seal your own
identifiers — your name, email, phone, employee ID, an internal code — into
a Terminal 3 TEE contract. The agent never sees them. It can only ask the
enclave yes-or-no questions.”

[Click Ayu's demo card → paste the HR email → Check. Show: 5 categories
hit, redacted copy. Then paste the clean message → “CLEAN — nothing sealed
found”.]

## 1:20–1:45 — How it works (screen: How it works + code)

“Three pieces: a TypeScript agent with an HTTP API and an MCP server, a
Rust WASM contract that runs inside the TEE, and a public dashboard that
counts scans and unique DIDs — that's the traction proof. All open source,
MIT, testnet only.”

[Quick scroll: repo README, `wasm-tools component wit` output, dashboard.]

## 1:45–2:00 — Call to action

“Try it — no signup, no wallet. Link in the description. If you use AI
chat at work, seal your identifiers before your next paste.”

[End card: live demo URL + GitHub repo URL.]

## Checklist before uploading

- [ ] No real email, phone, key or name visible in any frame
- [ ] Demo URL works from a fresh browser (no localhost)
- [ ] Captions on; “AI-generated / demo data” note in the description
- [ ] Link the repo + the DoraHacks page in the description
