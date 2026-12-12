// PasteShield — MCP server (stdio JSON-RPC) for Claude Code / Desktop / Cursor.
//
// Tools:
//   scan_text        — generic PII/secret scan + redacted text (no credentials)
//   seal_identifiers — seal your own identifiers (local mirror; live: enclave)
//   check_text       — sealed yes/no check against your sealed profile
//   forget_identifiers — delete your sealed profile
//   health           — mode + counts
//
// Protocol: minimal MCP (2025-06-18 shape): initialize, ping,
// tools/list, tools/call, notifications/initialized. No external deps.

import { scanText } from "./detect.js";
import {
  checkSealed,
  forgetSealed,
  hasSealed,
  storeSealed,
} from "./seal.js";
import { hashDid, loadAnalytics } from "./analytics.js";
import { liveStatus } from "./t3n.js";

interface RpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

const TOOLS = [
  {
    name: "scan_text",
    description:
      "Scan text you are about to paste into an AI chat for PII and secrets (emails, phones, API keys, JWTs, private keys, card numbers). Returns findings (masked), a risk level, and a redacted copy that is safe to paste. The input text is never stored.",
    inputSchema: {
      type: "object",
      properties: {
        text: { type: "string", description: "Text to check before pasting" },
        did: {
          type: "string",
          description: "Optional caller DID (hashed for analytics only)",
        },
      },
      required: ["text"],
    },
  },
  {
    name: "seal_identifiers",
    description:
      "Seal your own identifiers (names, emails, phones, employee IDs, secrets) so PasteShield can warn you when your own data appears in pasted text. Values are stored only as a sealed profile; checks return yes/no per category, never the values.",
    inputSchema: {
      type: "object",
      properties: {
        did: { type: "string", description: "Your DID (or any stable id)" },
        profile: {
          type: "object",
          description:
            "Identifiers to seal: names, emails, phones, employee_ids, secrets, custom (arrays of strings)",
        },
      },
      required: ["did", "profile"],
    },
  },
  {
    name: "check_text",
    description:
      "Check pasted text against YOUR sealed identifiers. Returns only booleans per category plus a redacted copy of the text — your sealed values are never revealed, not even to the agent calling this tool.",
    inputSchema: {
      type: "object",
      properties: {
        did: { type: "string", description: "The DID the profile was sealed under" },
        text: { type: "string", description: "Text to check" },
      },
      required: ["did", "text"],
    },
  },
  {
    name: "forget_identifiers",
    description: "Delete your sealed profile permanently.",
    inputSchema: {
      type: "object",
      properties: {
        did: { type: "string", description: "The DID the profile was sealed under" },
      },
      required: ["did"],
    },
  },
  {
    name: "health",
    description: "PasteShield mode (local demo or live TEE) and usage counts.",
    inputSchema: { type: "object", properties: {} },
  },
];

function textResult(obj: unknown): Record<string, unknown> {
  return {
    content: [{ type: "text", text: JSON.stringify(obj, null, 2) }],
  };
}

function callTool(name: string, args: Record<string, unknown>): Record<string, unknown> {
  switch (name) {
    case "scan_text": {
      if (typeof args.text !== "string" || args.text.length === 0) {
        throw new Error("text is required");
      }
      const r = scanText(args.text);
      return textResult({
        risk: r.risk,
        leakScore: r.leakScore,
        findings: r.findings.map((f) => ({
          type: f.type,
          label: f.label,
          confidence: f.confidence,
          masked: f.masked,
        })),
        counts: r.counts,
        redacted: r.redacted,
        // Stable placeholders (<EMAIL_1>) preserve "same value" reasoning.
        // The placeholder->value mapping is deliberately NOT returned here:
        // it must never enter an agent's context.
        pseudonymized: r.pseudonymized,
        redactedChars: r.redactedChars,
      });
    }
    case "seal_identifiers": {
      if (typeof args.did !== "string" || !args.did) throw new Error("did is required");
      const r = storeSealed(args.did, args.profile);
      return textResult({ ok: true, didHash: hashDid(args.did).slice(0, 12), ...r });
    }
    case "check_text": {
      if (typeof args.did !== "string" || !args.did) throw new Error("did is required");
      if (typeof args.text !== "string") throw new Error("text is required");
      const r = checkSealed(args.did, args.text);
      return textResult(r);
    }
    case "forget_identifiers": {
      if (typeof args.did !== "string" || !args.did) throw new Error("did is required");
      return textResult({ ok: forgetSealed(args.did) });
    }
    case "health": {
      const a = loadAnalytics();
      return textResult({
        ...liveStatus(),
        totalScans: a.totalScans,
        totalSealedChecks: a.totalSealedChecks,
        uniqueDids: a.uniqueDidHashes.length,
        sealedProfilesStored: "see server (count not tracked by hash)",
      });
    }
    default:
      throw new Error(`unknown tool: ${name}`);
  }
}

function handle(req: RpcRequest): Record<string, unknown> | null {
  const id = req.id ?? null;
  const respond = (result: unknown) => ({ jsonrpc: "2.0", id, result });
  const fail = (message: string) => ({
    jsonrpc: "2.0",
    id,
    error: { code: -32603, message },
  });
  try {
    switch (req.method) {
      case "initialize":
        return respond({
          protocolVersion: "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: "pasteshield", version: "0.1.0" },
        });
      case "ping":
        return respond({});
      case "tools/list":
        return respond({ tools: TOOLS });
      case "tools/call": {
        const params = (req.params ?? {}) as {
          name?: string;
          arguments?: Record<string, unknown>;
        };
        if (!params.name) return fail("tools/call needs a name");
        return respond(callTool(params.name, params.arguments ?? {}));
      }
      case "notifications/initialized":
      case "notifications/cancelled":
        return null; // notification: no reply
      default:
        return fail(`method not supported: ${req.method ?? "?"}`);
    }
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e));
  }
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk: string) => {
  buffer += chunk;
  let nl: number;
  while ((nl = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, nl).trim();
    buffer = buffer.slice(nl + 1);
    if (!line) continue;
    let req: RpcRequest;
    try {
      req = JSON.parse(line) as RpcRequest;
    } catch {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "parse error" },
        }) + "\n",
      );
      continue;
    }
    const res = handle(req);
    if (res) process.stdout.write(JSON.stringify(res) + "\n");
  }
});
