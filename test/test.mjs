import assert from "node:assert";
import { handleRpc, giaiBacHai, veDoThiBacHai, tinhBieuThuc, tinhVatLy, canBangHoa, khoiLuongMol, dinhDangCongThuc, docThanhLoi, taoBaiTap } from "../src/core.js";

let n = 0; const ok = (name, fn) => { fn(); n++; console.log("PASS", name); };

ok("bac hai x2-2x-3", () => {
  const r = giaiBacHai(1, -2, -3);
  assert.equal(r.delta, "16"); assert.equal(r.nghiem.x1, "−1"); assert.equal(r.nghiem.x2, "3");
  assert.match(r.dinh, /I\(1; −4\)/);
});
ok("bac hai can rut gon", () => { const r = giaiBacHai(1, 0, -2); assert.match(r.nghiem.x2, /√2/); });
ok("bac hai vo nghiem", () => assert.match(giaiBacHai(1, 0, 1).ket_luan, /vô nghiệm/));
ok("do thi dung dinh", () => {
  const r = veDoThiBacHai(1, -2, -3);
  assert.equal(r.dinh.x, 1); assert.equal(r.dinh.y, -4);
  assert.ok(r.svg.includes("<svg")); assert.ok(r.bang_gia_tri.some((p) => p.x === 1 && p.y === -4));
});
ok("bieu thuc", () => { assert.equal(tinhBieuThuc("(3+4)*sqrt(16)/2").ket_qua, 14); assert.throws(() => tinhBieuThuc("1/0")); });
ok("vat ly Om", () => assert.match(tinhVatLy("U=I*R", { I: 2, R: 6 }).ket_qua, /12 V/));
ok("vat ly nhiet", () => assert.match(tinhVatLy("Q=m*c*dt", { m: 1, c: 4200, dt: 10 }).ket_qua, /42000 J/));
ok("hoa can bang CH4", () => assert.equal(canBangHoa("CH4 + O2 = CO2 + H2O").phuong_trinh_can_bang, "CH₄ + 2O₂ → CO₂ + 2H₂O"));
ok("hoa can bang Fe", () => assert.equal(canBangHoa("Fe + O2 = Fe2O3").phuong_trinh_can_bang, "4Fe + 3O₂ → 2Fe₂O₃"));
ok("hoa can bang axit", () => assert.equal(canBangHoa("Ca(OH)2 + HCl = CaCl2 + H2O").phuong_trinh_can_bang, "Ca(OH)₂ + 2HCl → CaCl₂ + 2H₂O"));
ok("khoi luong mol", () => { assert.match(khoiLuongMol("Ca(OH)2").khoi_luong_mol, /74,09/); assert.match(khoiLuongMol("H2SO4").khoi_luong_mol, /98,0/); });
ok("dinh dang hoa", () => assert.equal(dinhDangCongThuc("H2SO4", "hoa").unicode, "H₂SO₄"));
ok("doc thanh loi", () => {
  assert.match(docThanhLoi("x² − 2x − 3 ≤ 0"), /bình phương/);
  assert.match(docThanhLoi("H₂O"), /H hai O/);
});
ok("bai tap bien the", () => { const r = taoBaiTap("toan", "bậc hai", "10", "trung_binh", 3, 7); assert.equal(r.bai_tap.length, 3); assert.ok(r.bai_tap[0].dap_an_cho_gia_su); });
ok("rpc initialize/tools/call", () => {
  const init = handleRpc({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } });
  assert.equal(init.result.serverInfo.name, "gia-su-mcp");
  const list = handleRpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.ok(list.result.tools.length >= 12);
  const call = handleRpc({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "hoa_can_bang_phuong_trinh", arguments: { phuong_trinh: "H2 + O2 = H2O" } } });
  assert.match(call.result.content[0].text, /2H₂ \+ O₂ → 2H₂O/);
  assert.equal(handleRpc({ jsonrpc: "2.0", method: "notifications/initialized" }), null);
});
console.log(`\n${n} test PASS`);
