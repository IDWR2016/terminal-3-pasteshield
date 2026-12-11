// PasteShield — generic PII / secret detector.
// Pure functions, no network, no storage. The pasted text is NEVER logged or
// stored by this module; callers only persist counts / categories.
// Detection method is documented in docs/SCAN-METHOD.md. No accuracy claim:
// this is a deterministic heuristic (regex + Luhn), not an ML classifier.

export type FindingType =
  | "email"
  | "phone"
  | "api_key"
  | "jwt"
  | "private_key"
  | "credit_card"
  | "password_assignment"
  | "url_with_credentials"
  | "id_number";

export interface Finding {
  type: FindingType;
  /** Human-readable label, e.g. "Email address". */
  label: string;
  /** Character offsets in the original text (for redaction). */
  start: number;
  end: number;
  /** low | medium | high — how likely this match is a real leak. */
  confidence: "low" | "medium" | "high";
  /** Masked preview only, e.g. "jo•••@•••.com" — never the full value. */
  masked: string;
}

export type RiskLevel = "none" | "low" | "medium" | "high" | "critical";

export interface ScanResult {
  findings: Finding[];
  /** Counts per finding type. */
  counts: Partial<Record<FindingType, number>>;
  risk: RiskLevel;
  /** Input with every finding replaced by [REDACTED:TYPE]. Safe to forward. */
  redacted: string;
  /** Number of characters that were redacted. */
  redactedChars: number;
}

const LABELS: Record<FindingType, string> = {
  email: "Email address",
  phone: "Phone number",
  api_key: "API key / token",
  jwt: "JWT bearer token",
  private_key: "Private key",
  credit_card: "Credit / debit card number",
  password_assignment: "Password or secret assignment",
  url_with_credentials: "URL with embedded credentials",
  id_number: "Possible national ID number",
};

// ---------------------------------------------------------------- patterns
const EMAIL_RE =
  /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE =
  /(?:\+\d{1,3}[\s-]?\(?\d{2,4}\)?[\s-]?\d{3,4}[\s-]?\d{3,4}|\(?\d{2,4}\)?[\s-]\d{3,4}[\s-]\d{3,4}|\b\d{9,12}\b)/g;
const AWS_KEY_RE = /\bAKIA[0-9A-Z]{16}\b/g;
const GITHUB_TOKEN_RE = /\b(?:ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}\b/g;
const OPENAI_KEY_RE = /\bsk-(?:proj-)?[A-Za-z0-9_-]{16,}\b/g;
const SLACK_TOKEN_RE = /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g;
const GENERIC_KEY_RE =
  /\b(?:api[_-]?key|apikey|secret|token|passwd|password)\s*[:=]\s*['"]?([A-Za-z0-9\-_/.+=]{12,})['"]?/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const PRIVATE_KEY_RE =
  /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/g;
const CARD_RE = /\b(?:\d[ -]?){13,19}\b/g;
const URL_CREDS_RE =
  /https?:\/\/[^\s/:]+:[^\s/@]+@[^\s/]+/g;
const ID16_RE = /(?<![\d-])\d{16}(?![\d-])/g;

// ---------------------------------------------------------------- helpers
export function maskValue(value: string): string {
  const v = value.replace(/\s+/g, "");
  if (v.length <= 4) return "•••";
  return `${v.slice(0, 2)}•••${v.slice(-2)}`;
}

function luhnOk(digits: string): boolean {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return digits.length >= 13 && sum % 10 === 0;
}

function overlaps(aStart: number, aEnd: number, list: Finding[]): boolean {
  return list.some((f) => aStart < f.end && aEnd > f.start);
}

function push(
  list: Finding[],
  type: FindingType,
  start: number,
  end: number,
  raw: string,
  confidence: Finding["confidence"],
): void {
  if (overlaps(start, end, list)) return;
  list.push({
    type,
    label: LABELS[type],
    start,
    end,
    confidence,
    masked: maskValue(raw),
  });
}

// ---------------------------------------------------------------- scan
export function scanText(input: string): ScanResult {
  const text = typeof input === "string" ? input : "";
  const findings: Finding[] = [];
  if (text.length === 0) {
    return { findings, counts: {}, risk: "none", redacted: "", redactedChars: 0 };
  }
  if (text.length > 200_000) {
    throw new Error("text too long (max 200000 chars)");
  }

  // Order matters: most specific first so overlaps resolve to the best label.
  for (const m of text.matchAll(PRIVATE_KEY_RE)) {
    push(findings, "private_key", m.index, m.index + m[0].length, m[0], "high");
  }
  for (const m of text.matchAll(JWT_RE)) {
    push(findings, "jwt", m.index, m.index + m[0].length, m[0], "high");
  }
  for (const m of text.matchAll(AWS_KEY_RE)) {
    push(findings, "api_key", m.index, m.index + m[0].length, m[0], "high");
  }
  for (const m of text.matchAll(GITHUB_TOKEN_RE)) {
    push(findings, "api_key", m.index, m.index + m[0].length, m[0], "high");
  }
  for (const m of text.matchAll(OPENAI_KEY_RE)) {
    push(findings, "api_key", m.index, m.index + m[0].length, m[0], "high");
  }
  for (const m of text.matchAll(SLACK_TOKEN_RE)) {
    push(findings, "api_key", m.index, m.index + m[0].length, m[0], "high");
  }
  for (const m of text.matchAll(URL_CREDS_RE)) {
    push(findings, "url_with_credentials", m.index, m.index + m[0].length, m[0], "high");
  }
  for (const m of text.matchAll(GENERIC_KEY_RE)) {
    // m[1] is the secret value; redact the whole assignment span.
    push(findings, "password_assignment", m.index, m.index + m[0].length, m[1] ?? m[0], "medium");
  }
  for (const m of text.matchAll(EMAIL_RE)) {
    push(findings, "email", m.index, m.index + m[0].length, m[0], "high");
  }
  // Cards before phones: a bare 13–19 digit run that passes Luhn is a card,
  // not a phone number (the phone pattern no longer matches bare long runs).
  for (const m of text.matchAll(CARD_RE)) {
    const digits = m[0].replace(/[\s-]/g, "");
    if (/^\d{13,19}$/.test(digits) && luhnOk(digits)) {
      push(findings, "credit_card", m.index, m.index + m[0].length, m[0], "high");
    }
  }
  for (const m of text.matchAll(PHONE_RE)) {
    const digits = m[0].replace(/\D/g, "");
    if (digits.length >= 9) {
      push(findings, "phone", m.index, m.index + m[0].length, m[0], "medium");
    }
  }
  for (const m of text.matchAll(ID16_RE)) {
    push(findings, "id_number", m.index, m.index + m[0].length, m[0], "low");
  }

  findings.sort((a, b) => a.start - b.start);

  const counts: Partial<Record<FindingType, number>> = {};
  for (const f of findings) counts[f.type] = (counts[f.type] ?? 0) + 1;

  // Redact: rebuild from spans so offsets stay valid.
  let redacted = "";
  let cursor = 0;
  let redactedChars = 0;
  for (const f of findings) {
    redacted += text.slice(cursor, f.start);
    redacted += `[REDACTED:${f.type.toUpperCase()}]`;
    redactedChars += f.end - f.start;
    cursor = f.end;
  }
  redacted += text.slice(cursor);

  const risk = riskOf(findings);
  return { findings, counts, risk, redacted, redactedChars };
}

function riskOf(findings: Finding[]): RiskLevel {
  if (findings.length === 0) return "none";
  const types = new Set(findings.map((f) => f.type));
  if (
    types.has("private_key") ||
    types.has("credit_card") ||
    types.has("api_key")
  ) {
    return "critical";
  }
  if (types.has("jwt") || types.has("url_with_credentials")) return "high";
  if (types.has("email") && types.has("phone")) return "high";
  if (types.has("email") || types.has("phone") || types.has("password_assignment")) {
    return "medium";
  }
  return "low";
}

/** One-line human summary, e.g. "2 emails, 1 phone — HIGH risk". */
export function summarize(result: ScanResult): string {
  if (result.findings.length === 0) return "No PII or secrets detected — safe to paste.";
  const parts = Object.entries(result.counts).map(
    ([t, n]) => `${n} ${LABELS[t as FindingType].toLowerCase()}${n > 1 ? "s" : ""}`,
  );
  return `${parts.join(", ")} — ${result.risk.toUpperCase()} risk. Use the redacted version instead.`;
}
