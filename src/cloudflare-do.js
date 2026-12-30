// MCP Hub Gia sư 24/7 trên Cloudflare Durable Object.
// 1 hub giữ nhiều endpoint VietBot (nhiều agent/môn), mỗi endpoint 1 websocket,
// tự nối lại. Endpoint lưu trong storage, không ghi cứng. Hết lượt miễn phí
// trong ngày thì trả lời hẹn mai, không phát sinh phí.
import { handleRpc, TOOLS, CORS, SERVER_INFO } from "./core.js";

const DAILY_CAP = 90000;
const MAX_BODY = 2621440; // 2,5MB: đủ ảnh tài liệu đã nén ≤1,5MB dạng base64
const jsonRes = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...CORS } });

export class GiaSuMCP {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sockets = new Map(); // name -> ws
    this.connecting = new Set();
  }

  async endpoints() {
    const eps = { ...((await this.state.storage.get("endpoints")) || {}) };
    // Thầy Toto (VietBot): địa chỉ wss chứa token chỉ nằm trong secret
    // VIETBOT_MCP_WS_URL của worker, không lưu storage, không lộ ra status/log.
    const secretUrl = this.env.VIETBOT_MCP_WS_URL;
    if (secretUrl && secretUrl.startsWith("wss://")) eps["thay-toto"] = secretUrl;
    return eps;
  }

  async fetch(request) {
    const url = new URL(request.url);
    // Secret vừa được dán vào worker: lượt gọi bất kỳ nào cũng kích nối VietBot
    // + hẹn alarm 60s để giữ kết nối/heartbeat/reconnect kể cả khi không ai gọi.
    if (this.env.VIETBOT_MCP_WS_URL && !this.sockets.has("thay-toto")) {
      this.state.waitUntil?.(this.connect("thay-toto"));
      await this.state.storage.setAlarm(Date.now() + 60000);
    }
    // Endpoint MCP HTTP chuẩn cho bản web (Streamable HTTP, JSON-RPC).
    // Công cụ không giữ secret/không gọi LLM nên web gọi thẳng không cần key thô;
    // chống lạm dụng bằng trần dung lượng + quota lượt/ngày của hub.
    if (url.pathname === "/mcp") {
      if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
      if (request.method === "GET")
        return jsonRes({ ok: true, server: SERVER_INFO, transport: "streamable-http", tools: TOOLS.length, hint: "POST JSON-RPC vào /mcp" });
      if (request.method !== "POST") return jsonRes({ error: "method not allowed" }, 405);
      const len = Number(request.headers.get("content-length") || 0);
      if (len > MAX_BODY) return jsonRes({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Dữ liệu quá lớn, nén ảnh tài liệu xuống ≤1,5MB rồi gửi lại" } }, 413);
      let msg;
      try { msg = await request.json(); }
      catch { return jsonRes({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400); }
      const items = Array.isArray(msg) ? msg : [msg];
      const outs = [];
      for (const item of items) {
        if (item && item.method === "tools/call" && (await this.overQuota())) {
          outs.push({ jsonrpc: "2.0", id: item.id, result: { content: [{ type: "text", text: "Hôm nay hết lượt miễn phí rồi, mai bạn vào lại nhé." }], isError: true } });
          continue;
        }
        const out = handleRpc(item);
        if (out) outs.push(out);
      }
      if (!outs.length) return new Response(null, { status: 202, headers: CORS });
      return jsonRes(Array.isArray(msg) ? outs : outs[0]);
    }
    if (url.pathname === "/set-endpoint" && request.method === "POST") {
      const eps = await this.endpoints();
      if (Object.keys(eps).length && request.headers.get("x-admin-key") !== this.env.ADMIN_KEY)
        return new Response("Sai khóa", { status: 401 });
      const { endpoint, name } = await request.json();
      if (!endpoint || !endpoint.startsWith("wss://"))
        return new Response("Endpoint phải bắt đầu wss://", { status: 400 });
      const key = (name || "gia-su").slice(0, 40);
      eps[key] = endpoint;
      await this.state.storage.put("endpoints", eps);
      try { this.sockets.get(key)?.close(); } catch {}
      this.sockets.delete(key);
      await this.connect(key);
      await this.state.storage.setAlarm(Date.now() + 60000);
      return Response.json({ ok: true, name: key, tools: TOOLS.length, hub: Object.keys(eps) });
    }
    if (url.pathname === "/status") {
      const eps = await this.endpoints();
      await this.state.storage.setAlarm(Date.now() + 60000);
      for (const name of Object.keys(eps)) await this.connect(name);
      return Response.json({
        hub: Object.keys(eps).map((name) => ({ name, connected: this.sockets.has(name) })),
        vietbotSecretConfigured: Boolean(this.env.VIETBOT_MCP_WS_URL),
        tools: TOOLS.length,
        lastEvent: await this.state.storage.get("lastEvent"),
        lastDrop: await this.state.storage.get("lastDrop"),
      });
    }
    return new Response("MCP Hub Gia sư", { status: 200 });
  }

  async overQuota() {
    const day = new Date().toISOString().slice(0, 10);
    const rec = (await this.state.storage.get("quota")) || { day, count: 0 };
    if (rec.day !== day) { rec.day = day; rec.count = 0; }
    rec.count++;
    await this.state.storage.put("quota", rec);
    return rec.count > DAILY_CAP;
  }

  async connect(name) {
    if (this.sockets.has(name) || this.connecting.has(name)) return;
    const eps = await this.endpoints();
    const endpoint = eps[name];
    if (!endpoint) return;
    this.connecting.add(name);
    try {
      const resp = await fetch(endpoint.replace("wss://", "https://"), {
        headers: { Upgrade: "websocket" },
      });
      const ws = resp.webSocket;
      if (!ws) throw new Error("Không mở được websocket");
      ws.accept();
      this.sockets.set(name, ws);
      ws.addEventListener("message", async (event) => {
        try {
          const msg = JSON.parse(event.data);
          const methods = (Array.isArray(msg) ? msg : [msg]).map((m) => m.method || ("resp:" + m.id)).join(",");
          await this.state.storage.put("lastEvent", { at: new Date().toISOString(), methods });
          const items = Array.isArray(msg) ? msg : [msg];
          for (const item of items) {
            if (item.method === "tools/call" && (await this.overQuota())) {
              ws.send(JSON.stringify({
                jsonrpc: "2.0", id: item.id,
                result: { content: [{ type: "text", text: "Hôm nay hết lượt miễn phí rồi, mai bạn vào lại nhé." }] },
              }));
              continue;
            }
            if (!item.method) continue;
            const res = handleRpc(item);
            if (res) ws.send(JSON.stringify(res));
          }
        } catch {}
      });
      const drop = (ev) => {
        if (this.sockets.get(name) === ws) this.sockets.delete(name);
        this.state.storage.put("lastDrop", { at: new Date().toISOString(), code: ev && ev.code, reason: String((ev && ev.reason) || "").slice(0, 120) });
        this.state.storage.setAlarm(Date.now() + (ev && ev.code === 1008 ? 300000 : 5000));
      };
      ws.addEventListener("close", drop);
      ws.addEventListener("error", drop);
    } catch {
      this.state.storage.setAlarm(Date.now() + 15000);
    } finally {
      this.connecting.delete(name);
    }
  }

  async alarm() {
    const eps = await this.endpoints();
    for (const name of Object.keys(eps)) {
      const ws = this.sockets.get(name);
      if (ws && ws.readyState === 1) {
        try { ws.send(JSON.stringify({ jsonrpc: "2.0", id: "hb-" + Date.now(), method: "ping" })); }
        catch { this.sockets.delete(name); }
      } else if (ws) this.sockets.delete(name);
      await this.connect(name);
    }
    this.state.storage.setAlarm(Date.now() + 60000);
  }
}

export default {
  async fetch(request, env) {
    const id = env.GIA_SU.idFromName("gia-su");
    return env.GIA_SU.get(id).fetch(request);
  },
};
