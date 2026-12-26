// Cloudflare Worker: POST /mcp (Streamable HTTP) + GET /sse & POST /messages (SSE cũ cho VietBot/xiaozhi)
import { handleRpc, checkToken, CORS, SERVER_INFO, TOOLS } from "./core.js";

const sessions = new Map(); // sessionId -> {controller, encoder}
const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...CORS, ...extra } });

function tokenOf(req, url) {
  const auth = req.headers.get("authorization") || "";
  return (auth.startsWith("Bearer ") ? auth.slice(7) : "") || req.headers.get("x-api-key") || url.searchParams.get("token") || "";
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (!checkToken(tokenOf(req, url), env && env.MCP_TOKEN))
      return json({ error: "unauthorized" }, 401);

    if (url.pathname === "/" || url.pathname === "/health")
      return json({ ok: true, server: SERVER_INFO, mcp: "/mcp", sse: "/sse", tools: TOOLS.map((t) => t.name) });

    if (url.pathname === "/mcp") {
      if (req.method === "GET")
        return json({ ok: true, transport: "streamable-http", hint: "POST JSON-RPC vào /mcp" });
      if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
      let msg;
      try { msg = await req.json(); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
      const out = handleRpc(msg);
      if (!out) return new Response(null, { status: 202, headers: CORS });
      return json(out, 200, { "Mcp-Session-Id": crypto.randomUUID() });
    }

    if (url.pathname === "/sse" && req.method === "GET") {
      const sessionId = crypto.randomUUID();
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        start(controller) {
          sessions.set(sessionId, { controller, encoder });
          controller.enqueue(encoder.encode(`event: endpoint\ndata: /messages?sessionId=${sessionId}\n\n`));
        },
        cancel() { sessions.delete(sessionId); },
      });
      return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", ...CORS } });
    }

    if (url.pathname === "/messages" && req.method === "POST") {
      const sessionId = url.searchParams.get("sessionId");
      let msg;
      try { msg = await req.json(); } catch { return json({ error: "parse" }, 400); }
      const out = handleRpc(msg);
      const sess = sessions.get(sessionId);
      if (sess && out) sess.controller.enqueue(sess.encoder.encode(`event: message\ndata: ${JSON.stringify(out)}\n\n`));
      return new Response(null, { status: 202, headers: CORS });
    }

    return json({ error: "not found", paths: ["/", "/mcp", "/sse", "/messages"] }, 404);
  },
};
