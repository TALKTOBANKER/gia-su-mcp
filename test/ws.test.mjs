// Test websocket client bằng mock VietBot MCP server cục bộ (không token thật,
// không nối VietBot thật). Mock là websocket server RFC6455 tối thiểu.
import http from "node:http";
import crypto from "node:crypto";
import assert from "node:assert";
import { createVietBotWsClient } from "../src/vietbot-ws.mjs";

function frameEncode(text) {
  const payload = Buffer.from(text);
  let head;
  if (payload.length < 126) { head = Buffer.from([0x81, payload.length]); }
  else if (payload.length < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(payload.length, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(payload.length), 2); }
  return Buffer.concat([head, payload]);
}
function frameDecode(buf) { // trả [ {opcode, payload}, phần còn lại ]
  if (buf.length < 2) return null;
  const opcode = buf[0] & 0x0f, masked = buf[1] & 0x80;
  let len = buf[1] & 0x7f, off = 2;
  if (len === 126) { if (buf.length < 4) return null; len = buf.readUInt16BE(2); off = 4; }
  else if (len === 127) { if (buf.length < 10) return null; len = Number(buf.readBigUInt64BE(2)); off = 10; }
  let mask = null;
  if (masked) { if (buf.length < off + 4) return null; mask = buf.subarray(off, off + 4); off += 4; }
  if (buf.length < off + len) return null;
  let payload = Buffer.from(buf.subarray(off, off + len));
  if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
  return [{ opcode, payload }, buf.subarray(off + len)];
}

const sockets = new Set();
let totalConnects = 0;
const waiters = []; // {pred, resolve}
const received = [];
function notify(msg) {
  received.push(msg);
  for (let i = waiters.length - 1; i >= 0; i--)
    if (waiters[i].pred(msg)) { waiters[i].resolve(msg); waiters.splice(i, 1); }
}
const waitFor = (pred, ms = 5000) => new Promise((resolve, reject) => {
  const hit = received.find(pred); if (hit) return resolve(hit);
  const t = setTimeout(() => reject(new Error("timeout chờ message")), ms);
  waiters.push({ pred, resolve: (m) => { clearTimeout(t); resolve(m); } });
});

const server = http.createServer((req, res) => { res.writeHead(426); res.end(); });
server.on("upgrade", (req, socket) => {
  const key = req.headers["sec-websocket-key"];
  const accept = crypto.createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
  socket.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
  sockets.add(socket);
  socket.on("close", () => sockets.delete(socket));
  socket.on("error", () => sockets.delete(socket));
  let buf = Buffer.alloc(0);
  socket.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    for (;;) {
      const out = frameDecode(buf); if (!out) break;
      const [{ opcode, payload }, rest] = out; buf = rest;
      if (opcode === 8) { socket.end(); return; }
      if (opcode === 9) { socket.write(Buffer.from([0x8a, 0])); continue; }
      if (opcode !== 1) continue;
      let msg; try { msg = JSON.parse(payload.toString()); } catch { continue; }
      // Mock VietBot trả lời ping heartbeat của client
      if (msg.method === "ping" && String(msg.id).startsWith("hb-")) {
        socket.write(frameEncode(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: {} })));
        notify({ heartbeat: msg.id });
        continue;
      }
      notify(msg);
    }
  });
  socket.sendJson = (obj) => socket.write(frameEncode(JSON.stringify(obj)));
  notify({ connected: ++totalConnects });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const logs = [];
const client = createVietBotWsClient({
  url: `ws://127.0.0.1:${port}/mcp/?token=TOKEN_GIA_KHONG_THAT`,
  log: (...a) => logs.push(a.join(" ")),
  heartbeatMs: 200, heartbeatTimeoutMs: 1000, baseDelayMs: 100, maxDelayMs: 500,
});
client.start();
const rpc = async (id, method, params) => {
  const sock = [...sockets].at(-1);
  sock.sendJson({ jsonrpc: "2.0", id, method, params });
  return waitFor((m) => m.id === id);
};
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed++; console.log("PASS", name); };

await waitFor((m) => m.connected);
const init = await rpc(1, "initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "mock-vietbot", version: "0" } });
check("initialize trả serverInfo gia-su-mcp", init.result.serverInfo.name === "gia-su-mcp");
[...sockets].at(-1).sendJson({ jsonrpc: "2.0", method: "notifications/initialized" });
const list = await rpc(2, "tools/list", {});
check("tools/list đủ 13 công cụ", list.result.tools.length === 13);
const call = await rpc(3, "tools/call", { name: "toan_giai_bac_hai", arguments: { a: 1, b: -2, c: -3 } });
const out = JSON.parse(call.result.content[0].text);
check("x²−2x−3: Δ=16, nghiệm −1/3, đỉnh I(1; −4)",
  out.delta === "16" && out.nghiem.x1 === "−1" && out.nghiem.x2 === "3" && out.dinh === "I(1; −4)");
const ping = await rpc(4, "ping", {});
check("ping trả result rỗng", ping.result && Object.keys(ping.result).length === 0);
await waitFor((m) => m.heartbeat);
check("heartbeat client gửi + mock trả lời", true);
check("log không lộ token", !logs.join("\n").includes("TOKEN_GIA_KHONG_THAT"));

// Reconnect: cắt socket phía server, client phải tự nối lại và phục vụ tiếp
const before = received.filter((m) => m.connected).length;
[...sockets].at(-1).destroy();
await waitFor((m) => m.connected > before);
for (let i = 0; i < 50 && client.stats.reconnects < 1; i++) await new Promise((r) => setTimeout(r, 50));
check("tự reconnect sau khi mất kết nối", client.stats.reconnects >= 1);
const list2 = await rpc(5, "tools/list", {});
check("sau reconnect tools/list vẫn đủ 13", list2.result.tools.length === 13);

client.stop();
for (const s of sockets) s.destroy();
server.close();
console.log(`\n${passed}/8 test websocket đạt`);
process.exit(0);
