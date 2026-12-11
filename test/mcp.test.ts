import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";

function runMcp(requests: Array<Record<string, unknown>>): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const child = spawn("npx", ["tsx", "src/mcp.ts"], {
      cwd: new URL("..", import.meta.url).pathname,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (d: string) => {
      out += d;
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (d: string) => {
      err += d;
    });
    child.on("error", reject);
    for (const r of requests) child.stdin.write(JSON.stringify(r) + "\n");
    child.stdin.end();
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(`mcp exited ${code}: ${err}`));
      resolve(out.trim().split("\n").filter(Boolean));
    });
    setTimeout(() => reject(new Error("mcp timed out")), 30_000);
  });
}

describe("MCP server", () => {
  it("initialize + tools/list + scan_text works over stdio", async () => {
    const lines = await runMcp([
      { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
      { jsonrpc: "2.0", id: 2, method: "tools/list", params: {} },
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "scan_text",
          arguments: { text: "Contact ayu@example.id about the invoice" },
        },
      },
    ]);
    assert.equal(lines.length, 3);
    const init = JSON.parse(lines[0]) as Record<string, unknown>;
    assert.equal(
      (init.result as Record<string, unknown>).protocolVersion,
      "2025-06-18",
    );
    const list = JSON.parse(lines[1]) as {
      result: { tools: Array<{ name: string }> };
    };
    assert.deepEqual(
      list.result.tools.map((t) => t.name),
      ["scan_text", "seal_identifiers", "check_text", "forget_identifiers", "health"],
    );
    const call = JSON.parse(lines[2]) as {
      result: { content: Array<{ text: string }> };
    };
    const payload = JSON.parse(call.result.content[0].text) as Record<string, unknown>;
    assert.equal(payload.risk, "medium");
    assert.doesNotMatch(String(payload.redacted), /ayu@example\.id/);
  });
});
