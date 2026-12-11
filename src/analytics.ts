// PasteShield — traction analytics (the grant is judged 80% on this).
//
// What is stored: COUNTS ONLY. Total scans, total sealed checks, unique
// DIDs (SHA-256 hashed, never raw), per-day buckets, per-category counts.
// What is NEVER stored: pasted text, sealed identifiers, findings' values,
// IPs, user agents. A scan leaves behind only "1 scan, 2 emails, high risk".
//
// This file is the proof source for the submitted user dashboard:
// GET /api/analytics returns this summary, and the landing page renders it.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export interface AnalyticsData {
  version: 1;
  totalScans: number;
  totalSealedChecks: number;
  totalSeals: number;
  totalForgets: number;
  /** SHA-256 hashes of DIDs that ever scanned/checked. Never raw DIDs. */
  uniqueDidHashes: string[];
  perDay: Record<string, { scans: number; sealedChecks: number }>;
  categories: Record<string, number>;
  risks: Record<string, number>;
  startedAt: string;
  updatedAt: string;
}

const here = dirname(fileURLToPath(import.meta.url));
function analyticsPath(): string {
  return (
    process.env.PASTESHIELD_ANALYTICS_PATH ??
    join(here, "..", "data", "analytics.json")
  );
}

function empty(): AnalyticsData {
  const now = new Date().toISOString();
  return {
    version: 1,
    totalScans: 0,
    totalSealedChecks: 0,
    totalSeals: 0,
    totalForgets: 0,
    uniqueDidHashes: [],
    perDay: {},
    categories: {},
    risks: {},
    startedAt: now,
    updatedAt: now,
  };
}

export function hashDid(did: string): string {
  return createHash("sha256")
    .update(String(did).trim().toLowerCase())
    .digest("hex");
}

export function loadAnalytics(): AnalyticsData {
  try {
    if (!existsSync(analyticsPath())) return empty();
    const parsed = JSON.parse(readFileSync(analyticsPath(), "utf8")) as AnalyticsData;
    return { ...empty(), ...parsed };
  } catch {
    return empty();
  }
}

function save(a: AnalyticsData): void {
  a.updatedAt = new Date().toISOString();
  mkdirSync(dirname(analyticsPath()), { recursive: true });
  writeFileSync(analyticsPath(), JSON.stringify(a, null, 2), "utf8");
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function touchDid(a: AnalyticsData, didHash: string | null): void {
  if (!didHash) return;
  if (!a.uniqueDidHashes.includes(didHash)) a.uniqueDidHashes.push(didHash);
}

function touchDay(a: AnalyticsData, kind: "scans" | "sealedChecks"): void {
  const d = today();
  a.perDay[d] ??= { scans: 0, sealedChecks: 0 };
  a.perDay[d][kind] += 1;
}

export function recordScan(opts: {
  didHash?: string | null;
  categories: Record<string, number>;
  risk: string;
}): AnalyticsData {
  const a = loadAnalytics();
  a.totalScans += 1;
  touchDid(a, opts.didHash ?? null);
  touchDay(a, "scans");
  for (const [k, n] of Object.entries(opts.categories)) {
    a.categories[k] = (a.categories[k] ?? 0) + n;
  }
  a.risks[opts.risk] = (a.risks[opts.risk] ?? 0) + 1;
  save(a);
  return a;
}

export function recordSealedCheck(opts: {
  didHash?: string | null;
  leaked: boolean;
  categoriesHit: number;
}): AnalyticsData {
  const a = loadAnalytics();
  a.totalSealedChecks += 1;
  touchDid(a, opts.didHash ?? null);
  touchDay(a, "sealedChecks");
  a.categories.sealed_leak = (a.categories.sealed_leak ?? 0) + (opts.leaked ? 1 : 0);
  save(a);
  return a;
}

export function recordSeal(): AnalyticsData {
  const a = loadAnalytics();
  a.totalSeals += 1;
  save(a);
  return a;
}

export function recordForget(): AnalyticsData {
  const a = loadAnalytics();
  a.totalForgets += 1;
  save(a);
  return a;
}

export interface AnalyticsSummary {
  totalScans: number;
  totalSealedChecks: number;
  totalSeals: number;
  totalForgets: number;
  uniqueDids: number;
  last14Days: Array<{ day: string; scans: number; sealedChecks: number }>;
  topCategories: Array<{ category: string; count: number }>;
  risks: Record<string, number>;
  startedAt: string;
  updatedAt: string;
}

export function summarizeAnalytics(a: AnalyticsData = loadAnalytics()): AnalyticsSummary {
  const days: string[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    days.push(d);
  }
  return {
    totalScans: a.totalScans,
    totalSealedChecks: a.totalSealedChecks,
    totalSeals: a.totalSeals,
    totalForgets: a.totalForgets,
    uniqueDids: a.uniqueDidHashes.length,
    last14Days: days.map((day) => ({
      day,
      scans: a.perDay[day]?.scans ?? 0,
      sealedChecks: a.perDay[day]?.sealedChecks ?? 0,
    })),
    topCategories: Object.entries(a.categories)
      .sort((x, y) => y[1] - x[1])
      .slice(0, 8)
      .map(([category, count]) => ({ category, count })),
    risks: a.risks,
    startedAt: a.startedAt,
    updatedAt: a.updatedAt,
  };
}
