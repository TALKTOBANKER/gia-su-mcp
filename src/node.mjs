// Chạy cục bộ / máy chủ riêng: node src/node.mjs  (PORT, MCP_TOKEN qua biến môi trường)
import http from "node:http";
import { randomUUID } from "node:crypto";
import { handleRpc, checkToken, CORS, SERVER_INFO, TOOLS } from "./core.js";

const port = Number(process.env.PORT || 8787);
const sessions = new Map();
const send = (res, status, data, extra = {}) => {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...CORS, ...extra });
  res.end(data === null ? "" : JSON.stringify(data));
};
const readBody = (req) => new Promise((resolve) => {
  let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => resolve(b));
});

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (req.method === "OPTIONS") return send(res, 204, null);
  const auth = req.headers.authorization || "";
  const token = (auth.startsWith("Bearer ") ? auth.slice(7) : "") || req.headers["x-api-key"] || url.searchParams.get("token") || "";
  if (!checkToken(token, process.env.MCP_TOKEN)) return send(res, 401, { error: "unauthorized" });

  if (url.pathname === "/" || url.pathname === "/health")
    return send(res, 200, { ok: true, server: SERVER_INFO, mcp: "/mcp", sse: "/sse", tools: TOOLS.map((t) => t.name) });

  if (url.pathname === "/mcp") {
    if (req.method === "GET") return send(res, 200, { ok: true, transport: "streamable-http" });
    if (req.method !== "POST") return send(res, 405, { error: "method not allowed" });
    let msg; try { msg = JSON.parse(await readBody(req)); }
    catch { return send(res, 400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }); }
    const out = handleRpc(msg);
    if (!out) return send(res, 202, null);
    return send(res, 200, out, { "Mcp-Session-Id": randomUUID() });
  }

  if (url.pathname === "/sse" && req.method === "GET") {
    const sessionId = randomUUID();
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", ...CORS });
    res.write(`event: endpoint\ndata: /messages?sessionId=${sessionId}\n\n`);
    sessions.set(sessionId, res);
    req.on("close", () => sessions.delete(sessionId));
    return;
  }

  if (url.pathname === "/messages" && req.method === "POST") {
    let msg; try { msg = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: "parse" }); }
    const out = handleRpc(msg);
    const sess = sessions.get(url.searchParams.get("sessionId"));
    if (sess && out) sess.write(`event: message\ndata: ${JSON.stringify(out)}\n\n`);
    return send(res, 202, null);
  }

  return send(res, 404, { error: "not found" });
}).listen(port, () => console.log(`Gia Sư MCP: http://localhost:${port}/mcp  (SSE: /sse)`));
