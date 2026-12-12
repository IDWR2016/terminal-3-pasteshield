# Distribution kit — Challenge Link (copy, paste, post)

Ready-to-post copy for spreading PasteShield's **prompt leak score
challenge**. Everything here is honest by construction: the scores quoted
(22/100, 47/100) are computed by the real detector on fictional samples,
and no post claims users or traction we do not have.

## Live links (filled 12 Dec 2026 — copy-ready as-is)

| What | URL |
|---|---|
| Public demo (Vercel) | https://terminal-3-pasteshield.vercel.app |
| Challenge link (47/100 sample, auto-scans) | https://terminal-3-pasteshield.vercel.app/?sample=dev-paste#try |
| HR challenge link (22/100 sample, auto-scans) | https://terminal-3-pasteshield.vercel.app/?sample=hr-email#try |
| Demo video | https://youtu.be/ntsgpTPXRf8 |
| Repo | https://github.com/IDWR2016/terminal-3-pasteshield |

Rules that keep this kit legitimate (the grant excludes spam):

- **Never claim users/traction you do not have.** At launch that means
  saying "just launched" — the honest line is in every template below.
- **No bots, no fake accounts, no self-clicks, no bought engagement.**
  One human account, posting as yourself, disclosing you built it.
- **One post per community, then participate.** Answer replies, help
  people, post an update only when something real changed (a fix, the
  live TEE mode, a real dashboard number).
- **Never post a real secret or real personal data** — not even your own,
  not even "redacted by hand". Fictional samples only.
- Check each community's self-promo rules before posting; if a subreddit
  or server bans launch posts, use the feedback-ask variant or skip it.

The hook that does the work: **"Test your prompt leak score"** — one
click, no signup, a number out of 100, and a share button on the result
page that writes the next post for the visitor.

---

## X (Twitter)

Tag `@terminal3io` on launch posts so Terminal 3 can amplify. Attach a
screenshot of the 47/100 result (alt text at the bottom of this file).

### X1 — Launch (post first)

```text
I built PasteShield: check text BEFORE you paste it into an AI chat.

This fictional dev paste scored 47/100 on its prompt leak score — an API key + email, caught before sending.

Just launched, zero users yet. Test your prompt leak score (no signup):
https://terminal-3-pasteshield.vercel.app/?sample=dev-paste#try

Built on @terminal3io TEE. Open source: https://github.com/IDWR2016/terminal-3-pasteshield
```

### X2 — Challenge (post 1–2 days after X1, or pin as reply)

```text
Your last prompt to ChatGPT/Claude — how much did it leak?

Paste the draft into PasteShield first. It scores the leak 0–100 and hands back a safe copy.

Mine caught 2 leaks at 47/100. Beat that (lower is better):
https://terminal-3-pasteshield.vercel.app/?sample=dev-paste#try
```

### X3 — HR / everyday angle

```text
An innocent HR email draft scored 22/100 on PasteShield's leak score.

An email address + phone number, one paste away from an AI chat log.

Check your own draft before you send it — no signup, text never stored:
https://terminal-3-pasteshield.vercel.app/?sample=hr-email#try
```

### X4 — Why a TEE (builder angle)

```text
Regex can find generic emails and keys. It cannot check text against YOUR secrets without someone holding them.

PasteShield seals your identifiers in a @terminal3io TEE contract. The agent only ever learns yes/no per category.

Demo + code: https://terminal-3-pasteshield.vercel.app · https://github.com/IDWR2016/terminal-3-pasteshield
```

### X5 — Honest builder log (use with real dashboard numbers only)

```text
PasteShield day {{DAY}}: {{REAL_SCANS}} scans, {{REAL_UNIQUE_DIDS}} unique DIDs on the public dashboard. No bots, no fake clicks — the numbers are what they are.

Next: live TEE mode + your feedback. Try it: https://terminal-3-pasteshield.vercel.app/?sample=dev-paste#try
```

> Fill `{{REAL_SCANS}}` / `{{REAL_UNIQUE_DIDS}}` from `https://terminal-3-pasteshield.vercel.app/#metrics`
> at posting time. If the number is small, post it small — that is the
> credibility play, and judges can check the dashboard.

### X thread (optional, under X1)

```text
1/ Every day people paste emails, phone numbers, API keys and company secrets into AI chats. That text is stored, logged, sometimes trained on. You can't un-paste it.

2/ PasteShield scans the draft first: emails, phones, API keys, JWTs, private keys, cards (Luhn), IBANs (mod-97) — plus a 0–100 leak score with the formula shown, no invented numbers.

3/ Then it hands back a safe copy: redacted, or stable placeholders (<EMAIL_1>) so the AI can still reason about "the same address". One click copies it and opens ChatGPT/Claude.

4/ Your own identifiers seal inside a Terminal 3 TEE contract. The agent asks yes/no questions only — it never sees your name, email, or secrets.

5/ No signup, no wallet, pasted text never stored. Just launched for the @terminal3io Build+Scale grant — honest feedback wanted: https://terminal-3-pasteshield.vercel.app/?sample=dev-paste#try
```

### X reply templates (when people respond)

```text
Thanks for trying it! What did you score? If it missed something, tell me the shape (not the real value) and I'll add a detector + test.
```

```text
Good question — pasted text is processed in memory and never stored; only counts (1 scan, 2 emails) hit the public dashboard. Code: https://github.com/IDWR2016/terminal-3-pasteshield
```

```text
Fair criticism. It's a deterministic heuristic, not ML and not a guarantee — limits are listed on the page. The TEE sealed check is the part regex alone can't do.
```

---

## Reddit

Disclose you built it, ask for feedback, follow each subreddit's
self-promo rules (some require a ratio of non-promo participation —
respect it or skip). Suggested fits, in order: r/SideProject,
r/ChatGPT, r/ClaudeAI, r/privacy, r/cybersecurity (strict — read rules
first), r/opensource.

### Title options

```text
I built a free tool that scores how much your draft leaks before you paste it into ChatGPT/Claude — feedback wanted
```

```text
Test your prompt leak score: a fictional dev paste scored 47/100 (API key + email). What does your draft score?
```

### Body (copy-ready)

```text
Hi all — I built this, so disclosure up front: PasteShield, just launched, zero users yet, posting for honest feedback.

The problem: we paste email drafts, bug reports and customer messages into AI chats, and that text gets stored/logged/trained on. Once sent, you can't take it back.

What it does:
- Paste your draft first. It scans for emails, phones, API keys/tokens, JWTs, private keys, card numbers (Luhn-checked), IBANs (mod-97), credential URLs, and gives a transparent 0–100 "prompt leak score" (formula is on the page).
- It hands back a safe copy — redacted, or stable placeholders like <EMAIL_1> so the AI can still reason about the same value. One click copies it and opens ChatGPT/Claude.
- Your own identifiers (name, email, phone, employee ID) can be sealed in a Terminal 3 TEE contract; the agent only learns yes/no per category, never the values.
- No signup, no wallet. Pasted text is never stored — only counts on a public dashboard. Open source (MIT).

Try the challenge (fictional sample, auto-scans, 47/100):
https://terminal-3-pasteshield.vercel.app/?sample=dev-paste#try

Demo video: https://youtu.be/ntsgpTPXRf8
Code: https://github.com/IDWR2016/terminal-3-pasteshield

Honest limits: deterministic heuristic, not ML, not a guarantee. It will miss obfuscated secrets. Never paste real secrets into any demo, including mine.

What would make this actually useful in your workflow — a browser extension, an MCP tool for your editor (already exists in the repo), or something else?
```

### Reddit follow-up comment (post under your own thread after first replies)

```text
Update: thanks for the feedback so far. Live TEE mode status and the public traction dashboard are here: https://terminal-3-pasteshield.vercel.app/#metrics — numbers are small and real, no inflated claims.
```

---

## Discord

Post once in a relevant channel (`#showcase`, `#projects`, `#feedback`)
of servers you already participate in. Short, no @everyone, no DM spam.

### Discord — showcase post

```text
Hey all — I just launched **PasteShield** and would love honest feedback (I built it, zero users yet).

It checks text **before** you paste it into an AI chat: scans for emails, API keys, JWTs, cards, IBANs, gives a 0–100 **prompt leak score**, and hands back a redacted copy you can paste instead. Your own identifiers seal in a Terminal 3 TEE — the agent only learns yes/no.

One-click challenge (fictional sample, scores 47/100): https://terminal-3-pasteshield.vercel.app/?sample=dev-paste#try
No signup, pasted text never stored, open source: https://github.com/IDWR2016/terminal-3-pasteshield

What score does your last draft get?
```

### Discord — short version (busy channels)

```text
Built a thing: PasteShield scores how much your draft leaks before you paste it into ChatGPT/Claude (0–100), then gives you a safe copy. Just launched, feedback wanted: https://terminal-3-pasteshield.vercel.app/?sample=dev-paste#try
```

---

## Telegram

The Terminal 3 developer group is `@terminal3developer` — participate
first, mention PasteShield when relevant, one launch post maximum.
Same rule in any other group: only where project posts are welcome.

### Telegram — launch post

```text
Hi everyone — sharing a build for the Terminal 3 Build+Scale grant, feedback welcome.

PasteShield checks text before you paste it into an AI chat. Generic scan (emails, keys, JWTs, cards, IBANs) + a 0–100 prompt leak score + a safe redacted copy. Your own identifiers seal in a T3N TEE contract; the agent only learns yes/no per category.

Just launched, zero users yet — the public dashboard shows the real (small) numbers.

Challenge link (fictional sample, 47/100): https://terminal-3-pasteshield.vercel.app/?sample=dev-paste#try
Demo: https://terminal-3-pasteshield.vercel.app · Video: https://youtu.be/ntsgpTPXRf8 · Code: https://github.com/IDWR2016/terminal-3-pasteshield

Happy to hear what's missing — detectors, UX, TEE flow, anything.
```

### Telegram — short version

```text
Test your prompt leak score before pasting into AI chat — PasteShield (built on Terminal 3 TEE, just launched): https://terminal-3-pasteshield.vercel.app/?sample=dev-paste#try
```

---

## Direct ask (friends / coworkers who use AI chat daily)

Personal, one-to-one, no mass DM. This is the highest-conversion channel
for the first real users.

```text
Hey — I built a small tool and need 2 minutes of honest feedback. PasteShield checks a draft before you paste it into ChatGPT/Claude and scores how much it leaks (0–100). No signup: https://terminal-3-pasteshield.vercel.app/?sample=dev-paste#try — the sample scores 47/100. Try your own draft (not real secrets!) and tell me if the result surprised you. If it's useful, the share button on the result page writes the post for you.
```

---

## Screenshot + alt text

Capture the result panel after opening `https://terminal-3-pasteshield.vercel.app/?sample=dev-paste#try` (47/100,
"high", API key + email findings, share panel visible). Alt text:

```text
PasteShield result: prompt leak score 47 out of 100, band high. Two findings — an API key and an email address — caught in a fictional sample before pasting into an AI chat, with a redacted safe copy and a share button below.
```

## Posting cadence (launch → 24 Dec 2026 deadline)

| When | Where | What |
|---|---|---|
| Day 0 (deploy live) | X | X1 launch + screenshot; pin it |
| Day 0 | Telegram `@terminal3developer` | Telegram launch post |
| Day 0–1 | Discord (1–2 servers you use) | Showcase post |
| Day 1 | Reddit (1 subreddit) | Feedback post; answer every comment |
| Day 1–2 | X | X2 challenge; reply to everyone who shares a score |
| Day 3 | X | X3 HR angle (fresh audience) |
| Day 4–5 | Reddit (second subreddit, if rules allow) | Dev-angle title variant |
| Every 3 days | X | X5 builder log with real dashboard numbers |
| When live TEE lands | X + Telegram | "Live mode is on" update + health screenshot |
| 23 Dec | X + Telegram | Final honest numbers + thank-you + BUIDL link |

Between posts: answer replies within a few hours, fix reported misses
with a detector + test, and log every real number in the table below.
Do not repost the same copy to the same place.

## Traction log (fill with real numbers only)

| Date | Channel | Post link | Scans after | Unique DIDs after | Notes |
|---|---|---|---|---|---|
| | | | | | |

Source of truth: `https://terminal-3-pasteshield.vercel.app/#metrics` and, in live mode, the T3N
usage report from `npm run setup-live` / `getLiveUsage`. Quote these in
the DoraHacks submission — small and real beats big and invented.
