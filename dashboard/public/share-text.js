// PasteShield — one-click share result (pure logic, no DOM).
//
// Privacy contract: share text is built ONLY from the leak score summary
// (score / band / finding count) and a challenge link. The pasted text,
// finding values, and sealed identifiers are never accepted as input here,
// so they can never leak into a post. Loaded by the dashboard before
// app.js; also require()-able from Node tests (single source of truth).
"use strict";

(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.PasteShieldShare = api;
})(typeof window !== "undefined" ? window : null, function () {
  const SAMPLES = ["hr-email", "dev-paste", "clean"];
  const DEFAULT_SAMPLE = "hr-email";

  function cleanSample(sampleId) {
    return SAMPLES.indexOf(sampleId) !== -1 ? sampleId : DEFAULT_SAMPLE;
  }

  // Challenge link always points at a fictional sample, never at user text.
  function challengeLink(origin, pathname, sampleId) {
    const base = String(origin || "") + String(pathname || "/");
    return base + "?sample=" + cleanSample(sampleId) + "#try";
  }

  function intOr(value, fallback) {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? n : fallback;
  }

  // input: { score, band, findings, categories, sampleId|null, link }
  // sampleId set  -> the score belongs to that fictional sample.
  // sampleId null -> the score belongs to the visitor's own draft; the
  //                  challenge link still opens the fictional sample so
  //                  the next person sees a real, reproducible score.
  function shareText(input) {
    const s = input || {};
    const score = Math.min(100, Math.max(0, intOr(s.score, 0)));
    const band = String(s.band || (score === 0 ? "clean" : "scored")).toLowerCase();
    const findings = Math.max(0, intOr(s.findings, 0));
    const link = String(s.link || "");
    const isSample = SAMPLES.indexOf(s.sampleId) !== -1;
    const noun = findings === 1 ? "leak" : "leaks";

    let hook;
    if (isSample) {
      hook =
        "This fictional prompt scored " + score + "/100 on PasteShield's leak score (" +
        band + ") — " + findings + " " + noun +
        " caught before pasting it into an AI chat.";
    } else if (score === 0) {
      hook =
        "My draft scored 0/100 on PasteShield's prompt leak score — clean. " +
        "Think yours is too?";
    } else {
      hook =
        "My draft scored " + score + "/100 on PasteShield's prompt leak score (" +
        band + ") — it caught " + findings + " " + noun +
        " before I pasted it into an AI chat.";
    }
    const cta = "Test your prompt leak score (no signup):";
    return link ? hook + "\n" + cta + " " + link : hook + "\n" + cta;
  }

  // Payload for navigator.share: link travels in `url`, so `text` omits it
  // (several share targets would otherwise show the link twice).
  function sharePayload(input) {
    const s = input || {};
    return {
      title: "PasteShield — prompt leak score",
      text: shareText(Object.assign({}, s, { link: "" })).replace(/\nTest your prompt leak score \(no signup\):$/, ""),
      url: String(s.link || ""),
    };
  }

  // True only when the Web Share API exists and (where canShare is
  // implemented) accepts this payload. Anything else -> copy fallback.
  function canNativeShare(nav, payload) {
    if (!nav || typeof nav.share !== "function") return false;
    if (typeof nav.canShare === "function") {
      try {
        return nav.canShare(payload) === true;
      } catch {
        return false;
      }
    }
    return true;
  }

  return { SAMPLES, DEFAULT_SAMPLE, challengeLink, shareText, sharePayload, canNativeShare };
});
