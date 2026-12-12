// PasteShield dashboard — no build step, no framework. Talks to the API
// in src/server.ts. Pasted text is sent for a check and never stored.
"use strict";

const $ = (id) => document.getElementById(id);

// Anonymous local session: a random id kept only in this browser so anyone
// can scan/redact with no signup, wallet, or DID. It is NOT a DID, carries
// no Terminal 3 credits, and is never counted as a unique DID / traction.
function anonymousSessionId() {
  const KEY = "pasteshield-anon-session";
  try {
    let id = localStorage.getItem(KEY);
    if (!id || !/^anon:[A-Za-z0-9-]{8,64}$/.test(id)) {
      const rand = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + "-" + Math.random().toString(36).slice(2));
      id = "anon:" + rand;
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return "anon:ephemeral-" + Math.random().toString(36).slice(2, 14);
  }
}
const ANON_SESSION = anonymousSessionId();
let currentSample = null;

async function api(path, body) {
  const r = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || ("request failed: " + r.status));
  return j;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function findingsHtml(j) {
  if (!j.findings || j.findings.length === 0) {
    return "<p class='ok'>No PII or secrets detected in the generic scan.</p>";
  }
  const items = j.findings.map((f) =>
    `<li><strong>${esc(f.label)}</strong> <span class="masked">${esc(f.masked)}</span> · confidence ${esc(f.confidence)}</li>`
  ).join("");
  return `<ul class="findings">${items}</ul>`;
}

function leakScoreHtml(j) {
  const s = j && j.leakScore;
  if (!s) return "";
  const rows = (s.breakdown || []).map((b) =>
    `<li>${esc(b.count)} × ${esc(b.label)} — ${esc(b.points)} pts</li>`).join("");
  return `<div class="leak-score" aria-label="Leak score ${esc(s.score)} out of 100">
    <span class="leak-score-num">${esc(s.score)}<small>/100</small></span>
    <span class="leak-score-label">prompt leak score · ${esc(s.band)} ·
      ${esc(s.findings)} finding(s) in ${esc(s.categories)} categor${s.categories === 1 ? "y" : "ies"}</span>
    ${rows ? `<ul class="leak-breakdown">${rows}</ul>` : ""}
    <p class="hint">Formula: ${esc(s.formula)}. Weights: private key 40, API key/card 35,
      IBAN/JWT/credential URL 30, password 25, email/phone 12, ID 10, IP 6.</p>
  </div>`;
}

// One-click share panel. The exact text that will be shared is previewed
// first; it is built only from the score summary + challenge link (see
// share-text.js) — never from the pasted text or finding values.
function shareHtml(j, sampleId) {
  const s = j && j.leakScore;
  if (!s || !window.PasteShieldShare) return "";
  const link = window.PasteShieldShare.challengeLink(location.origin, location.pathname, sampleId);
  const text = window.PasteShieldShare.shareText({
    score: s.score, band: s.band, findings: s.findings, sampleId, link,
  });
  const native = window.PasteShieldShare.canNativeShare(navigator, { title: "PasteShield", text, url: link });
  return `<div class="share-panel">
    <p class="share-title"><strong>Share this result</strong> — challenge someone
      to test their prompt leak score. The share text below is all that is
      sent; your pasted text is never included.</p>
    <pre class="share-preview">${esc(text)}</pre>
    <div class="btn-row">
      <button class="btn primary share-native-btn" type="button">${native ? "Share my leak score" : "Share my leak score (copies text)"}</button>
      <button class="btn share-copy-btn" type="button">Copy share text</button>
      <button class="btn share-link-btn" type="button">Copy challenge link</button>
    </div>
    <p class="share-status" role="status" aria-live="polite"></p>
  </div>`;
}

function redactedHtml(redacted, j, sampleId) {
  let html = `<p>Safe copy — paste this instead:</p>
    <pre class="redacted">${esc(redacted)}</pre>
    <div class="btn-row"><button class="btn copy-btn" type="button" data-copy="redacted">Copy safe version</button></div>
    ${shareHtml(j, sampleId)}
    <div class="btn-row">
      <button class="btn open-btn" type="button" data-open="https://chatgpt.com/" data-name="ChatGPT">Copy Redacted + Open ChatGPT</button>
      <button class="btn open-btn" type="button" data-open="https://claude.ai/" data-name="Claude">Copy Redacted + Open Claude</button>
    </div>
    <div class="copy-fallback hidden"></div>`;
  if (j && j.pseudonymized && j.findings && j.findings.length) {
    // Stable placeholders keep "same value" reasoning for the AI; the mapping
    // stays in this page only, so the AI's answer can be restored locally.
    html += `<p>Or paste the <strong>placeholder version</strong> — same value, same
      placeholder (<code>&lt;EMAIL_1&gt;</code>), so the AI can still reason about it:</p>
      <pre class="pseudonymized">${esc(j.pseudonymized)}</pre>
      <button class="btn copy-btn" type="button" data-copy="pseudonymized">Copy placeholder version</button>
      <label>Paste the AI's answer here to restore real values (locally, in your browser):
      <textarea class="restore-input" rows="3" placeholder="Dear &lt;EMAIL_1&gt;…"></textarea></label>
      <button class="btn restore-btn" type="button">Restore values locally</button>
      <pre class="restored hidden"></pre>`;
  }
  return html;
}

// ---------------------------------------------------------------- health
async function loadHealth() {
  try {
    const j = await (await fetch("/api/health")).json();
    const b = $("health-badge");
    b.textContent = j.mode === "live" ? "● live · TEE" : "● local demo";
    b.classList.add(j.mode === "live" ? "live" : "local");
    $("session-banner").textContent =
      "Anonymous local session " + ANON_SESSION.slice(5, 13) + "… — not a DID. " +
      "Scan/redact works now with no signup or wallet. " +
      (j.mode === "live"
        ? "Live TEE sealing needs a real DID from the Terminal 3 claim flow."
        : "Live TEE sealing still waits for the operator's claimed Terminal 3 key.");
    $("session-banner").classList.add("ready");
  } catch {
    $("health-badge").textContent = "server unreachable";
  }
}

// ---------------------------------------------------------------- tabs
function showTab(which) {
  const scan = which === "scan";
  $("tab-scan").classList.toggle("active", scan);
  $("tab-sealed").classList.toggle("active", !scan);
  $("tab-scan").setAttribute("aria-selected", String(scan));
  $("tab-sealed").setAttribute("aria-selected", String(!scan));
  $("pane-scan").classList.toggle("hidden", !scan);
  $("pane-sealed").classList.toggle("hidden", scan);
}
$("tab-scan").addEventListener("click", () => showTab("scan"));
$("tab-sealed").addEventListener("click", () => showTab("sealed"));

// ---------------------------------------------------------------- generic scan
let profiles = [];
let demoTexts = {};

async function loadProfiles() {
  try {
    const j = await (await fetch("/api/profiles")).json();
    profiles = j.profiles || [];
    demoTexts = {};
    (j.demoTexts || []).forEach((t) => { demoTexts[t.id] = t.text; });
    const wrap = $("profile-cards");
    wrap.innerHTML = profiles.map((p) =>
      `<button type="button" class="card" data-profile="${esc(p.id)}">
        <strong>${esc(p.name)}</strong><span>${esc(p.role)}</span><br>
        <span>${esc(p.blurb)}</span>
      </button>`
    ).join("");
    wrap.querySelectorAll(".card").forEach((card) => {
      card.addEventListener("click", () => sealDemo(card.dataset.profile, card));
    });
  } catch { /* profiles are optional for the generic scan */ }
}

document.querySelectorAll("[data-sample]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (demoTexts[btn.dataset.sample]) {
      currentSample = btn.dataset.sample;
      $("scan-text").value = demoTexts[btn.dataset.sample];
    }
  });
});
document.querySelectorAll("[data-check-sample]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (demoTexts[btn.dataset.checkSample]) $("check-text").value = demoTexts[btn.dataset.checkSample];
  });
});

$("scan-btn").addEventListener("click", async () => {
  const text = $("scan-text").value;
  const out = $("scan-result");
  if (!text.trim()) { out.innerHTML = "<p class='error'>Paste some text first.</p>"; return; }
  out.innerHTML = "<p>Scanning…</p>";
  try {
    const j = await api("/api/scan", { text, sessionId: ANON_SESSION });
    out.innerHTML =
      `<span class="risk-badge risk-${esc(j.risk)}">${esc(j.risk.toUpperCase())} RISK</span>` +
      leakScoreHtml(j) +
      `<p>${esc(j.summary)}</p>` +
      findingsHtml(j) + redactedHtml(j.redacted, j, currentSample);
    if (currentSample && j.leakScore) showChallenge(currentSample, j.leakScore);
    wireCopy(out, j, text, currentSample);
    loadMetrics();
  } catch (e) {
    out.innerHTML = `<p class='error'>${esc(e.message)}</p>`;
  }
});

// ---------------------------------------------------------------- sealed check
let sealedDid = null;

async function sealDemo(profileId, card) {
  const out = $("check-result");
  try {
    const j = await api("/api/demo-seal", { profileId });
    sealedDid = j.did;
    document.querySelectorAll("#profile-cards .card").forEach((c) => c.classList.remove("selected"));
    if (card) card.classList.add("selected");
    out.innerHTML = `<p class='ok'>Sealed fictional profile “${esc(profileId)}”. Now paste text below and check it.</p>`;
    loadMetrics();
  } catch (e) {
    out.innerHTML = `<p class='error'>${esc(e.message)}</p>`;
  }
}

$("check-btn").addEventListener("click", async () => {
  const text = $("check-text").value;
  const out = $("check-result");
  if (!sealedDid) { out.innerHTML = "<p class='error'>Seal a demo profile first (step 1 above).</p>"; return; }
  if (!text.trim()) { out.innerHTML = "<p class='error'>Paste some text first.</p>"; return; }
  out.innerHTML = "<p>Checking against the sealed profile…</p>";
  try {
    const j = await api("/api/check", { did: sealedDid, text });
    const s = j.sealed || {};
    const cats = s.categories || {};
    const hits = Object.entries(cats).filter(([, v]) => v).map(([k]) => k);
    const badge = s.leaked
      ? "<span class='risk-badge risk-high'>SEALED DATA FOUND</span>"
      : "<span class='risk-badge risk-none'>CLEAN — NOTHING SEALED FOUND</span>";
    out.innerHTML = badge +
      `<p>${s.leaked
        ? "This text contains your sealed identifiers in: <strong>" + hits.map(esc).join(", ") + "</strong>. Do not send the original."
        : "None of the sealed identifiers appear in this text."}</p>` +
      (j.generic ? leakScoreHtml(j.generic) + `<p>Generic scan: ${esc(j.generic.summary)}</p>` : "") +
      redactedHtml(j.redacted || "", j.generic || null, null);
    wireCopy(out, j.generic || null, text, null);
    loadMetrics();
  } catch (e) {
    out.innerHTML = `<p class='error'>${esc(e.message)}</p>`;
  }
});

$("seal-own-btn").addEventListener("click", async () => {
  const out = $("seal-own-result");
  const did = $("own-did").value.trim() || ANON_SESSION; // blank = anonymous local session (not a DID)
  const split = (v) => v.split(",").map((s) => s.trim()).filter(Boolean);
  try {
    const j = await api("/api/seal", {
      did,
      profile: {
        names: split($("own-names").value),
        emails: split($("own-emails").value),
        phones: split($("own-phones").value),
        secrets: split($("own-secrets").value),
      },
    });
    sealedDid = did;
    out.innerHTML = `<p class='ok'>Sealed ${j.items} identifier(s) under your ID. You can now use “Check against sealed profile”.</p>`;
    loadMetrics();
  } catch (e) {
    out.innerHTML = `<p class='error'>${esc(e.message)}</p>`;
  }
});

$("forget-own-btn").addEventListener("click", async () => {
  const out = $("seal-own-result");
  const did = $("own-did").value.trim() || ANON_SESSION; // blank = anonymous local session (not a DID)
  try {
    await api("/api/forget", { did });
    if (sealedDid === did) sealedDid = null;
    out.innerHTML = "<p class='ok'>Forgotten. The sealed profile is deleted.</p>";
    loadMetrics();
  } catch (e) {
    out.innerHTML = `<p class='error'>${esc(e.message)}</p>`;
  }
});

function showCopyFallback(scope, text, message) {
  const box = scope.querySelector(".copy-fallback");
  if (!box) return;
  box.innerHTML = `<p class="error">${esc(message)}</p>
    <textarea class="fallback-text" rows="4" readonly></textarea>`;
  const ta = box.querySelector(".fallback-text");
  ta.value = text;
  box.classList.remove("hidden");
  ta.focus();
  ta.select();
}

function showChallenge(sampleId, leakScore) {
  const banner = $("challenge-banner");
  if (!banner || !leakScore) return;
  banner.innerHTML =
    `<strong>Challenge: test your prompt leak score.</strong> ` +
    `This fictional sample (<code>${esc(sampleId)}</code>) scored ` +
    `<strong>${esc(leakScore.score)}/100</strong> (${esc(leakScore.band)}) — ` +
    `${esc(leakScore.findings)} finding(s) the detector caught before pasting. ` +
    `Now paste your own draft above and beat it. Share this link so others see the same score.`;
  banner.classList.remove("hidden");
}

// Editing a preloaded sample makes it the visitor's own draft again, so
// the share text must stop calling the score a fictional sample's.
$("scan-text").addEventListener("input", (e) => {
  if (currentSample && demoTexts[currentSample] !== e.target.value) currentSample = null;
});

async function copyWithFallback(scope, text, statusEl, okMessage) {
  try {
    await navigator.clipboard.writeText(text);
    if (statusEl) statusEl.textContent = okMessage;
    return true;
  } catch {
    showCopyFallback(scope, text, "Clipboard blocked — copy this manually:");
    if (statusEl) statusEl.textContent = "Clipboard blocked — copy the text shown below.";
    return false;
  }
}

function wireShare(scope, j, sampleId) {
  const panel = scope.querySelector(".share-panel");
  const s = j && j.leakScore;
  if (!panel || !s || !window.PasteShieldShare) return;
  const share = window.PasteShieldShare;
  const link = share.challengeLink(location.origin, location.pathname, sampleId);
  const input = { score: s.score, band: s.band, findings: s.findings, sampleId, link };
  const text = share.shareText(input);
  const status = panel.querySelector(".share-status");

  panel.querySelector(".share-copy-btn").addEventListener("click", () =>
    copyWithFallback(scope, text, status, "Share text copied — paste it anywhere."));
  panel.querySelector(".share-link-btn").addEventListener("click", () =>
    copyWithFallback(scope, link, status, "Challenge link copied."));

  // One click: native share sheet where available, copy fallback elsewhere.
  // A cancelled share sheet (AbortError) is not an error — offer copy.
  panel.querySelector(".share-native-btn").addEventListener("click", async () => {
    const payload = share.sharePayload(input);
    if (share.canNativeShare(navigator, payload)) {
      try {
        await navigator.share(payload);
        status.textContent = "Shared. Thanks — every scan is counted on the public dashboard.";
        return;
      } catch (e) {
        if (e && e.name === "AbortError") {
          status.textContent = "Share cancelled — use “Copy share text” instead.";
          return;
        }
        // Any other share failure falls through to the copy fallback.
      }
    }
    await copyWithFallback(scope, text, status,
      "Share text copied — paste it into X, Reddit, Discord or Telegram.");
  });
}

function wireCopy(scope, j, originalText, sampleId) {
  wireShare(scope, j, sampleId || null);
  scope.querySelectorAll(".copy-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const pre = scope.querySelector("pre." + btn.dataset.copy);
      if (!pre) return;
      try {
        await navigator.clipboard.writeText(pre.textContent);
        btn.textContent = "Copied";
      } catch {
        btn.textContent = "Select the text manually to copy";
      }
    });
  });
  // Copy the pseudonymized text (placeholders keep context for the AI; the
  // mapping stays in this page), falling back to the redacted copy, then
  // open the chat in a new tab. If the clipboard is denied, show the text
  // for manual copy instead of opening an empty chat.
  scope.querySelectorAll(".open-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const text = (j && j.pseudonymized) || (scope.querySelector("pre.redacted") || {}).textContent || "";
      const win = window.open("about:blank", "_blank");
      try {
        await navigator.clipboard.writeText(text);
        if (win) { win.opener = null; win.location = btn.dataset.open; }
        else window.open(btn.dataset.open, "_blank", "noopener");
        btn.textContent = "Copied — paste it in " + btn.dataset.name;
      } catch {
        if (win) win.close();
        btn.textContent = "Clipboard blocked — copy manually below";
        showCopyFallback(scope, text,
          "Your browser blocked clipboard access. Copy this safe text manually, then open " + btn.dataset.name + ":");
      }
    });
  });
  const restore = scope.querySelector(".restore-btn");
  if (restore && j && j.findings && originalText) restore.addEventListener("click", () => {
    // Rebuild the mapping locally from the user's own text + offsets,
    // mirroring the server's stable-placeholder numbering. Nothing is sent.
    const placeholders = {};
    const seen = {};
    const perType = {};
    [...j.findings].sort((a, b) => a.start - b.start).forEach((f) => {
      const raw = originalText.slice(f.start, f.end);
      const key = f.type + " " + raw;
      if (!seen[key]) {
        perType[f.type] = (perType[f.type] || 0) + 1;
        seen[key] = "<" + f.type.toUpperCase() + "_" + perType[f.type] + ">";
        placeholders[seen[key]] = raw;
      }
    });
    let out = scope.querySelector(".restore-input").value;
    Object.keys(placeholders).sort((a, b) => b.length - a.length)
      .forEach((ph) => { out = out.split(ph).join(placeholders[ph]); });
    const pre = scope.querySelector("pre.restored");
    pre.textContent = out;
    pre.classList.remove("hidden");
  });
}

// ---------------------------------------------------------------- metrics
async function loadMetrics() {
  try {
    const j = await (await fetch("/api/analytics")).json();
    $("metrics-grid").innerHTML =
      metric(j.totalScans, "total scans") +
      metric(j.totalSealedChecks, "sealed checks") +
      metric(j.uniqueDids, "unique DIDs (hashed)") +
      metric(j.totalSeals, "profiles sealed");
    const days = j.last14Days || [];
    const max = Math.max(1, ...days.map((d) => d.scans));
    $("chart").innerHTML = days.map((d) =>
      `<div class="bar-wrap" title="${esc(d.day)}: ${d.scans} scan(s)">
        <div class="bar" style="height:${Math.round((d.scans / max) * 96)}px"></div>
        <div class="bar-label">${esc(d.day.slice(5))}</div>
      </div>`
    ).join("");
    $("metrics-updated").textContent =
      "Updated " + new Date(j.updatedAt).toLocaleString() +
      " · dashboard data since " + new Date(j.startedAt).toLocaleDateString() + ".";
  } catch { /* metrics are best-effort */ }
}

function metric(n, label) {
  return `<div class="metric"><b>${esc(n)}</b><span>${esc(label)}</span></div>`;
}

loadHealth();
loadProfiles().then(() => {
  // Shareable challenge deep link: ?sample=hr-email preloads + scans in one
  // click, then shows the sample's real leak score in the challenge banner.
  const sample = new URLSearchParams(location.search).get("sample");
  if (sample && demoTexts[sample]) {
    currentSample = sample;
    $("scan-text").value = demoTexts[sample];
    $("scan-btn").click();
  }
});
loadMetrics();
