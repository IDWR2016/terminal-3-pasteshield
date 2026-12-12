# PasteShield — integration examples

## 1. HTTP API (curl)

```bash
# Generic scan + stable placeholders (mapping is never returned by the API)
curl -s localhost:3000/api/scan -H 'content-type: application/json' \
  -d '{"text":"mail ayu@example.id, cc ayu@example.id, key sk-ant-api03-abcdefghijklmnop"}'
# -> pseudonymized: "mail <EMAIL_1>, cc <EMAIL_1>, key <API_KEY_1>"
```

## 2. MCP — Claude Code

```bash
claude mcp add pasteshield -- npx -y tsx /path/to/pasteshield/src/mcp.ts
```

Then ask: *"Scan this draft with PasteShield before I send it anywhere."*
Tools: `scan_text`, `seal_identifiers`, `check_text`, `forget_identifiers`, `health`.
The MCP server never returns the placeholder→value mapping, so real values
cannot enter the agent's context.

## 3. MCP — Cursor / Claude Desktop (`mcp.json`)

```json
{
  "mcpServers": {
    "pasteshield": {
      "command": "npx",
      "args": ["-y", "tsx", "/path/to/pasteshield/src/mcp.ts"]
    }
  }
}
```

## 4. Restore an AI answer locally (TypeScript)

```ts
import { scanText, restoreText } from "../src/detect.ts";

const r = scanText(myDraft);            // send r.pseudonymized to the AI
const answer = await askAI(r.pseudonymized);
const final = restoreText(answer, r.placeholders); // local only, never uploaded
```

## 5. Deploy the public demo (free)

Render Blueprint (`render.yaml` in the repo root): connect this repo on
render.com → New → Blueprint → Apply. Or any Docker host: `docker build -t pasteshield .`
Local demo mode needs no secrets; live TEE mode needs `T3N_API_KEY` +
`T3N_CONTRACT_ID` set in the host dashboard (see `docs/SETUP-T3.md`).
