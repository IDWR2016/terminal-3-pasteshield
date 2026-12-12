# [OWNER] Checklist — exact steps only a human can do

Everything an agent could build is built. These five steps need the
owner's accounts/keys, in this order. Total hands-on time: **~60–90
minutes** (plus waiting for the first Render build and video processing).
Deadline: **24 Dec 2026 22:59 WIB** (15:59 UTC) — do steps 1–3 as early
as possible; traction only counts once the demo is public and live.

> Golden rule: **never paste/send/share the Terminal 3 API key** — not in
> chat, not in git, not in a screenshot. It goes only into your own shell
> (`export`) and the Render dashboard env vars. What you send back to the
> agent is listed at the end of each step (URLs + contract id only).

---

## Step 1 — Deploy on Render (connect repo) · ~10 min + first build wait

Why first: every share link, the video description, and the BUIDL need
the public URL. Local demo mode needs **no secrets**, so deploy before
claiming the key.

1. Go to <https://render.com> and sign up / log in **with GitHub**
   (account `IDWR2016`). Free plan is enough; no card for the free web
   service.
2. Dashboard → **New** (top right) → **Blueprint**.
3. **Connect** the repository `IDWR2016/terminal-3-pasteshield`
   (authorize Render on that repo if asked). Render reads `render.yaml`
   automatically: Docker runtime, free plan, health check `/api/health`.
4. Click **Apply** / **Create**. Wait for the first deploy to go green
   (typically a few minutes; the log should end with the service live).
5. Open the service URL Render gives you (shape:
   `https://pasteshield.onrender.com` — use the exact one shown).
6. Verify, in a private/incognito window:
   - `<URL>/api/health` → `"ok": true`, `"mode": "local"` (live comes in
     step 2 — local first is correct).
   - `<URL>/?sample=dev-paste#try` → auto-scans, shows **47/100**, the
     share panel, and **Share my leak score** works.
   - `<URL>/#metrics` → dashboard loads (numbers near zero is honest).
7. Free-tier note: the service sleeps when idle, so the first visit after
   a quiet spell can take ~a minute to wake. Open the URL yourself right
   before posting links and before taking judging screenshots.

**Send back to the agent:** the exact deploy URL. The agent then fills
`{{DEPLOY_URL}}` / `{{CHALLENGE_LINK}}` in `docs/DISTRIBUTION-KIT.md`,
the README live-demo line, and `submission/SUBMISSION.md`.

## Step 2 — Claim Terminal 3 key + `setup-live` (live TEE) · ~15 min

Why second: T3N credits across unique DIDs are the judged traction —
they only start counting in live mode.

1. Go to <https://www.terminal3.io/claim-page>, sign in with a work
   email, claim the key + test credits. **The key is shown ONCE** —
   copy it immediately into a password manager. Never paste it into
   chat, a file in the repo, or a screenshot.
2. In your own terminal, in the repo folder
   (`~/workspace/dorahacks/terminal-3/pasteshield`):

   ```bash
   export T3N_API_KEY=<paste-key-here>   # your shell only, never a file
   npm run contract:build               # only if the .wasm is missing
   npm run setup-live                   # registers pasteshield-vault
   ```

   `setup-live` prints your tenant DID (`did:t3n:…`), the numeric
   **Contract ID**, and a usage report. It never prints the key.
   If registration rejects the WASM, copy the exact error text (not the
   key) to the agent — `docs/SETUP-T3.md` has the troubleshooting table.
3. Put live mode on Render: Render dashboard → `pasteshield` service →
   **Environment** → add:
   - `T3N_API_KEY` = the claimed key (dashboard only, never git)
   - `T3N_CONTRACT_ID` = the number `setup-live` printed
   - `T3N_TENANT_DID` = the `did:t3n:…` it printed
   - `T3N_CONTRACT_TAIL` = `pasteshield-vault`
4. **Save** → Render redeploys automatically. Then verify:
   - `<URL>/api/health` → `"mode": "live"`.
   - `<URL>/` health badge shows **● live · TEE**.
   - Run one scan + one sealed check yourself so the dashboard and the
     T3N usage report have their first real (owner) activity — then stop;
     no self-click farming after that.

**Send back to the agent:** Contract ID + tenant DID + confirmation that
`/api/health` says `"mode": "live"`. **Not the key — never the key.**

## Step 3 — Upload the demo video · ~10 min + processing wait

File is ready: `~/workspace/your_files/demo-terminal3.mp4` (~7.4 MB).
Upload **after** step 1 so the description carries the real demo URL.

1. YouTube → **Create → Upload video** → pick `demo-terminal3.mp4`.
2. Title (copy-paste):

   ```text
   PasteShield — check before you paste it into AI (Terminal 3 TEE demo)
   ```

3. Description (copy-paste, replace the two URLs):

   ```text
   PasteShield checks text before you paste it into an AI chat: a 0–100 prompt leak score, a safe redacted copy, and your own identifiers sealed in a Terminal 3 TEE contract where the agent only learns yes/no.

   Try the challenge (fictional sample, no signup): <DEPLOY_URL>/?sample=dev-paste#try
   Live demo: <DEPLOY_URL>
   Code (MIT): https://github.com/IDWR2016/terminal-3-pasteshield

   Built for the Terminal 3 Build+Scale Agent Micro Grant on DoraHacks. Testnet only. All demo profiles and samples are fictional — never paste real secrets into any demo.
   ```

4. Audience: **Not made for kids**. Visibility: **Public** (judges and
   the distribution kit link to it). Turn captions on if offered.
5. Before publishing, scrub through once: no real email/phone/key/name
   in any frame (script checklist in `video/DEMO.md`).

**Send back to the agent:** the video URL (fills `{{VIDEO_URL}}` in the
kit and the BUIDL).

## Step 4 — Spread the distribution kit · ~30 min on day 0, then replies

Full copy: **`docs/DISTRIBUTION-KIT.md`** (X, Reddit, Discord, Telegram,
direct ask). Order that works:

1. **X first** (~5 min): post **X1 launch** with the 47/100 screenshot,
   tag `@terminal3io`, pin it. Wake the Render service first (step 1.7).
2. **Telegram** (~5 min): join `@terminal3developer` if not already in,
   say hello / participate briefly, then the Telegram launch post once.
3. **Discord** (~5 min): showcase post in 1–2 servers you already use,
   in the showcase/feedback channel only. No @everyone, no DM spam.
4. **Reddit** (~10 min): one subreddit from the kit list, check its
   self-promo rules first, post the feedback version, stay for comments.
5. **Direct ask** (~5 min): message 3–5 friends/coworkers who use AI
   chat daily, one-to-one, with the kit's direct-ask text.
6. Then follow the kit's cadence table until 24 Dec: X2 challenge,
   X3 HR angle, builder-log posts with **real dashboard numbers only**,
   reply to everyone who shares a score, log each post in the kit's
   traction table.

Hard limits (grant rules + honesty): no bots, no fake accounts, no
bought engagement, no claiming users/traction you do not have, one post
per community then participate.

**Send back to the agent:** links to the posts you made + any feedback
that asks for a detector/feature (agent fixes with a test, you repost
the update).

## Step 5 — Submit the BUIDL on DoraHacks · ~15 min, before the deadline

Do this once steps 1–3 are done (demo + video URLs exist); you can edit
the BUIDL afterwards to refresh traction numbers before the deadline.
**Deadline: 24 Dec 2026 22:59 WIB.** Do not leave this to the last hour.

1. Open <https://dorahacks.io/hackathon/t3-build-scale-grant/detail>,
   log in, **Submit BUIDL** (join the hackathon first if prompted).
2. Fill from `submission/SUBMISSION.md` (copy is written there):
   - **Name:** PasteShield — check before you paste it into AI
   - **One-liner / Problem / Solution:** paste as written.
   - **Links:** repo `https://github.com/IDWR2016/terminal-3-pasteshield`,
     live demo `<DEPLOY_URL>`, challenge link
     `<DEPLOY_URL>/?sample=dev-paste#try`, video `<VIDEO_URL>`.
   - **Traction:** real numbers at submission time — scans + unique DIDs
     from `<DEPLOY_URL>/#metrics`, T3N credits/usage from the
     `setup-live` usage report, plus a dashboard screenshot. Small and
     real; never invented.
   - **Visibility:** links to your X post tagging `@terminal3io` and the
     Telegram participation.
3. Submit, then open the public BUIDL page in an incognito window and
   click every link yourself (demo wakes, challenge scores 47/100,
   video plays, repo loads).
4. On 23 Dec, update the BUIDL traction numbers + screenshot one last
   time, and post the final honest-numbers update from the kit.

**Send back to the agent:** the public BUIDL URL + screenshot of the
submitted page.

---

## Order summary

| # | Step | Hands-on | Blocks |
|---|---|---|---|
| 1 | Render deploy (connect repo) | ~10 min | share links, video description, BUIDL |
| 2 | Claim T3 key + `setup-live` + Render env | ~15 min | live TEE, T3N credit traction |
| 3 | Upload `demo-terminal3.mp4` | ~10 min | kit posts, BUIDL |
| 4 | Spread `docs/DISTRIBUTION-KIT.md` | ~30 min day 0 | real users, visibility 20% |
| 5 | Submit BUIDL (deadline 24 Dec 2026 22:59 WIB) | ~15 min | judging |

Steps 1 and 2 can swap if you prefer, but do not post the kit (step 4)
before the deploy URL works in an incognito window, and do not submit
(step 5) with placeholder links.
