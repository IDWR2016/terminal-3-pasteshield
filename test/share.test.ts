import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { scanText } from "../src/detect.ts";
import { DEMO_TEXTS } from "../src/seal.ts";

// share-text.js is the exact file the browser loads — test it directly so
// the shipped share copy can never drift from the tested copy.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const share = createRequire(import.meta.url)(
  join(root, "dashboard/public/share-text.js"),
) as {
  challengeLink: (o: string, p: string, s?: string | null) => string;
  shareText: (i: Record<string, unknown>) => string;
  sharePayload: (i: Record<string, unknown>) => { title: string; text: string; url: string };
  canNativeShare: (nav: unknown, payload: unknown) => boolean;
};

const LINK = "https://pasteshield.example/?sample=hr-email#try";

describe("one-click share result (share-text.js)", () => {
  it("challenge link points at a fictional sample, defaults safely", () => {
    assert.equal(share.challengeLink("https://x.example", "/", "dev-paste"),
      "https://x.example/?sample=dev-paste#try");
    assert.equal(share.challengeLink("https://x.example", "/", "bogus"),
      "https://x.example/?sample=hr-email#try");
    assert.equal(share.challengeLink("https://x.example", "/", null),
      "https://x.example/?sample=hr-email#try");
  });

  it("own-draft share text carries score + link, never the pasted text", () => {
    const secretDraft = "mail ayu@example.id or call 0812-3456-7890";
    const r = scanText(secretDraft);
    const text = share.shareText({
      score: r.leakScore.score, band: r.leakScore.band,
      findings: r.leakScore.findings, sampleId: null, link: LINK,
    });
    assert.match(text, /My draft scored 22\/100/);
    assert.match(text, /caught 2 leaks/);
    assert.match(text, /Test your prompt leak score \(no signup\): https:\/\/pasteshield\.example\/\?sample=hr-email#try/);
    assert.ok(!text.includes("ayu@example.id"), "finding value must not be shared");
    assert.ok(!text.includes("0812"), "finding value must not be shared");
    assert.ok(!text.includes(secretDraft));
  });

  it("sample share text says fictional and uses the detector's real score", () => {
    for (const t of DEMO_TEXTS) {
      const r = scanText(t.text);
      const text = share.shareText({
        score: r.leakScore.score, band: r.leakScore.band,
        findings: r.leakScore.findings, sampleId: t.id,
        link: share.challengeLink("https://x.example", "/", t.id),
      });
      assert.match(text, new RegExp(`fictional prompt scored ${r.leakScore.score}/100`), t.id);
      assert.ok(text.includes(`?sample=${t.id}#try`), t.id);
    }
  });

  it("clean score brags 0/100; singular leak grammar; score is clamped", () => {
    assert.match(
      share.shareText({ score: 0, band: "clean", findings: 0, sampleId: null, link: LINK }),
      /0\/100.*clean/);
    assert.match(
      share.shareText({ score: 35, band: "moderate", findings: 1, sampleId: null, link: LINK }),
      /caught 1 leak\b/);
    assert.match(
      share.shareText({ score: 999, band: "severe", findings: 9, sampleId: null, link: LINK }),
      /100\/100/);
  });

  it("native payload keeps link in url only (no double link)", () => {
    const p = share.sharePayload({
      score: 47, band: "high", findings: 2, sampleId: "dev-paste", link: LINK,
    });
    assert.equal(p.url, LINK);
    assert.ok(!p.text.includes(LINK));
    assert.match(p.text, /47\/100/);
    assert.match(p.title, /PasteShield/);
  });

  it("canNativeShare: Web Share API present/absent/canShare-rejecting", () => {
    const payload = { title: "t", text: "x", url: LINK };
    assert.equal(share.canNativeShare(null, payload), false);
    assert.equal(share.canNativeShare({}, payload), false);
    assert.equal(share.canNativeShare({ share: async () => {} }, payload), true);
    assert.equal(share.canNativeShare(
      { share: async () => {}, canShare: () => true }, payload), true);
    assert.equal(share.canNativeShare(
      { share: async () => {}, canShare: () => false }, payload), false);
    assert.equal(share.canNativeShare(
      { share: async () => {}, canShare: () => { throw new Error("no"); } }, payload), false);
  });

  it("UI wires native share + copy fallback + preview (static contract)", () => {
    const app = readFileSync(join(root, "dashboard/public/app.js"), "utf8");
    const html = readFileSync(join(root, "dashboard/public/index.html"), "utf8");
    assert.match(app, /navigator\.share\(payload\)/);
    assert.match(app, /canNativeShare/);
    assert.match(app, /AbortError/); // cancelled sheet is not an error
    assert.match(app, /Copy share text/);
    assert.match(app, /Copy challenge link/);
    assert.match(app, /share-preview/); // exact text previewed before sharing
    assert.match(app, /your pasted text is never included/);
    // share-text.js must load before app.js
    assert.ok(html.indexOf("share-text.js") < html.indexOf("app.js"));
    assert.ok(html.indexOf("share-text.js") !== -1);
  });
});

describe("distribution kit + owner checklist (docs contract)", () => {
  const kit = readFileSync(join(root, "docs/DISTRIBUTION-KIT.md"), "utf8");
  const owner = readFileSync(join(root, "docs/OWNER-CHECKLIST.md"), "utf8");

  it("kit has copy-ready posts for X, Reddit, Discord, Telegram", () => {
    for (const name of ["X (Twitter)", "Reddit", "Discord", "Telegram"]) {
      assert.ok(kit.includes(name), name);
    }
    assert.match(kit, /terminal-3-pasteshield\.vercel\.app\/\?sample=dev-paste#try/);
    assert.match(kit, /youtu\.be\/ntsgpTPXRf8/);
    assert.doesNotMatch(kit, /\{\{(DEPLOY_URL|CHALLENGE_LINK|VIDEO_URL|REPO_URL)\}\}/);
    assert.match(kit, /leak score/i);
  });

  it("kit forbids fake traction and spam instead of instructing it", () => {
    assert.match(kit, /never claim users\/traction you do not have/i);
    assert.match(kit, /no bots, no fake accounts/i);
    assert.doesNotMatch(kit, /thousands of users|join \d+ (users|people) already/i);
  });

  it("owner checklist covers deploy, key claim, video, kit, BUIDL in order", () => {
    const steps = ["Render", "claim", "setup-live", "video", "DISTRIBUTION-KIT", "BUIDL"];
    let at = -1;
    for (const s of steps) {
      const i = owner.toLowerCase().indexOf(s.toLowerCase(), at + 1);
      assert.ok(i > at, `step ${s} missing or out of order`);
      at = i;
    }
    assert.match(owner, /24 Dec 2026 22:59 WIB/);
    assert.match(owner, /never (paste|send|share).*key/i);
  });
});
