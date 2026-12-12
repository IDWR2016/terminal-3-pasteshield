import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { scanText, leakScoreOf, LEAK_SCORE_WEIGHTS } from "../src/detect.ts";
import { DEMO_TEXTS } from "../src/seal.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("leak score (transparent formula)", () => {
  it("clean text scores 0 / clean", () => {
    const r = scanText("Hi, can you help me draft a polite follow-up email?");
    assert.equal(r.leakScore.score, 0);
    assert.equal(r.leakScore.band, "clean");
    assert.equal(r.leakScore.findings, 0);
  });

  it("email (12) + phone (12 x 0.8 medium) = 22, moderate", () => {
    const r = scanText("Email ayu@example.id or call 0812-3456-7890");
    assert.equal(r.leakScore.score, 22);
    assert.equal(r.leakScore.band, "moderate");
    assert.equal(r.leakScore.categories, 2);
    const points = r.leakScore.breakdown.reduce((a, b) => a + b.points, 0);
    assert.ok(Math.abs(points - 21.6) < 0.01);
  });

  it("an API key scores far more than an email; repeats decay by half", () => {
    const key = scanText("key sk-proj-abcdefghijklmnop1234");
    const mail = scanText("mail ayu@example.id");
    assert.equal(key.leakScore.score, LEAK_SCORE_WEIGHTS.api_key);
    assert.ok(key.leakScore.score > mail.leakScore.score);
    const twice = scanText("ayu@example.id and ayu@example.id");
    // 12 + 12*0.5 = 18
    assert.equal(twice.leakScore.score, 18);
  });

  it("caps at 100 and reports severe", () => {
    // 40 (private key) + 35 (api key) + 35 (card) + 30 (IBAN) = 140 -> cap.
    const many =
      "-----BEGIN PRIVATE KEY----- sk-proj-abcdefghijklmnop1234 " +
      "card 4242 4242 4242 4242 iban DE89 3704 0044 0532 0130 00";
    const r = scanText(many);
    assert.equal(r.leakScore.score, 100);
    assert.equal(r.leakScore.band, "severe");
    assert.equal(leakScoreOf([]).score, 0);
  });

  it("sample challenge scores come from the real detector", () => {
    for (const t of DEMO_TEXTS) {
      const r = scanText(t.text);
      assert.equal(r.leakScore.findings, r.findings.length, t.id);
    }
    const clean = DEMO_TEXTS.find((t) => t.id === "clean")!;
    const dev = DEMO_TEXTS.find((t) => t.id === "dev-paste")!;
    assert.equal(scanText(clean.text).leakScore.score, 0);
    assert.ok(scanText(dev.text).leakScore.score >= LEAK_SCORE_WEIGHTS.api_key);
  });
});

describe("conversion UI (static contract)", () => {
  const app = readFileSync(join(root, "dashboard/public/app.js"), "utf8");
  const html = readFileSync(join(root, "dashboard/public/index.html"), "utf8");

  it("anonymous local session is labelled not-a-DID, no signup forced", () => {
    assert.match(app, /anonymous local session/i);
    assert.match(app, /not a DID/);
    assert.match(html, /no DID needed to scan/i);
    assert.match(app, /sessionId: ANON_SESSION/);
  });

  it("Copy Redacted + Open ChatGPT/Claude with manual-copy fallback", () => {
    assert.match(app, /Copy Redacted \+ Open ChatGPT/);
    assert.match(app, /Copy Redacted \+ Open Claude/);
    assert.match(app, /https:\/\/chatgpt\.com\//);
    assert.match(app, /https:\/\/claude\.ai\//);
    assert.match(app, /Clipboard blocked/);
    assert.match(app, /copy manually/i);
  });

  it("challenge link + leak score are wired", () => {
    const shareTextJs = readFileSync(join(root, "dashboard/public/share-text.js"), "utf8");
    assert.match(shareTextJs, /Test your prompt leak score/);
    assert.match(app, /challengeLink/);
    assert.match(app, /leakScoreHtml/);
    assert.match(html, /challenge-banner/);
  });
});
