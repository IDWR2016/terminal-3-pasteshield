import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { createHandler } from "../src/server.ts";
import { forgetSealed } from "../src/seal.ts";

let server: Server;
let base: string;

before(async () => {
  // Isolate test data from dev data.
  process.env.PASTESHIELD_VAULT_PATH = "/tmp/pasteshield-test-vault.json";
  process.env.PASTESHIELD_ANALYTICS_PATH = "/tmp/pasteshield-test-analytics.json";
  server = createServer(createHandler());
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  base = `http://127.0.0.1:${port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function post(path: string, body: unknown) {
  const r = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: r.status, json: (await r.json()) as Record<string, unknown> };
}

describe("HTTP API", () => {
  it("GET /api/health reports local mode without a key", async () => {
    const r = await fetch(`${base}/api/health`);
    const j = (await r.json()) as Record<string, unknown>;
    assert.equal(r.status, 200);
    assert.equal(j.ok, true);
    assert.equal(j.mode, "local");
  });

  it("POST /api/scan redacts and never stores raw text", async () => {
    const { status, json } = await post("/api/scan", {
      text: "Email ayu@example.id or call 0812-3456-7890",
      did: "test-did-http-1",
    });
    assert.equal(status, 200);
    assert.equal(json.risk, "high");
    assert.match(String(json.redacted), /REDACTED:EMAIL/);
    assert.doesNotMatch(JSON.stringify(json), /ayu@example\.id/);
  });

  it("POST /api/scan rejects empty text", async () => {
    const { status } = await post("/api/scan", { text: "" });
    assert.equal(status, 400);
  });

  it("seal -> check -> forget round-trips through the API", async () => {
    const did = "test-did-http-2";
    forgetSealed(did);
    const sealed = await post("/api/seal", {
      did,
      profile: { names: ["Ayu Lestari"], emails: ["ayu@example.id"] },
    });
    assert.equal(sealed.status, 200);
    const checked = await post("/api/check", {
      did,
      text: "Hi Ayu Lestari, writing from ayu@example.id",
    });
    assert.equal(checked.status, 200);
    const sealedRes = checked.json.sealed as Record<string, unknown>;
    assert.equal(sealedRes.leaked, true);
    assert.doesNotMatch(String(checked.json.redacted), /Ayu Lestari/);
    const forgotten = await post("/api/forget", { did });
    assert.equal(forgotten.json.ok, true);
  });

  it("GET /api/analytics returns counts, never text", async () => {
    const r = await fetch(`${base}/api/analytics`);
    const j = (await r.json()) as Record<string, unknown>;
    assert.equal(r.status, 200);
    assert.ok(typeof j.totalScans === "number" && (j.totalScans as number) >= 1);
    assert.ok(typeof j.uniqueDids === "number");
    assert.doesNotMatch(JSON.stringify(j), /ayu@example\.id/);
  });

  it("GET /api/profiles lists fictional demo profiles", async () => {
    const r = await fetch(`${base}/api/profiles`);
    const j = (await r.json()) as Record<string, unknown>;
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(j.profiles) && (j.profiles as unknown[]).length === 3);
  });
});
