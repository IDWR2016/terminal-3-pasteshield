import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { scanText } from "../src/detect.ts";

describe("scanText", () => {
  it("finds nothing in clean text", () => {
    const r = scanText("Hello, can you help me draft a polite email?");
    assert.equal(r.findings.length, 0);
    assert.equal(r.risk, "none");
    assert.equal(r.redacted, "Hello, can you help me draft a polite email?");
  });

  it("finds an email and redacts it", () => {
    const r = scanText("Contact me at ayu@example.id please");
    assert.equal(r.counts.email, 1);
    assert.equal(r.risk, "medium");
    assert.match(r.redacted, /\[REDACTED:EMAIL\]/);
    assert.doesNotMatch(r.redacted, /ayu@example\.id/);
    assert.match(r.findings[0].masked, /^\w{2}•••\w{2}$/);
  });

  it("email + phone together is high risk", () => {
    const r = scanText("Reach Ayu at ayu@example.id or 0812-3456-7890");
    assert.equal(r.counts.email, 1);
    assert.equal(r.counts.phone, 1);
    assert.equal(r.risk, "high");
  });

  it("detects API keys, JWTs and private keys as critical", () => {
    const key = scanText("key sk-proj-abcdefgh12345678 here");
    assert.equal(key.counts.api_key, 1);
    assert.equal(key.risk, "critical");

    const jwt = scanText(
      "token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature-here",
    );
    assert.equal(jwt.counts.jwt, 1);

    const pk = scanText("-----BEGIN PRIVATE KEY-----\nMIIEvgIBADANBg==");
    assert.equal(pk.counts.private_key, 1);
    assert.equal(pk.risk, "critical");
  });

  it("validates card numbers with Luhn and ignores random 16-digit runs that fail it", () => {
    const good = scanText("card 4242424242424242");
    assert.equal(good.counts.credit_card, 1);
    const bad = scanText("order 1234567890123456 shipped");
    assert.equal(bad.counts.credit_card ?? 0, 0);
  });

  it("detects password assignments and URLs with credentials", () => {
    const p = scanText('password="hunter2-secret-value"');
    assert.equal(p.counts.password_assignment, 1);
    const u = scanText("https://admin:s3cret-value@example.com/dashboard");
    assert.equal(u.counts.url_with_credentials, 1);
  });

  it("rejects oversized input", () => {
    assert.throws(() => scanText("x".repeat(200_001)), /too long/);
  });

  it("never returns a full secret in findings", () => {
    const r = scanText("my key is AKIAIOSFODNN7EXAMPLE ok");
    const f = r.findings.find((x) => x.type === "api_key");
    assert.ok(f);
    assert.doesNotMatch(f.masked, /AKIAIOSFODNN7EXAMPLE/);
    assert.doesNotMatch(r.redacted, /AKIAIOSFODNN7EXAMPLE/);
  });
});
