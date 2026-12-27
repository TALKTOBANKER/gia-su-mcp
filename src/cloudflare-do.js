// MCP Hub Gia sư 24/7 trên Cloudflare Durable Object.
// 1 hub giữ nhiều endpoint VietBot (nhiều agent/môn), mỗi endpoint 1 websocket,
// tự nối lại. Endpoint lưu trong storage, không ghi cứng. Hết lượt miễn phí
// trong ngày thì trả lời hẹn mai, không phát sinh phí.
import { handleRpc, TOOLS } from "./core.js";

const DAILY_CAP = 90000;

export class GiaSuMCP {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sockets = new Map(); // name -> ws
    this.connecting = new Set();
  }

  async endpoints() {
    return (await this.state.storage.get("endpoints")) || {};
  }

  async fetch(request) {
    const url = new URL(request.url);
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
      return Response.json({ ok: true, name: key, tools: TOOLS.length, hub: Object.keys(eps) });
    }
    if (url.pathname === "/status") {
      const eps = await this.endpoints();
      return Response.json({
        hub: Object.keys(eps).map((name) => ({ name, connected: this.sockets.has(name) })),
        tools: TOOLS.length,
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
          const items = Array.isArray(msg) ? msg : [msg];
          for (const item of items) {
            if (item.method === "tools/call" && (await this.overQuota())) {
              ws.send(JSON.stringify({
                jsonrpc: "2.0", id: item.id,
                result: { content: [{ type: "text", text: "Hôm nay hết lượt miễn phí rồi, mai bạn vào lại nhé." }] },
              }));
              continue;
            }
            const res = handleRpc(item);
            if (res) ws.send(JSON.stringify(res));
          }
        } catch {}
      });
      const drop = () => {
        if (this.sockets.get(name) === ws) this.sockets.delete(name);
        this.state.storage.setAlarm(Date.now() + 5000);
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
    for (const name of Object.keys(eps)) await this.connect(name);
    this.state.storage.setAlarm(Date.now() + 60000);
  }
}

export default {
  async fetch(request, env) {
    const id = env.GIA_SU.idFromName("gia-su");
    return env.GIA_SU.get(id).fetch(request);
  },
};
