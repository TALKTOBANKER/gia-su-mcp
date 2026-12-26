// Gia Sư MCP — websocket client nối VietBot.
// VietBot cấp "Địa chỉ kết nối của Agent" dạng wss://.../mcp/?token=...
// Client này tự nối ra ngoài tới địa chỉ đó và phục vụ 13 công cụ Gia sư
// theo MCP JSON-RPC qua websocket (initialize, tools/list, tools/call,
// ping, prompts, resources, notifications).
//
// Token nằm trong URL: chỉ đọc từ biến môi trường VIETBOT_MCP_WS_URL,
// tuyệt đối không ghi token vào code/file/log. Log chỉ hiện origin+path.
//
// Chạy:  VIETBOT_MCP_WS_URL='wss://...' node src/vietbot-ws.mjs
// Cần Node >= 22 (WebSocket toàn cục) hoặc truyền WebSocketImpl khi nhúng.

import { handleRpc, TOOLS } from "./core.js";

const redact = (url) => {
  try { const u = new URL(url); return u.origin + u.pathname; }
  catch { return "(url không hợp lệ)"; }
};

export function createVietBotWsClient(opts = {}) {
  const url = opts.url || process.env.VIETBOT_MCP_WS_URL;
  if (!url) throw new Error("Thiếu VIETBOT_MCP_WS_URL (địa chỉ kết nối của Agent trên web.vietbot.vn)");
  const WS = opts.WebSocketImpl || globalThis.WebSocket;
  if (!WS) throw new Error("Cần Node >= 22 (WebSocket toàn cục)");
  const log = opts.log || ((...a) => console.log(new Date().toISOString(), ...a));
  const heartbeatMs = opts.heartbeatMs ?? 30000;
  const heartbeatTimeoutMs = opts.heartbeatTimeoutMs ?? 10000;
  const baseDelayMs = opts.baseDelayMs ?? 1000;
  const maxDelayMs = opts.maxDelayMs ?? 60000;

  let ws = null, stopped = false, attempt = 0, hbTimer = null, hbSeq = 0;
  let pendingPings = new Map(); // id -> deadline
  const stats = { connects: 0, reconnects: 0, messages: 0, calls: 0 };

  function send(obj) {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj));
  }

  function onMessage(data) {
    stats.messages++;
    let msg;
    try { msg = JSON.parse(typeof data === "string" ? data : data.toString()); }
    catch { log("Nhận dữ liệu không phải JSON, bỏ qua"); return; }
    const items = Array.isArray(msg) ? msg : [msg];
    for (const item of items) {
      // Phản hồi cho ping heartbeat của chính mình
      if (item && item.id !== undefined && pendingPings.has(String(item.id)) && !item.method) {
        pendingPings.delete(String(item.id));
        continue;
      }
      if (item && item.method === "tools/call") stats.calls++;
      const res = handleRpc(item); // notification -> null
      if (res) send(res);
    }
  }

  function heartbeat() {
    if (!ws || ws.readyState !== 1) return;
    const now = Date.now();
    for (const [id, deadline] of pendingPings) {
      if (now > deadline) {
        log("Heartbeat không có phản hồi, đóng để nối lại");
        pendingPings.clear();
        try { ws.close(); } catch {}
        return;
      }
    }
    const id = `hb-${++hbSeq}`;
    pendingPings.set(id, now + heartbeatTimeoutMs);
    send({ jsonrpc: "2.0", id, method: "ping", params: {} });
  }

  function connect() {
    if (stopped) return;
    log(`Đang nối VietBot MCP websocket: ${redact(url)} (lần thử ${attempt + 1})`);
    ws = new WS(url);
    ws.addEventListener("open", () => {
      attempt = 0; stats.connects++;
      if (stats.connects > 1) stats.reconnects++;
      log(`Đã nối. Sẵn sàng phục vụ ${TOOLS.length} công cụ Gia sư.`);
      clearInterval(hbTimer);
      if (heartbeatMs > 0) hbTimer = setInterval(heartbeat, heartbeatMs);
      if (opts.onOpen) opts.onOpen(stats);
    });
    ws.addEventListener("message", (ev) => onMessage(ev.data));
    ws.addEventListener("error", () => log("Lỗi websocket (chi tiết ẩn để không lộ token)"));
    ws.addEventListener("close", (ev) => {
      clearInterval(hbTimer); pendingPings.clear();
      if (stopped) return;
      attempt++;
      const delay = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const jitter = Math.floor(Math.random() * Math.min(1000, delay / 2));
      log(`Mất kết nối (code ${ev.code ?? "?"}). Nối lại sau ${delay + jitter}ms`);
      setTimeout(connect, delay + jitter);
    });
  }

  return {
    start() { stopped = false; connect(); },
    stop() {
      stopped = true; clearInterval(hbTimer);
      try { ws && ws.close(); } catch {}
    },
    stats,
    get readyState() { return ws ? ws.readyState : 3; },
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let client;
  try { client = createVietBotWsClient(); }
  catch (e) { console.error("Lỗi:", e.message); process.exit(1); }
  client.start();
  for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => { client.stop(); process.exit(0); });
}
