import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { scanText, restoreText } from "../src/detect.ts";

describe("stable placeholders + local restore", () => {
  it("same value reuses the same placeholder, different values differ", () => {
    const r = scanText("mail ayu@example.id, cc bimo@example.id, again ayu@example.id");
    assert.equal(r.pseudonymized, "mail <EMAIL_1>, cc <EMAIL_2>, again <EMAIL_1>");
    assert.equal(r.placeholders["<EMAIL_1>"], "ayu@example.id");
    assert.doesNotMatch(r.pseudonymized, /@example/);
  });

  it("restores an AI answer locally, longest placeholder first", () => {
    const emails = Array.from({ length: 10 }, (_, i) => `user${i}@example.id`).join(" ");
    const r = scanText(emails);
    const answer = "Write to <EMAIL_10> and <EMAIL_1>.";
    assert.equal(restoreText(answer, r.placeholders), "Write to user9@example.id and user0@example.id.");
  });
});

describe("new detectors (12 Dec build-up)", () => {
  it("detects Anthropic / Stripe / Google keys as api_key", () => {
    assert.equal(scanText("k sk-ant-api03-abcdefghijklmnop").counts.api_key, 1);
    assert.equal(scanText("k sk_live_abcdefghijklmnop").counts.api_key, 1);
    assert.equal(scanText("k AIza" + "A".repeat(35)).counts.api_key, 1);
  });

  it("detects DB connection strings with credentials", () => {
    const r = scanText("DATABASE_URL=postgres://app:s3cretpw@db.example.com:5432/prod");
    assert.equal(r.counts.url_with_credentials, 1);
    assert.doesNotMatch(r.redacted, /s3cretpw/);
  });

  it("detects a valid IBAN (mod-97) and ignores an invalid one", () => {
    assert.equal(scanText("pay DE89 3704 0044 0532 0130 00 please").counts.iban, 1);
    assert.equal(scanText("pay DE00 3704 0044 0532 0130 00 please").counts.iban ?? 0, 0);
  });

  it("detects public IPv4 but skips loopback", () => {
    assert.equal(scanText("server at 203.0.113.45 is down").counts.ip_address, 1);
    assert.equal(scanText("dev at 127.0.0.1:3000").counts.ip_address ?? 0, 0);
  });
});
