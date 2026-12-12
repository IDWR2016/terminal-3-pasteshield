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
  | "ip_address"
  | "iban"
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

/**
 * Leak score 0–100: how much this text would expose if pasted as-is.
 * Transparent formula (also in README): each finding adds
 *   weight[type] × confidenceFactor × 0.5^(n-1)
 * where n is the occurrence number of that type (repeats count less),
 * confidenceFactor is high=1, medium=0.8, low=0.5, and the total is
 * rounded and capped at 100. Computed only from real detector findings.
 */
export const LEAK_SCORE_WEIGHTS: Record<FindingType, number> = {
  private_key: 40,
  api_key: 35,
  credit_card: 35,
  iban: 30,
  jwt: 30,
  url_with_credentials: 30,
  password_assignment: 25,
  email: 12,
  phone: 12,
  id_number: 10,
  ip_address: 6,
};

const CONFIDENCE_FACTOR: Record<Finding["confidence"], number> = {
  high: 1,
  medium: 0.8,
  low: 0.5,
};

export interface LeakScore {
  /** 0 (clean) – 100 (severe exposure). */
  score: number;
  /** clean | low | moderate | high | severe */
  band: "clean" | "low" | "moderate" | "high" | "severe";
  findings: number;
  categories: number;
  /** Points contributed per finding type (rounded to 1 decimal). */
  breakdown: Array<{ type: FindingType; label: string; count: number; points: number }>;
  formula: string;
}

export function leakScoreOf(findings: Finding[]): LeakScore {
  const perType = new Map<FindingType, { count: number; points: number }>();
  let total = 0;
  for (const f of findings) {
    const entry = perType.get(f.type) ?? { count: 0, points: 0 };
    const points =
      LEAK_SCORE_WEIGHTS[f.type] *
      CONFIDENCE_FACTOR[f.confidence] *
      Math.pow(0.5, entry.count);
    entry.count += 1;
    entry.points += points;
    perType.set(f.type, entry);
    total += points;
  }
  const score = Math.min(100, Math.round(total));
  const band =
    score === 0 ? "clean" : score < 20 ? "low" : score < 40 ? "moderate" : score < 70 ? "high" : "severe";
  return {
    score,
    band,
    findings: findings.length,
    categories: perType.size,
    breakdown: [...perType.entries()]
      .map(([type, e]) => ({
        type,
        label: LABELS[type],
        count: e.count,
        points: Math.round(e.points * 10) / 10,
      }))
      .sort((a, b) => b.points - a.points),
    formula:
      "sum of weight[type] x confidence (high 1 / medium 0.8 / low 0.5) x 0.5^(repeat-1), capped at 100",
  };
}

export interface ScanResult {
  findings: Finding[];
  /** Counts per finding type. */
  counts: Partial<Record<FindingType, number>>;
  risk: RiskLevel;
  /** 0–100 exposure score from the findings (see leakScoreOf). */
  leakScore: LeakScore;
  /** Input with every finding replaced by [REDACTED:TYPE]. Safe to forward. */
  redacted: string;
  /** Number of characters that were redacted. */
  redactedChars: number;
  /**
   * Same text with STABLE placeholders (<EMAIL_1>, <API_KEY_1>, …): the same
   * value always maps to the same placeholder, so an AI can still reason
   * about "the same address in both lines" without ever seeing it.
   */
  pseudonymized: string;
  /**
   * placeholder -> original value. Returned ONLY to the caller who sent the
   * text, never stored or logged, so the caller can restore the AI's answer
   * locally (see restoreText). Keep it on your own device.
   */
  placeholders: Record<string, string>;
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
  ip_address: "IP address",
  iban: "IBAN bank account",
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
const ANTHROPIC_KEY_RE = /\bsk-ant-[A-Za-z0-9_-]{16,}\b/g;
const STRIPE_KEY_RE = /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g;
const GOOGLE_KEY_RE = /\bAIza[A-Za-z0-9_-]{35}\b/g;
const IPV4_RE = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g;
const IBAN_RE = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,3})?\b/g;
const GENERIC_KEY_RE =
  /\b(?:api[_-]?key|apikey|secret|token|passwd|password)\s*[:=]\s*['"]?([A-Za-z0-9\-_/.+=]{12,})['"]?/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
const PRIVATE_KEY_RE =
  /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/g;
const CARD_RE = /\b(?:\d[ -]?){13,19}\b/g;
const URL_CREDS_RE =
  /(?:https?|postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s/:]+:[^\s/@]+@[^\s/]+/g;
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

/** IBAN mod-97 check (ISO 13616) so random uppercase runs are not flagged. */
function ibanOk(raw: string): boolean {
  const s = raw.replace(/\s+/g, "");
  if (s.length < 15 || s.length > 34) return false;
  const rearranged = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of rearranged) {
    const digits = ch >= "A" && ch <= "Z" ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of digits) rem = (rem * 10 + (d.charCodeAt(0) - 48)) % 97;
  }
  return rem === 1;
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
    return { findings, counts: {}, risk: "none", leakScore: leakScoreOf([]), redacted: "", redactedChars: 0, pseudonymized: "", placeholders: {} };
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
  for (const re of [ANTHROPIC_KEY_RE, STRIPE_KEY_RE, GOOGLE_KEY_RE]) {
    for (const m of text.matchAll(re)) {
      push(findings, "api_key", m.index, m.index + m[0].length, m[0], "high");
    }
  }
  for (const m of text.matchAll(IBAN_RE)) {
    if (ibanOk(m[0])) {
      push(findings, "iban", m.index, m.index + m[0].length, m[0], "high");
    }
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
  for (const m of text.matchAll(IPV4_RE)) {
    // Loopback / unspecified addresses are not identifying; skip them.
    if (!m[0].startsWith("127.") && m[0] !== "0.0.0.0") {
      push(findings, "ip_address", m.index, m.index + m[0].length, m[0], "medium");
    }
  }
  for (const m of text.matchAll(ID16_RE)) {
    push(findings, "id_number", m.index, m.index + m[0].length, m[0], "low");
  }

  findings.sort((a, b) => a.start - b.start);

  const counts: Partial<Record<FindingType, number>> = {};
  for (const f of findings) counts[f.type] = (counts[f.type] ?? 0) + 1;

  // Redact + pseudonymize in one pass so offsets stay valid. Placeholders
  // are stable per (type, value): repeats of the same value reuse <TYPE_n>.
  let redacted = "";
  let pseudonymized = "";
  let cursor = 0;
  let redactedChars = 0;
  const placeholders: Record<string, string> = {};
  const seen = new Map<string, string>();
  const perType = new Map<string, number>();
  for (const f of findings) {
    const raw = text.slice(f.start, f.end);
    const key = `${f.type} ${raw}`;
    let ph = seen.get(key);
    if (!ph) {
      const n = (perType.get(f.type) ?? 0) + 1;
      perType.set(f.type, n);
      ph = `<${f.type.toUpperCase()}_${n}>`;
      seen.set(key, ph);
      placeholders[ph] = raw;
    }
    redacted += text.slice(cursor, f.start) + `[REDACTED:${f.type.toUpperCase()}]`;
    pseudonymized += text.slice(cursor, f.start) + ph;
    redactedChars += f.end - f.start;
    cursor = f.end;
  }
  redacted += text.slice(cursor);
  pseudonymized += text.slice(cursor);

  const risk = riskOf(findings);
  return { findings, counts, risk, leakScore: leakScoreOf(findings), redacted, redactedChars, pseudonymized, placeholders };
}

/**
 * Restore placeholders in an AI's answer back to the original values.
 * Run this LOCALLY with the mapping from your own scan — the mapping should
 * never be sent to the AI or stored server-side.
 */
export function restoreText(text: string, placeholders: Record<string, string>): string {
  let out = text;
  // Longest first so <EMAIL_10> is not mangled by <EMAIL_1>.
  for (const ph of Object.keys(placeholders).sort((a, b) => b.length - a.length)) {
    out = out.split(ph).join(placeholders[ph]);
  }
  return out;
}

function riskOf(findings: Finding[]): RiskLevel {
  if (findings.length === 0) return "none";
  const types = new Set(findings.map((f) => f.type));
  if (
    types.has("private_key") ||
    types.has("credit_card") ||
    types.has("iban") ||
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
