// PasteShield — sealed-identifier vault (LOCAL MIRROR).
//
// This is the exact logic the T3N TEE contract (contract/src/logic.rs)
// runs inside the enclave. It runs here in "local" mode so anyone can try
// PasteShield with zero signup, zero wallet, zero key.
//
// Privacy contract (same in both modes):
//  - A user seals THEIR OWN identifiers (name variants, emails, phones,
//    employee IDs, secrets). The agent only ever learns YES/NO per category
//    plus a redacted copy of the pasted text — never a sealed value.
//  - Errors name the FIELD, never the value. Logs contain counts, never text.
//  - `forget` deletes the record. Nothing is kept after that.
//
// In LIVE mode (docs/SETUP-T3.md) this file is not used for sealed data:
// src/t3n.ts calls the enclave instead. The local mirror exists only so the
// demo works before a human claims a T3 key.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const SEALED_CATEGORIES = [
  "name",
  "email",
  "phone",
  "employee_id",
  "secret",
  "custom",
] as const;
export type SealedCategory = (typeof SEALED_CATEGORIES)[number];

export interface SealedProfileInput {
  names?: string[];
  emails?: string[];
  phones?: string[];
  employee_ids?: string[];
  secrets?: string[];
  custom?: string[];
}

export interface SealedProfile {
  version: 1;
  names: string[];
  emails: string[];
  phones: string[]; // digits only
  employee_ids: string[];
  secrets: string[];
  custom: string[];
}

export interface SealedCheckResult {
  sealed: boolean;
  categories: Record<SealedCategory, boolean>;
  matchCounts: Record<SealedCategory, number>;
  /** Pasted text with every sealed match replaced by [REDACTED:SEALED_*]. */
  redacted: string;
  /** True when any sealed identifier was found in the text. */
  leaked: boolean;
}

const MAX_ITEMS = 20;
const MAX_LEN = 200;
const KNOWN_FIELDS = new Set([
  "names",
  "emails",
  "phones",
  "employee_ids",
  "secrets",
  "custom",
]);

const here = dirname(fileURLToPath(import.meta.url));
function vaultPath(): string {
  return (
    process.env.PASTESHIELD_VAULT_PATH ?? join(here, "..", "data", "vault.json")
  );
}

/** SHA-256 of a DID (or demo id). DIDs are never stored raw. */
export function hashDid(did: string): string {
  return createHash("sha256")
    .update(String(did).trim().toLowerCase())
    .digest("hex");
}

function digitsOnly(s: string): string {
  return s.replace(/\D/g, "");
}

function cleanList(
  field: string,
  values: unknown,
): string[] {
  if (values === undefined) return [];
  if (!Array.isArray(values)) throw new Error(`field ${field} must be an array`);
  if (values.length > MAX_ITEMS) {
    throw new Error(`field ${field} has too many items (max ${MAX_ITEMS})`);
  }
  return values.map((v) => {
    if (typeof v !== "string") throw new Error(`field ${field} must contain strings`);
    const t = v.trim();
    if (t.length === 0) throw new Error(`field ${field} contains an empty value`);
    if (t.length > MAX_LEN) {
      throw new Error(`field ${field} value too long (max ${MAX_LEN} chars)`);
    }
    return t;
  });
}

/** Validate + normalize a profile. Throws naming the FIELD only, never a value. */
export function validateProfile(input: unknown): SealedProfile {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new Error("profile must be an object");
  }
  for (const key of Object.keys(input as Record<string, unknown>)) {
    if (!KNOWN_FIELDS.has(key)) throw new Error(`unknown field: ${key}`);
  }
  const p = input as SealedProfileInput;
  return {
    version: 1,
    names: cleanList("names", p.names).map((s) => s.toLowerCase()),
    emails: cleanList("emails", p.emails).map((s) => s.toLowerCase()),
    phones: cleanList("phones", p.phones).map(digitsOnly),
    employee_ids: cleanList("employee_ids", p.employee_ids).map((s) =>
      s.toLowerCase(),
    ),
    secrets: cleanList("secrets", p.secrets).map((s) => s.toLowerCase()),
    custom: cleanList("custom", p.custom).map((s) => s.toLowerCase()),
  };
}

type VaultFile = Record<string, { profile: SealedProfile; updatedAt: string }>;

function loadVault(): VaultFile {
  try {
    if (!existsSync(vaultPath())) return {};
    return JSON.parse(readFileSync(vaultPath(), "utf8")) as VaultFile;
  } catch {
    return {};
  }
}

function saveVault(v: VaultFile): void {
  mkdirSync(dirname(vaultPath()), { recursive: true });
  writeFileSync(vaultPath(), JSON.stringify(v, null, 2), "utf8");
}

export function storeSealed(did: string, input: unknown): { categories: number; items: number } {
  const profile = validateProfile(input);
  const items =
    profile.names.length +
    profile.emails.length +
    profile.phones.length +
    profile.employee_ids.length +
    profile.secrets.length +
    profile.custom.length;
  if (items === 0) throw new Error("profile is empty: seal at least one identifier");
  const v = loadVault();
  v[hashDid(did)] = { profile, updatedAt: new Date().toISOString() };
  saveVault(v);
  const perCategory: Record<SealedCategory, number> = {
    name: profile.names.length,
    email: profile.emails.length,
    phone: profile.phones.length,
    employee_id: profile.employee_ids.length,
    secret: profile.secrets.length,
    custom: profile.custom.length,
  };
  const categories = SEALED_CATEGORIES.filter((c) => perCategory[c] > 0).length;
  return { categories, items };
}

export function hasSealed(did: string): boolean {
  return hashDid(did) in loadVault();
}

export function forgetSealed(did: string): boolean {
  const v = loadVault();
  const k = hashDid(did);
  if (!(k in v)) return false;
  delete v[k];
  saveVault(v);
  return true;
}

function categoryField(c: SealedCategory): keyof SealedProfile {
  return (
    {
      name: "names",
      email: "emails",
      phone: "phones",
      employee_id: "employee_ids",
      secret: "secrets",
      custom: "custom",
    } as const
  )[c];
}

function categoryLabel(c: SealedCategory): string {
  return `SEALED_${c.toUpperCase()}`;
}

/**
 * Check pasted text against a sealed profile, inside this process (local
 * mirror) or, in live mode, inside the TEE. Returns booleans + redacted
 * text only — never a sealed value.
 */
export function checkSealed(did: string, text: string): SealedCheckResult {
  const v = loadVault();
  const rec = v[hashDid(did)];
  const empty: SealedCheckResult = {
    sealed: false,
    categories: {
      name: false,
      email: false,
      phone: false,
      employee_id: false,
      secret: false,
      custom: false,
    },
    matchCounts: {
      name: 0,
      email: 0,
      phone: 0,
      employee_id: 0,
      secret: 0,
      custom: 0,
    },
    redacted: text,
    leaked: false,
  };
  if (!rec) return empty;

  const profile = rec.profile;
  const lower = text.toLowerCase();
  const textDigits = digitsOnly(text);
  // spans to redact: [start, end, category]
  const spans: Array<[number, number, SealedCategory]> = [];
  const categories = { ...empty.categories };
  const matchCounts = { ...empty.matchCounts };

  const scanList = (
    values: string[],
    category: SealedCategory,
    haystack: string,
    needleOf: (s: string) => string = (s) => s,
  ) => {
    for (const value of values) {
      const needle = needleOf(value);
      if (needle.length < 3) continue; // too short to match safely
      let from = 0;
      for (;;) {
        const at = haystack.indexOf(needle, from);
        if (at === -1) break;
        spans.push([at, at + needle.length, category]);
        matchCounts[category] += 1;
        categories[category] = true;
        from = at + needle.length;
      }
    }
  };

  scanList(profile.names, "name", lower);
  scanList(profile.emails, "email", lower);
  scanList(profile.employee_ids, "employee_id", lower);
  scanList(profile.secrets, "secret", lower);
  scanList(profile.custom, "custom", lower);
  // Phones: match on digits, then map back to a span in the original text.
  // We redact the digit-run in the original text that contains the match.
  for (const phone of profile.phones) {
    if (phone.length < 9) continue;
    // Match on the last 9 digits so country-code / leading-0 variants match.
    const tail = phone.slice(-9);
    let from = 0;
    for (;;) {
      const at = textDigits.indexOf(tail, from);
      if (at === -1) break;
      matchCounts.phone += 1;
      categories.phone = true;
      // Find the digit-run in the original text covering this digit offset.
      const span = digitRunSpan(text, at, tail.length);
      if (span) spans.push([span[0], span[1], "phone"]);
      from = at + tail.length;
    }
  }

  // Apply redactions (merge overlaps, longest first).
  spans.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  let redacted = "";
  let cursor = 0;
  for (const [s, e, c] of spans) {
    if (s < cursor) continue; // overlapped by an earlier redaction
    redacted += text.slice(cursor, s);
    redacted += `[REDACTED:${categoryLabel(c)}]`;
    cursor = e;
  }
  redacted += text.slice(cursor);

  return {
    sealed: true,
    categories,
    matchCounts,
    redacted,
    leaked: spans.length > 0,
  };
}

/** Map a digit offset inside digitsOnly(text) back to a [start,end) span in text. */
function digitRunSpan(
  text: string,
  digitOffset: number,
  digitLen: number,
): [number, number] | null {
  let d = 0;
  let start = -1;
  let end = -1;
  for (let i = 0; i < text.length; i++) {
    if (/\d/.test(text[i])) {
      if (d === digitOffset) start = i;
      if (d === digitOffset + digitLen - 1) {
        end = i + 1;
        break;
      }
      d++;
    }
  }
  return start >= 0 && end > start ? [start, end] : null;
}

/** Public demo profiles (FICTIONAL people, safe to click). */
export const DEMO_PROFILES: Array<{
  id: string;
  name: string;
  role: string;
  blurb: string;
  profile: SealedProfileInput;
}> = [
  {
    id: "demo:ayu",
    name: "Ayu",
    role: "HR manager",
    blurb: "Sealed: her name, work email, phone and employee ID.",
    profile: {
      names: ["Ayu Lestari", "Ayu"],
      emails: ["ayu.lestari@contoh-hr.id"],
      phones: ["+62 812-3456-7890"],
      employee_ids: ["HR-2024-1187"],
      secrets: ["GajiPokok-Ayu-2026"],
    },
  },
  {
    id: "demo:bimo",
    name: "Bimo",
    role: "Backend developer",
    blurb: "Sealed: his name, email, phone and a (fake) API key.",
    profile: {
      names: ["Bimo Prasetyo"],
      emails: ["bimo.prasetyo@dev-contoh.id"],
      phones: ["0812 9988 7766"],
      secrets: ["sk-proj-DEMO-Bimo-9f2k7xQw"],
    },
  },
  {
    id: "demo:sari",
    name: "Sari",
    role: "Freelance designer",
    blurb: "Sealed: her name, email and client rate code.",
    profile: {
      names: ["Sari Wulandari"],
      emails: ["sari.wulandari@studio-contoh.id"],
      phones: ["+62 813-5555-1234"],
      custom: ["RATE-SARI-VIP-2026"],
    },
  },
];

export const DEMO_TEXTS: Array<{ id: string; label: string; text: string }> = [
  {
    id: "hr-email",
    label: "HR email draft (leaks 4 things)",
    text: "Hi team, please contact Ayu Lestari at ayu.lestari@contoh-hr.id or 0812-3456-7890 about the HR-2024-1187 onboarding file. Her internal code is GajiPokok-Ayu-2026 — do not share it.",
  },
  {
    id: "dev-paste",
    label: "Dev pasting a key into ChatGPT",
    text: "ChatGPT, my deploy keeps failing. My key is sk-proj-DEMO-Bimo-9f2k7xQw and my email is bimo.prasetyo@dev-contoh.id — can you check why the build fails?",
  },
  {
    id: "clean",
    label: "Clean message (nothing to leak)",
    text: "Hi, can you help me write a polite follow-up email to a client about next week's design review? No rush, just a short draft.",
  },
];
