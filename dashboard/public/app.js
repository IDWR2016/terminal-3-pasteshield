// PasteShield dashboard — no build step, no framework. Talks to the API
// in src/server.ts. Pasted text is sent for a check and never stored.
"use strict";

const $ = (id) => document.getElementById(id);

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

function redactedHtml(redacted, j) {
  let html = `<p>Safe copy — paste this instead:</p>
    <pre class="redacted">${esc(redacted)}</pre>
    <div class="btn-row"><button class="btn copy-btn" type="button" data-copy="redacted">Copy safe version</button>
    <button class="btn share-btn" type="button">Copy share link (sample)</button></div>`;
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
    if (demoTexts[btn.dataset.sample]) $("scan-text").value = demoTexts[btn.dataset.sample];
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
    const j = await api("/api/scan", { text });
    out.innerHTML =
      `<span class="risk-badge risk-${esc(j.risk)}">${esc(j.risk.toUpperCase())} RISK</span>` +
      `<p>${esc(j.summary)}</p>` +
      findingsHtml(j) + redactedHtml(j.redacted, j);
    wireCopy(out, j, text);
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
      (j.generic ? `<p>Generic scan: ${esc(j.generic.summary)}</p>` : "") +
      redactedHtml(j.redacted || "");
    wireCopy(out);
    loadMetrics();
  } catch (e) {
    out.innerHTML = `<p class='error'>${esc(e.message)}</p>`;
  }
});

$("seal-own-btn").addEventListener("click", async () => {
  const out = $("seal-own-result");
  const did = $("own-did").value.trim() || "demo-user-1";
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
  const did = $("own-did").value.trim() || "demo-user-1";
  try {
    await api("/api/forget", { did });
    if (sealedDid === did) sealedDid = null;
    out.innerHTML = "<p class='ok'>Forgotten. The sealed profile is deleted.</p>";
    loadMetrics();
  } catch (e) {
    out.innerHTML = `<p class='error'>${esc(e.message)}</p>`;
  }
});

function wireCopy(scope, j, originalText) {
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
  const share = scope.querySelector(".share-btn");
  if (share) share.addEventListener("click", async () => {
    const link = location.origin + location.pathname + "?sample=hr-email#try";
    try { await navigator.clipboard.writeText(link); share.textContent = "Link copied"; }
    catch { share.textContent = link; }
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
  // Shareable deep link: ?sample=hr-email preloads + scans in one click.
  const sample = new URLSearchParams(location.search).get("sample");
  if (sample && demoTexts[sample]) {
    $("scan-text").value = demoTexts[sample];
    $("scan-btn").click();
  }
});
loadMetrics();
