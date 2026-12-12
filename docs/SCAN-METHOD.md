# Scan method — what PasteShield detects and how

No accuracy claim. PasteShield is a deterministic heuristic (patterns +
Luhn + sealed yes/no matching), not an ML classifier and not a guarantee.
It will miss cleverly obfuscated secrets and can flag innocent numbers.
That is stated on the landing page and in the README.

## Generic scan (`src/detect.ts`)

Order matters: the most specific patterns run first so overlaps resolve to
the best label. Every finding is returned masked (first 2 + last 2 chars)
and the redacted copy replaces each span with `[REDACTED:TYPE]`.

| Detector | Rule | Confidence |
|---|---|---|
| Email | `user@domain.tld` pattern | high |
| Phone | `+CC …` with separators, or a bare 9–12 digit run | medium |
| API key / token | Known prefixes: `AKIA…`, `ghp_/gho_/github_pat_`, `sk-…`, `xox[baprs]-…` | high |
| JWT | `eyJ… . … . …` three-part base64url | high |
| Private key | `-----BEGIN … PRIVATE KEY-----` | high |
| Card number | 13–19 digit run that passes the Luhn check | high |
| Password / secret assignment | `password|api_key|secret|token = "value"` (12+ chars) | medium |
| URL with credentials | `https://user:pass@host/…` | high |
| Possible national ID | Bare 16-digit run (e.g. KTP-shaped) | low |

Risk levels: `critical` if a private key, card number or API key is found;
`high` for JWT, credential-URL, or email+phone together; `medium` for a
single email, phone, or password assignment; `low` for an ID-shaped number
alone; `none` when nothing matches.

Deliberate choices:

- **Cards before phones.** A bare 13–19 digit run that passes Luhn is a
  card, not a phone. The phone pattern therefore never matches a bare long
  run — it requires a `+`, a separator, or parentheses (or a short 9–12
  digit run). A 16-digit run that fails Luhn falls through to the ID
  detector at low confidence.
- **No name detection.** Generic scanning cannot know your name. Names are
  only caught by the sealed check — that is the TEE's job.
- **200,000-char input cap, 256 KB request cap.** The scanner is linear;
  the cap keeps a single request cheap.

## Sealed check (`src/seal.ts` mirror, `contract/src/logic.rs` enclave)

The user seals their own identifiers (names, emails, phones, employee IDs,
secrets, custom strings). Validation: max 20 items per field, max 200 chars
each, unknown fields rejected, errors name the field only.

Matching, inside the enclave (or the local mirror):

- Text identifiers: case-insensitive substring search.
- Phones: digit-normalized; the sealed phone's last 9 digits must appear in
  a digit run of the pasted text, so `+62 812-3456-7890`, `0812-3456-7890`
  and `081234567890` all match the same sealed number.
- Values shorter than 3 chars are never matched (too noisy).
- The answer is booleans per category + numeric match counts + the pasted
  text with every match replaced by `[REDACTED:SEALED_*]`. A sealed value
  never appears in the answer, a log, or an error.

The Rust logic and the TypeScript mirror implement the same rules and are
tested against the same cases (`contract/tests/logic.rs`,
`test/seal.test.ts`).

## Leak score

0–100 exposure score computed only from detector findings:
`sum(weight[type] × confidence × 0.5^(repeat-1))`, rounded, capped at 100.
Confidence: high ×1, medium ×0.8, low ×0.5. Weights: private key 40,
API key/card 35, IBAN/JWT/credential URL 30, password assignment 25,
email/phone 12, ID number 10, IP 6. Bands: 0 clean, 1–19 low, 20–39
moderate, 40–69 high, 70–100 severe. Implementation: `leakScoreOf` in
`src/detect.ts`; every `/api/scan` response carries the breakdown.

## What is never stored

- Pasted text: processed in memory, never written to disk or a log.
- Sealed values: in local mode they live in `data/vault.json` (gitignored);
  in live mode only inside the enclave's private map.
- Analytics (`src/analytics.ts`): counts only — total scans, sealed
  checks, unique DIDs as SHA-256 hashes, per-day buckets, per-category
  counts. A scan leaves behind “1 scan, 2 emails, high risk” and nothing else.
