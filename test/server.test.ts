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
  it("POST /api/admin/setup-live is 404 without a setup token env", async () => {
    delete process.env.PASTESHIELD_SETUP_TOKEN;
    const { status } = await post("/api/admin/setup-live", {});
    assert.equal(status, 404);
  });

  it("POST /api/admin/setup-live gates: 401 bad token, 503 no key, 409 done", async () => {
    process.env.PASTESHIELD_SETUP_TOKEN = "test-setup-token-123456";
    try {
      const bad = await fetch(`${base}/api/admin/setup-live`, {
        method: "POST",
        headers: { "x-setup-token": "wrong-token-1234567" },
      });
      assert.equal(bad.status, 401);
      delete process.env.T3N_API_KEY;
      delete process.env.T3N_CONTRACT_ID;
      const noKey = await fetch(`${base}/api/admin/setup-live`, {
        method: "POST",
        headers: { "x-setup-token": "test-setup-token-123456" },
      });
      assert.equal(noKey.status, 503);
      process.env.T3N_CONTRACT_ID = "123";
      const done = await fetch(`${base}/api/admin/setup-live`, {
        method: "POST",
        headers: { "x-setup-token": "test-setup-token-123456" },
      });
      assert.equal(done.status, 409);
    } finally {
      delete process.env.PASTESHIELD_SETUP_TOKEN;
      delete process.env.T3N_CONTRACT_ID;
    }
  });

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

  it("anonymous local session scans without DID and is never counted as one", async () => {
    const before = (await (await fetch(`${base}/api/analytics`)).json()) as Record<string, unknown>;
    const { status, json } = await post("/api/scan", {
      text: "Email ayu@example.id or call 0812-3456-7890",
      sessionId: "anon:test-session-1234",
    });
    assert.equal(status, 200);
    const session = json.session as Record<string, unknown>;
    assert.equal(session.kind, "anonymous-local");
    assert.equal(session.isDid, false);
    assert.match(String(session.label), /not a DID/);
    const leak = json.leakScore as Record<string, unknown>;
    assert.equal(leak.score, 22);
    const after = (await (await fetch(`${base}/api/analytics`)).json()) as Record<string, unknown>;
    assert.equal(after.uniqueDids, before.uniqueDids);
    assert.equal((after.totalScans as number), (before.totalScans as number) + 1);
  });

  it("GET /api/sample returns the challenge with a detector-computed score", async () => {
    const r = await fetch(`${base}/api/sample?sample=hr-email`);
    const j = (await r.json()) as Record<string, unknown>;
    assert.equal(r.status, 200);
    assert.equal(j.id, "hr-email");
    const leak = j.leakScore as Record<string, unknown>;
    assert.ok((leak.score as number) > 0);
    assert.ok((leak.findings as number) >= 2);
    const challenge = j.challenge as Record<string, unknown>;
    assert.equal(challenge.title, "Test your prompt leak score");
    assert.equal(challenge.sharePath, "/?sample=hr-email#try");
    const missing = await fetch(`${base}/api/sample?sample=nope`);
    assert.equal(missing.status, 404);
  });

  it("GET /api/health explains anonymous scan + pending TEE sealing", async () => {
    const j = (await (await fetch(`${base}/api/health`)).json()) as Record<string, unknown>;
    const anon = j.anonymous as Record<string, unknown>;
    assert.equal(anon.scan, true);
    assert.equal(anon.isDid, false);
    assert.match(String(j.teeSealing), /pending-operator-key/);
  });

  it("GET /api/profiles lists fictional demo profiles", async () => {
    const r = await fetch(`${base}/api/profiles`);
    const j = (await r.json()) as Record<string, unknown>;
    assert.equal(r.status, 200);
    assert.ok(Array.isArray(j.profiles) && (j.profiles as unknown[]).length === 3);
  });
});
