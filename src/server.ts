// PasteShield — HTTP server + JSON API + static dashboard. No framework.
//
// Privacy rules enforced here:
//  - Pasted text is NEVER stored, logged, or returned except as the redacted
//    copy the caller asked for. Analytics keeps counts/categories only.
//  - DIDs are SHA-256 hashed before any storage (see src/analytics.ts).
//  - Sealed values never appear in a response, a log line, or an error.
//
// Modes:
//  - local (default): sealed checks run against the local mirror (src/seal.ts)
//  - live: T3N_API_KEY set + T3N_CONTRACT_ID set — sealed checks go to the
//    enclave via src/t3n.ts. /api/check then answers checkMode "live-tee".

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { scanText, summarize } from "./detect.js";
import {
  DEMO_PROFILES,
  DEMO_TEXTS,
  checkSealed,
  forgetSealed,
  hasSealed,
  storeSealed,
} from "./seal.js";
import {
  hashDid,
  recordForget,
  recordScan,
  recordSeal,
  recordSealedCheck,
  summarizeAnalytics,
} from "./analytics.js";
import { checkViaEnclave, liveStatusAsync } from "./t3n.js";

const here = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(here, "..", "dashboard", "public");
const PORT = Number(process.env.PORT ?? 3000);
const MAX_BODY = 256 * 1024;

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

function send(res: ServerResponse, code: number, body: unknown, type = "application/json"): void {
  const data = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(code, { "content-type": type, "cache-control": "no-store" });
  res.end(data);
}

function readBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error("body too large (max 256KB)"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function serveStatic(reqUrl: string, res: ServerResponse): boolean {
  const path = reqUrl === "/" ? "/index.html" : reqUrl.split("?")[0];
  if (path.includes("..")) return false;
  const file = join(PUBLIC_DIR, path);
  if (!existsSync(file)) return false;
  send(res, 200, readFileSync(file, "utf8"), MIME[extname(file)] ?? "text/plain");
  return true;
}

function mode(): "local" | "live" {
  return process.env.T3N_API_KEY && process.env.T3N_CONTRACT_ID ? "live" : "local";
}

export function createHandler() {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const path = url.pathname;
    try {
      if (req.method === "GET" && path === "/api/health") {
        const live = await liveStatusAsync();
        return send(res, 200, {
          ok: true,
          mode: mode(),
          t3n: live,
          time: new Date().toISOString(),
        });
      }
      if (req.method === "GET" && path === "/api/analytics") {
        return send(res, 200, summarizeAnalytics());
      }
      if (req.method === "GET" && path === "/api/profiles") {
        return send(res, 200, {
          profiles: DEMO_PROFILES.map((p) => ({
            id: p.id,
            name: p.name,
            role: p.role,
            blurb: p.blurb,
          })),
          demoTexts: DEMO_TEXTS,
          note: "Fictional demo profiles. Seal your own identifiers with POST /api/seal.",
        });
      }
      if (req.method === "GET" && path === "/.well-known/agent-card.json") {
        return send(res, 200, {
          name: "PasteShield",
          version: "0.1.0",
          description:
            "Check text before you paste it into an AI chat. Sealed identifiers live in a Terminal 3 TEE contract; the agent only ever learns yes/no per category.",
          protocol: "mcp-stdio",
          mcp: { command: "npm run mcp", tools: ["scan_text", "seal_identifiers", "check_text", "forget_identifiers", "health"] },
          http: { routes: ["/api/scan", "/api/seal", "/api/check", "/api/forget", "/api/analytics"] },
          tee: {
            platform: "Terminal 3 T3N (testnet)",
            contract: "pasteshield-vault",
            tail: process.env.T3N_CONTRACT_TAIL ?? "pasteshield-vault",
            contractId: process.env.T3N_CONTRACT_ID ?? null,
            mode: mode(),
          },
          grant: "Terminal 3 Build+Scale Agent Micro Grant (DoraHacks, deadline 24 Dec 2026)",
          repository: "https://github.com/IDWR2016/terminal-3-pasteshield",
        });
      }
      if (req.method === "POST" && path === "/api/scan") {
        const body = (await readBody(req)) as { text?: unknown; did?: unknown };
        if (typeof body.text !== "string" || body.text.length === 0) {
          return send(res, 400, { error: "text is required" });
        }
        const result = scanText(body.text);
        const didHash =
          typeof body.did === "string" && body.did ? hashDid(body.did) : null;
        recordScan({ didHash, categories: result.counts, risk: result.risk });
        return send(res, 200, {
          risk: result.risk,
          summary: summarize(result),
          findings: result.findings.map((f) => ({
            type: f.type,
            label: f.label,
            confidence: f.confidence,
            masked: f.masked,
            start: f.start,
            end: f.end,
          })),
          counts: result.counts,
          redacted: result.redacted,
          pseudonymized: result.pseudonymized,
          // The placeholder->value mapping is deliberately NOT returned:
          // the browser rebuilds it from its own textarea + finding offsets,
          // so raw values never travel back over the wire.
          redactedChars: result.redactedChars,
        });
      }
      if (req.method === "POST" && path === "/api/seal") {
        const body = (await readBody(req)) as { did?: unknown; profile?: unknown };
        if (typeof body.did !== "string" || !body.did) {
          return send(res, 400, { error: "did is required" });
        }
        if (mode() === "live") {
          return send(res, 503, {
            error:
              "live mode: sealing goes through the enclave grant flow, not this endpoint (see docs/SETUP-T3.md)",
          });
        }
        const r = storeSealed(body.did, body.profile);
        recordSeal();
        return send(res, 200, {
          ok: true,
          mode: "local",
          didHash: hashDid(body.did).slice(0, 12),
          ...r,
        });
      }
      if (req.method === "POST" && path === "/api/check") {
        const body = (await readBody(req)) as { did?: unknown; text?: unknown };
        if (typeof body.did !== "string" || !body.did) {
          return send(res, 400, { error: "did is required" });
        }
        if (typeof body.text !== "string" || body.text.length === 0) {
          return send(res, 400, { error: "text is required" });
        }
        const didHash = hashDid(body.did);
        if (mode() === "live") {
          const enclave = (await checkViaEnclave({
            piiDid: body.did,
            text: body.text,
          })) as { leaked?: boolean; categories?: Record<string, boolean> };
          recordSealedCheck({
            didHash,
            leaked: Boolean(enclave?.leaked),
            categoriesHit: 0,
          });
          return send(res, 200, { ...enclave, checkMode: "live-tee" });
        }
        const generic = scanText(body.text);
        const sealed = checkSealed(body.did, body.text);
        recordSealedCheck({
          didHash,
          leaked: sealed.leaked,
          categoriesHit: Object.values(sealed.categories).filter(Boolean).length,
        });
        recordScan({ didHash, categories: generic.counts, risk: generic.risk });
        return send(res, 200, {
          checkMode: "local",
          sealed,
          generic: {
            risk: generic.risk,
            summary: summarize(generic),
            findings: generic.findings.map((f) => ({
              type: f.type,
              label: f.label,
              confidence: f.confidence,
              masked: f.masked,
            })),
            counts: generic.counts,
            redacted: generic.redacted,
          },
          // One redacted text with BOTH layers applied (sealed first).
          redacted: sealed.redacted,
        });
      }
      if (req.method === "POST" && path === "/api/forget") {
        const body = (await readBody(req)) as { did?: unknown };
        if (typeof body.did !== "string" || !body.did) {
          return send(res, 400, { error: "did is required" });
        }
        const ok = forgetSealed(body.did);
        if (ok) recordForget();
        return send(res, 200, { ok });
      }
      if (req.method === "POST" && path === "/api/demo-seal") {
        // One-click demo: seal a fictional profile so the sealed check can be tried.
        const body = (await readBody(req)) as { profileId?: unknown };
        const p = DEMO_PROFILES.find((d) => d.id === body.profileId);
        if (!p) return send(res, 400, { error: "unknown demo profile" });
        storeSealed(p.id, p.profile);
        recordSeal();
        return send(res, 200, {
          ok: true,
          did: p.id,
          note: "Fictional demo profile sealed (local mode). Try a demo text next.",
        });
      }
      if (req.method === "GET") {
        if (serveStatic(path, res)) return;
        return send(res, 404, { error: "not found" });
      }
      return send(res, 405, { error: "method not allowed" });
    } catch (e) {
      // Never echo user input in errors.
      const msg = e instanceof Error ? e.message : "internal error";
      const code = /required|too long|too large|invalid|unknown|empty/.test(msg) ? 400 : 500;
      return send(res, code, { error: msg });
    }
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  createServer(createHandler()).listen(PORT, () => {
    console.log(`PasteShield listening on http://localhost:${PORT} (mode: ${mode()})`);
  });
}
