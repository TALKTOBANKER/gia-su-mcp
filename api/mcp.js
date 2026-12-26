// Vercel serverless: POST /api/mcp (Streamable HTTP). SSE dài hạn dùng Cloudflare Worker.
import { handleRpc, checkToken, CORS } from "../src/core.js";

export default async function handler(req, res) {
  for (const [k, v] of Object.entries(CORS)) res.setHeader(k, v);
  if (req.method === "OPTIONS") return res.status(204).end();
  const auth = req.headers.authorization || "";
  const token = (auth.startsWith("Bearer ") ? auth.slice(7) : "") || req.headers["x-api-key"] || (req.query && req.query.token) || "";
  if (!checkToken(token, process.env.MCP_TOKEN)) return res.status(401).json({ error: "unauthorized" });
  if (req.method === "GET") return res.status(200).json({ ok: true, transport: "streamable-http", hint: "POST JSON-RPC" });
  if (req.method !== "POST") return res.status(405).json({ error: "method not allowed" });
  const out = handleRpc(req.body);
  if (!out) return res.status(202).end();
  return res.status(200).json(out);
}
