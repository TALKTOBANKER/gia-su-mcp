// Gia Sư MCP — lõi dùng chung cho Cloudflare Worker / Node / Vercel.
// Không khóa API, không gọi LLM: công cụ tính toán + định dạng xác định,
// VietBot (LLM của chị) gọi công cụ rồi giảng theo quy trình EduLab.

export const SERVER_INFO = { name: "gia-su-mcp", version: "1.0.0" };
export const PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

// ---------- tiện ích số / chữ ----------
const SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻", "+": "⁺", "(": "⁽", ")": "⁾", "n": "ⁿ", "x": "ˣ" };
const SUB = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "-": "₋", "+": "₊", "(": "₍", ")": "₎" };
const sup = (s) => String(s).split("").map((c) => SUP[c] || c).join("");
const sub = (s) => String(s).split("").map((c) => SUB[c] || c).join("");
export const fmtNum = (n) => {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  if (!Number.isFinite(n)) return n > 0 ? "+∞" : "−∞";
  const r = Math.round(n * 1e10) / 1e10;
  return String(r).replace("-", "−").replace(".", ",");
};
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
function fracStr(num, den) {
  if (den === 0) return "—";
  if (den < 0) { num = -num; den = -den; }
  const g = gcd(Math.round(num), Math.round(den)) || 1;
  num /= g; den /= g;
  return den === 1 ? fmtNum(num) : `${fmtNum(num)}/${fmtNum(den)}`;
}
function simplifyRadical(n) { // n nguyên dương -> [k, m] với sqrt(n)=k*sqrt(m)
  let k = 1, m = n;
  for (let p = 2; p * p <= m; p++) while (m % (p * p) === 0) { m /= p * p; k *= p; }
  return [k, m];
}

// ---------- đọc công thức thành lời (cho giọng nói VietBot) ----------
const DOC_SO = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
export function docThanhLoi(text) {
  let s = " " + String(text) + " ";
  const thay = [
    [/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, " $1 phần $2 "],
    [/\\sqrt\{([^{}]+)\}/g, " căn bậc hai của $1 "],
    [/\\Delta/g, " đen-ta "], [/\\pi/g, " pi "], [/\\Omega/g, " ôm "],
    [/\\alpha/g, " an-pha "], [/\\beta/g, " bê-ta "], [/\\theta/g, " thê-ta "],
    [/\\leq?/g, " nhỏ hơn hoặc bằng "], [/\\geq?/g, " lớn hơn hoặc bằng "],
    [/\\neq/g, " khác "], [/\\pm/g, " cộng trừ "], [/\\times/g, " nhân "],
    [/\\cdot/g, " nhân "], [/\\div/g, " chia "], [/\\infty/g, " vô cực "],
    [/\\rightarrow/g, " suy ra "], [/\\Rightarrow/g, " suy ra "],
    [/≤/g, " nhỏ hơn hoặc bằng "], [/≥/g, " lớn hơn hoặc bằng "],
    [/≠/g, " khác "], [/±/g, " cộng trừ "], [/×/g, " nhân "], [/÷/g, " chia "],
    [/√/g, " căn bậc hai của "], [/π/g, " pi "], [/Δ/g, " đen-ta "],
    [/Ω/g, " ôm "], [/∞/g, " vô cực "], [/→/g, " thành "], [/⇒/g, " suy ra "],
    [/α/g, " an-pha "], [/β/g, " bê-ta "], [/θ/g, " thê-ta "], [/λ/g, " lam-đa "],
    [/μ/g, " muy "], [/ρ/g, " rô "], [/°C/g, " độ C "], [/°/g, " độ "],
    [/\^2\b/g, " bình phương "], [/\^3\b/g, " lập phương "],
    [/\^\{?(-?\d+)\}?/g, " mũ $1 "],
    [/²/g, " bình phương "], [/³/g, " lập phương "],
    [/([A-Za-z])_(\d+)/g, "$1 $2 "], // x_1 -> x 1 ; H_2 -> H 2
    [/=/g, " bằng "], [/\+/g, " cộng "], [/(?<=\s)-(?=\s*\d)|(?<=\d)-(?=\d)| - /g, " trừ "],
    [/\*/g, " nhân "], [/\//g, " phần "], [/%/g, " phần trăm "],
    [/</g, " nhỏ hơn "], [/>/g, " lớn hơn "],
  ];
  for (const [re, rep] of thay) s = s.replace(re, rep);
  // chỉ số dưới unicode trong công thức hóa: H₂O -> H hai O
  s = s.replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (c) => " " + DOC_SO["₀₁₂₃₄₅₆₇₈₉".indexOf(c)] + " ");
  s = s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => " mũ " + DOC_SO["⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c)] + " ");
  s = s.replace(/−/g, " trừ ").replace(/[{}$\\]/g, " ").replace(/\s+/g, " ").trim();
  return s;
}

// ---------- định dạng công thức: LaTeX / Unicode / lời đọc ----------
const NGUYEN_TO = {
  H: 1.008, He: 4.003, Li: 6.94, Be: 9.012, B: 10.81, C: 12.011, N: 14.007, O: 15.999,
  F: 18.998, Ne: 20.18, Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974,
  S: 32.06, Cl: 35.45, Ar: 39.948, K: 39.098, Ca: 40.078, Cr: 51.996, Mn: 54.938,
  Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38, Br: 79.904, Ag: 107.87,
  I: 126.9, Ba: 137.33, Au: 196.97, Hg: 200.59, Pb: 207.2,
};
export function dinhDangCongThuc(text, mon = "toan") {
  let t = String(text).trim();
  let unicode = t, latex = t;
  // sqrt(x) / căn
  unicode = unicode.replace(/sqrt\(([^()]*)\)/gi, "√($1)");
  latex = latex.replace(/sqrt\(([^()]*)\)/gi, "\\sqrt{$1}");
  // phân số a/b đơn giản
  latex = latex.replace(/(?<![\w}])(-?\d+|[a-zA-Z])\/(\d+|[a-zA-Z])(?![\w(])/g, "\\frac{$1}{$2}");
  // lũy thừa
  unicode = unicode.replace(/\^\{?(-?[\dxn]+)\}?/g, (m, e) => sup(e));
  latex = latex.replace(/\^(\d+)(?!\d)/g, "^{$1}");
  // chỉ số dưới x_1
  unicode = unicode.replace(/_(\d+)/g, (m, d) => sub(d));
  // ký hiệu
  const ky = [["<=", "≤", "\\le"], [">=", "≥", "\\ge"], ["!=", "≠", "\\ne"], ["+-", "±", "\\pm"],
    ["*", "×", "\\times"], ["pi", "π", "\\pi"], ["Delta", "Δ", "\\Delta"], ["Omega", "Ω", "\\Omega"],
    ["alpha", "α", "\\alpha"], ["beta", "β", "\\beta"], ["theta", "θ", "\\theta"], ["->", "→", "\\rightarrow"]];
  for (const [a, u, l] of ky) {
    unicode = unicode.split(a).join(u);
    latex = latex.split(a).join(l);
  }
  if (mon === "hoa") {
    // H2SO4 -> H₂SO₄ ; Ca(OH)2 -> Ca(OH)₂ ; điện tích Fe3+ -> Fe³⁺
    unicode = unicode.replace(/([A-Z][a-z]?|\))(\d+)/g, (m, el, d) =>
      (el === ")" || NGUYEN_TO[el]) ? el + sub(d) : m);
    unicode = unicode.replace(/([A-Z][a-z]?)(\d+)([+-])/g, (m, el, d, sgn) => el + sup(d + sgn));
    latex = latex.replace(/([A-Z][a-z]?|\))(\d+)/g, (m, el, d) =>
      (el === ")" || NGUYEN_TO[el]) ? `${el}_{${d}}` : m);
  }
  return {
    goc: t, unicode, latex: `$${latex}$`,
    doc_thanh_loi: docThanhLoi(unicode),
    luu_y: "Khi trả bài: hiện bản unicode/LaTeX cho mắt đọc, đọc bản doc_thanh_loi cho giọng nói. Không đọc ký tự đặc biệt nguyên văn.",
  };
}

// ---------- Toán: phương trình / hàm bậc hai ----------
function heSo(c, bien, dau) { // "−2x", "+x", "3x²"
  if (c === 0) return "";
  const abs = Math.abs(c);
  const than = bien ? (abs === 1 ? bien : `${fmtNum(abs)}${bien}`) : fmtNum(abs);
  if (dau) return (c < 0 ? "−" : "+") + than;
  return (c < 0 ? "−" : "") + than;
}
export function giaiBacHai(a, b, c) {
  a = Number(a); b = Number(b); c = Number(c);
  if ([a, b, c].some(Number.isNaN)) throw new Error("a, b, c phải là số");
  if (a === 0) {
    if (b === 0) return { loai: "khong_phai_bac_hai", ket_luan: c === 0 ? "Vô số nghiệm" : "Vô nghiệm" };
    return { loai: "bac_nhat", nghiem: fracStr(-c, b), doc_thanh_loi: `x bằng ${docThanhLoi(fracStr(-c, b))}` };
  }
  const delta = b * b - 4 * a * c;
  const xd = -b / (2 * a), yd = c - (b * b) / (4 * a);
  const than = `${heSo(a, "x²")}${heSo(b, "x", true).replace(/^([+−])/, " $1 ")}${heSo(c, "", true).replace(/^([+−])/, " $1 ")}`;
  const ham = `y = ${than}`;
  const pt = `${than} = 0`;
  const latexHeSo = (v, bien) => v === 0 ? "" : ` ${v < 0 ? "-" : "+"} ${Math.abs(v) === 1 && bien ? "" : Math.abs(v)}${bien}`;
  const out = {
    ham_so: ham, phuong_trinh: pt,
    latex: `$y = ${a === 1 ? "" : a === -1 ? "-" : a}x^{2}${latexHeSo(b, "x")}${latexHeSo(c, "")}$`,
    delta: fmtNum(delta), delta_latex: `$\\Delta = b^{2} - 4ac = ${fmtNum(delta)}$`,
    dinh: `I(${fracStr(-b, 2 * a)}; ${fmtNum(Math.round(yd * 1e6) / 1e6)})`,
    truc_doi_xung: `x = ${fracStr(-b, 2 * a)}`,
    be_lom: a > 0 ? "lên trên (a > 0), đỉnh là điểm thấp nhất" : "xuống dưới (a < 0), đỉnh là điểm cao nhất",
    giao_Oy: `(0; ${fmtNum(c)})`,
    cac_buoc: [
      `Bước 1: Xác định a = ${fmtNum(a)}, b = ${fmtNum(b)}, c = ${fmtNum(c)}.`,
      `Bước 2: Δ = b² − 4ac = (${fmtNum(b)})² − 4·(${fmtNum(a)})·(${fmtNum(c)}) = ${fmtNum(delta)}.`,
    ],
  };
  if (delta < 0) {
    out.ket_luan = "Δ < 0: phương trình vô nghiệm thực, đồ thị không cắt trục Ox.";
    out.giao_Ox = "không có";
  } else if (delta === 0) {
    out.nghiem_kep = fracStr(-b, 2 * a);
    out.ket_luan = `Δ = 0: nghiệm kép x₁ = x₂ = ${out.nghiem_kep}.`;
    out.giao_Ox = `tiếp xúc tại (${out.nghiem_kep}; 0)`;
    out.cac_buoc.push(`Bước 3: x = −b/(2a) = ${out.nghiem_kep}.`);
  } else {
    const sq = Math.sqrt(delta);
    const x1 = (-b - sq) / (2 * a), x2 = (-b + sq) / (2 * a);
    let x1s, x2s;
    if (Number.isInteger(delta) && Number.isInteger(sq)) { x1s = fracStr(-b - sq, 2 * a); x2s = fracStr(-b + sq, 2 * a); }
    else if (Number.isInteger(delta)) {
      const [k, m] = simplifyRadical(delta);
      const g = gcd(Math.abs(Math.round(b)), gcd(Math.abs(k), Math.abs(Math.round(2 * a)))) || 1;
      const can = k === 1 ? `√${m}` : `${k}√${m}`;
      x1s = `(${fmtNum(-b / g)} − ${g > 1 && k / g !== 1 ? fmtNum(k / g) : ""}√${m})/${fmtNum(2 * a / g)}`.replace("1√", "√");
      x2s = `(${fmtNum(-b / g)} + ${g > 1 && k / g !== 1 ? fmtNum(k / g) : ""}√${m})/${fmtNum(2 * a / g)}`.replace("1√", "√");
      if (k === 1 && g === 1) { x1s = `(${fmtNum(-b)} − ${can})/${fmtNum(2 * a)}`; x2s = `(${fmtNum(-b)} + ${can})/${fmtNum(2 * a)}`; }
    } else { x1s = fmtNum(Math.round(x1 * 1e6) / 1e6); x2s = fmtNum(Math.round(x2 * 1e6) / 1e6); }
    out.nghiem = { x1: x1s, x2: x2s, x1_thap_phan: Math.round(x1 * 1e6) / 1e6, x2_thap_phan: Math.round(x2 * 1e6) / 1e6 };
    out.giao_Ox = `(${x1s}; 0) và (${x2s}; 0)`;
    out.ket_luan = `Δ > 0: hai nghiệm phân biệt x₁ = ${x1s}, x₂ = ${x2s}.`;
    out.cac_buoc.push(`Bước 3: √Δ = ${Number.isInteger(sq) ? fmtNum(sq) : "√" + fmtNum(delta)}.`);
    out.cac_buoc.push(`Bước 4: x₁ = (−b − √Δ)/(2a) = ${x1s}; x₂ = (−b + √Δ)/(2a) = ${x2s}.`);
    out.cac_buoc.push(`Kiểm tra Vi-ét: x₁ + x₂ = ${fracStr(-b, a)}, x₁·x₂ = ${fracStr(c, a)}.`);
  }
  out.doc_thanh_loi = docThanhLoi(`${ham}. Đỉnh ${out.dinh}. ${out.ket_luan}`);
  out.cau_hoi_du_doan = "Trước khi xem đáp án: em đoán đồ thị cắt trục Ox tại mấy điểm? Vì sao?";
  return out;
}

export function veDoThiBacHai(a, b, c) {
  a = Number(a); b = Number(b); c = Number(c);
  if (!a) throw new Error("a phải khác 0");
  const xd = -b / (2 * a), yd = a * xd * xd + b * xd + c;
  const span = 5, x0 = xd - span, x1 = xd + span;
  const ys = [yd, a * x0 * x0 + b * x0 + c, a * x1 * x1 + b * x1 + c, 0];
  let yMin = Math.min(...ys), yMax = Math.max(...ys);
  const pad = (yMax - yMin) * 0.15 + 1; yMin -= pad; yMax += pad;
  const W = 640, H = 480, L = 50, R = 20, T = 20, B = 40;
  const X = (x) => L + ((x - x0) / (x1 - x0)) * (W - L - R);
  const Y = (y) => T + ((yMax - y) / (yMax - yMin)) * (H - T - B);
  let pts = "";
  for (let i = 0; i <= 100; i++) { const x = x0 + (i / 100) * (x1 - x0); pts += `${X(x).toFixed(1)},${Y(a * x * x + b * x + c).toFixed(1)} `; }
  const delta = b * b - 4 * a * c;
  let marks = `<circle cx="${X(xd)}" cy="${Y(yd)}" r="5" fill="#d62728"/><text x="${X(xd) + 8}" y="${Y(yd) - 8}" font-size="15" fill="#d62728">I(${fmtNum(Math.round(xd * 100) / 100)}; ${fmtNum(Math.round(yd * 100) / 100)})</text>`;
  const diem = [{ ten: "đỉnh I", x: xd, y: yd }];
  if (delta >= 0) for (const r of [(-b - Math.sqrt(delta)) / (2 * a), (-b + Math.sqrt(delta)) / (2 * a)]) {
    marks += `<circle cx="${X(r)}" cy="${Y(0)}" r="4" fill="#1f77b4"/><text x="${X(r) - 10}" y="${Y(0) + 20}" font-size="14" fill="#1f77b4">${fmtNum(Math.round(r * 100) / 100)}</text>`;
    diem.push({ ten: "giao Ox", x: r, y: 0 });
  }
  marks += `<circle cx="${X(0)}" cy="${Y(c)}" r="4" fill="#2ca02c"/><text x="${X(0) + 8}" y="${Y(c) + 4}" font-size="14" fill="#2ca02c">${fmtNum(c)}</text>`;
  diem.push({ ten: "giao Oy", x: 0, y: c });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="100%" height="100%" fill="white"/><line x1="${L}" y1="${Y(0)}" x2="${W - R}" y2="${Y(0)}" stroke="#333"/><line x1="${X(0)}" y1="${T}" x2="${X(0)}" y2="${H - B}" stroke="#333"/><text x="${W - R - 14}" y="${Y(0) - 6}" font-size="15">x</text><text x="${X(0) + 6}" y="${T + 14}" font-size="15">y</text><polyline points="${pts}" fill="none" stroke="#d62728" stroke-width="2.5"/>${marks}</svg>`;
  const bang = [];
  for (let x = Math.ceil(xd) - 2; x <= Math.ceil(xd) + 2; x++) bang.push({ x, y: a * x * x + b * x + c });
  return {
    ham_so: giaiBacHai(a, b, c).ham_so, dinh: diem[0], cac_diem_dac_biet: diem,
    bang_gia_tri: bang, svg,
    luu_y: "SVG đã tính đúng tọa độ đỉnh/giao điểm. Nếu kênh chat không hiện SVG, dùng bang_gia_tri + cac_diem_dac_biet để mô tả, không tự vẽ lại bằng trí nhớ.",
  };
}

// ---------- Toán: tính biểu thức an toàn (không eval) ----------
export function tinhBieuThuc(expr) {
  const s = String(expr).replace(/,/g, ".").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/π/g, "pi");
  let i = 0;
  const peek = () => s[i];
  function parseExpr() { let v = parseTerm(); while (peek() === "+" || peek() === "-") { const op = s[i++]; const r = parseTerm(); v = op === "+" ? v + r : v - r; } return v; }
  function parseTerm() { let v = parsePow(); while (peek() === "*" || peek() === "/") { const op = s[i++]; const r = parsePow(); if (op === "/" && r === 0) throw new Error("Chia cho 0"); v = op === "*" ? v * r : v / r; } return v; }
  function parsePow() { const v = parseAtom(); if (peek() === "^") { i++; return Math.pow(v, parsePow()); } return v; }
  function parseAtom() {
    if (peek() === "-") { i++; return -parseAtom(); }
    if (peek() === "+") { i++; return parseAtom(); }
    if (peek() === "(") { i++; const v = parseExpr(); if (s[i++] !== ")") throw new Error("Thiếu dấu )"); return v; }
    const m = /^[a-zA-Z]+/.exec(s.slice(i));
    if (m) {
      const name = m[0].toLowerCase(); i += m[0].length;
      if (name === "pi") return Math.PI;
      if (name === "e") return Math.E;
      if (["sqrt", "abs", "sin", "cos", "tan", "ln", "log"].includes(name)) {
        if (s[i++] !== "(") throw new Error(`Thiếu ( sau ${name}`);
        const v = parseExpr(); if (s[i++] !== ")") throw new Error("Thiếu dấu )");
        return { sqrt: Math.sqrt, abs: Math.abs, sin: Math.sin, cos: Math.cos, tan: Math.tan, ln: Math.log, log: Math.log10 }[name](v);
      }
      throw new Error(`Không hiểu: ${name}`);
    }
    const n = /^\d*\.?\d+/.exec(s.slice(i));
    if (!n) throw new Error(`Ký tự lạ tại vị trí ${i}: ${s[i] || "hết chuỗi"}`);
    i += n[0].length; return parseFloat(n[0]);
  }
  const v = parseExpr();
  if (i < s.replace(/\s/g, "").length && s.slice(i).trim()) throw new Error("Biểu thức còn phần chưa hiểu: " + s.slice(i));
  return { bieu_thuc: expr, ket_qua: Math.round(v * 1e10) / 1e10, ket_qua_hien_thi: fmtNum(Math.round(v * 1e10) / 1e10), doc_thanh_loi: docThanhLoi(`${expr} = ${fmtNum(v)}`) };
}

// ---------- Vật lý ----------
const CONG_THUC_LY = {
  "v=s/t": { bien: { v: "m/s", s: "m", t: "s" }, ten: "vận tốc", giai: { v: (g) => g.s / g.t, s: (g) => g.v * g.t, t: (g) => g.s / g.v } },
  "F=m*a": { bien: { F: "N", m: "kg", a: "m/s²" }, ten: "định luật II Newton", giai: { F: (g) => g.m * g.a, m: (g) => g.F / g.a, a: (g) => g.F / g.m } },
  "U=I*R": { bien: { U: "V", I: "A", R: "Ω" }, ten: "định luật Ôm", giai: { U: (g) => g.I * g.R, I: (g) => g.U / g.R, R: (g) => g.U / g.I } },
  "P=U*I": { bien: { P: "W", U: "V", I: "A" }, ten: "công suất điện", giai: { P: (g) => g.U * g.I, U: (g) => g.P / g.I, I: (g) => g.P / g.U } },
  "Q=m*c*dt": { bien: { Q: "J", m: "kg", c: "J/(kg·K)", dt: "K" }, ten: "nhiệt lượng", giai: { Q: (g) => g.m * g.c * g.dt, m: (g) => g.Q / (g.c * g.dt), c: (g) => g.Q / (g.m * g.dt), dt: (g) => g.Q / (g.m * g.c) } },
  "p=m*v": { bien: { p: "kg·m/s", m: "kg", v: "m/s" }, ten: "động lượng", giai: { p: (g) => g.m * g.v, m: (g) => g.p / g.v, v: (g) => g.p / g.m } },
  "A=F*s": { bien: { A: "J", F: "N", s: "m" }, ten: "công cơ học", giai: { A: (g) => g.F * g.s, F: (g) => g.A / g.s, s: (g) => g.A / g.F } },
  "rho=m/V": { bien: { rho: "kg/m³", m: "kg", V: "m³" }, ten: "khối lượng riêng", giai: { rho: (g) => g.m / g.V, m: (g) => g.rho * g.V, V: (g) => g.m / g.rho } },
};
export function tinhVatLy(congThuc, giaTri) {
  const key = String(congThuc).replace(/\s/g, "").replace(/Δt|dT/g, "dt").replace(/ρ/g, "rho");
  const ct = CONG_THUC_LY[key];
  if (!ct) throw new Error("Công thức hỗ trợ: " + Object.keys(CONG_THUC_LY).join(", "));
  const g = {};
  for (const [k, v] of Object.entries(giaTri || {})) g[k === "Δt" || k === "dT" ? "dt" : k === "ρ" ? "rho" : k] = Number(v);
  const thieu = Object.keys(ct.bien).filter((k) => !(k in g));
  if (thieu.length !== 1) throw new Error(`Cần cho đủ trừ 1 ẩn. Đang thiếu: ${thieu.join(", ") || "không thiếu ẩn nào"}`);
  const an = thieu[0], kq = ct.giai[an](g);
  const thay = Object.entries(g).map(([k, v]) => `${k} = ${fmtNum(v)} ${ct.bien[k]}`).join(", ");
  return {
    cong_thuc: key.replace("dt", "Δt").replace("rho", "ρ"), ten: ct.ten,
    da_cho: thay, an_can_tim: an,
    ket_qua: `${an === "dt" ? "Δt" : an === "rho" ? "ρ" : an} = ${fmtNum(Math.round(kq * 1e8) / 1e8)} ${ct.bien[an]}`,
    cac_buoc: [`Bước 1: Công thức ${ct.ten}: ${key.replace("dt", "Δt").replace("rho", "ρ")}.`,
      `Bước 2: Thay số ${thay}.`, `Bước 3: Tính ra ${an} = ${fmtNum(Math.round(kq * 1e8) / 1e8)} ${ct.bien[an]}. Kiểm tra đơn vị: ${ct.bien[an]}.`],
    doc_thanh_loi: docThanhLoi(`${an} bằng ${fmtNum(kq)} ${ct.bien[an]}`),
    cau_hoi_du_doan: "Trước khi tính: em đoán kết quả lớn hơn hay nhỏ hơn các số đã cho? Đơn vị là gì?",
  };
}

// ---------- Hóa học ----------
export function phanTichCongThucHoa(formula) {
  const s = String(formula).replace(/\s/g, "");
  let i = 0;
  function parseGroup(stop) {
    const counts = {};
    while (i < s.length && s[i] !== stop) {
      if (s[i] === "(") { i++; const inner = parseGroup(")"); i++; const n = parseNum();
        for (const [el, c] of Object.entries(inner)) counts[el] = (counts[el] || 0) + c * n; }
      else if (s[i] === "." || s[i] === "·") { i++; const n = parseNum(); const inner = parseGroup(stop);
        for (const [el, c] of Object.entries(inner)) counts[el] = (counts[el] || 0) + c * n; break; }
      else {
        const m = /^[A-Z][a-z]?/.exec(s.slice(i));
        if (!m) throw new Error(`Không hiểu công thức tại: ${s.slice(i)}`);
        i += m[0].length;
        if (!NGUYEN_TO[m[0]]) throw new Error(`Nguyên tố chưa có trong bảng: ${m[0]}`);
        counts[m[0]] = (counts[m[0]] || 0) + parseNum();
      }
    }
    return counts;
  }
  function parseNum() { const m = /^\d+/.exec(s.slice(i)); if (!m) return 1; i += m[0].length; return parseInt(m[0]); }
  const counts = parseGroup(null);
  if (i < s.length) throw new Error("Công thức còn phần chưa hiểu: " + s.slice(i));
  return counts;
}
export function khoiLuongMol(formula) {
  const counts = phanTichCongThucHoa(formula);
  let M = 0; const chiTiet = [];
  for (const [el, n] of Object.entries(counts)) {
    M += NGUYEN_TO[el] * n;
    chiTiet.push(`${el}: ${n} × ${fmtNum(NGUYEN_TO[el])} = ${fmtNum(Math.round(NGUYEN_TO[el] * n * 1000) / 1000)}`);
  }
  const hien = dinhDangCongThuc(formula, "hoa");
  return {
    cong_thuc: hien.unicode, latex: hien.latex, thanh_phan: counts,
    khoi_luong_mol: `${fmtNum(Math.round(M * 100) / 100)} g/mol`, chi_tiet: chiTiet,
    doc_thanh_loi: docThanhLoi(`${hien.unicode} có khối lượng mol ${fmtNum(Math.round(M * 100) / 100)} gam trên mol`),
  };
}
export function canBangHoa(phuongTrinh) {
  const s = String(phuongTrinh).replace(/→|->/g, "=");
  const [trai, phai] = s.split("=").map((x) => x && x.trim());
  if (!trai || !phai) throw new Error("Viết dạng: H2 + O2 = H2O");
  const chatTrai = trai.split("+").map((x) => x.trim().replace(/^\d+\s*/, ""));
  const chatPhai = phai.split("+").map((x) => x.trim().replace(/^\d+\s*/, ""));
  const chat = [...chatTrai, ...chatPhai];
  const phanTich = chat.map(phanTichCongThucHoa);
  const nguyenTo = [...new Set(phanTich.flatMap((c) => Object.keys(c)))];
  // ma trận nguyên tố × chất, vế phải âm; tìm nghiệm nguyên dương nhỏ nhất
  const A = nguyenTo.map((el) => phanTich.map((c, j) => (c[el] || 0) * (j < chatTrai.length ? 1 : -1)));
  const rows = A.length, cols = chat.length;
  const M = A.map((r) => r.slice());
  const pivotCol = []; let r0 = 0;
  for (let col = 0; col < cols && r0 < rows; col++) {
    let piv = -1;
    for (let r = r0; r < rows; r++) if (Math.abs(M[r][col]) > 1e-9) { piv = r; break; }
    if (piv < 0) continue;
    [M[r0], M[piv]] = [M[piv], M[r0]];
    const d = M[r0][col]; M[r0] = M[r0].map((v) => v / d);
    for (let r = 0; r < rows; r++) if (r !== r0 && Math.abs(M[r][col]) > 1e-9) {
      const f = M[r][col]; M[r] = M[r].map((v, k) => v - f * M[r0][k]);
    }
    pivotCol.push(col); r0++;
  }
  const free = [...Array(cols).keys()].filter((c) => !pivotCol.includes(c));
  if (free.length !== 1) throw new Error("Phương trình không cân bằng được duy nhất, kiểm tra lại chất tham gia/sản phẩm");
  const x = Array(cols).fill(0); x[free[0]] = 1;
  pivotCol.forEach((col, r) => { x[col] = -M[r][free[0]]; });
  // quy về số nguyên nhỏ nhất
  let den = 1;
  for (const v of x) { let d = 1; while (Math.abs(v * d - Math.round(v * d)) > 1e-6 && d < 1000) d++; den = den * d / gcd(den, d); }
  let heSo = x.map((v) => Math.round(v * den));
  if (heSo.some((v) => v <= 0)) throw new Error("Hệ số âm/bằng 0: phương trình viết sai chiều hoặc sai chất");
  const g = heSo.reduce((acc, v) => gcd(acc, v));
  heSo = heSo.map((v) => v / g);
  const ve = (list, offset) => list.map((c, j) => (heSo[offset + j] > 1 ? heSo[offset + j] : "") + dinhDangCongThuc(c, "hoa").unicode).join(" + ");
  const kq = `${ve(chatTrai, 0)} → ${ve(chatPhai, chatTrai.length)}`;
  const kiem = {};
  nguyenTo.forEach((el) => {
    kiem[el] = {
      trai: chatTrai.reduce((sum, c, j) => sum + heSo[j] * (phanTich[j][el] || 0), 0),
      phai: chatPhai.reduce((sum, c, j) => sum + heSo[chatTrai.length + j] * (phanTich[chatTrai.length + j][el] || 0), 0),
    };
  });
  return {
    phuong_trinh_can_bang: kq, he_so: heSo, kiem_tra_nguyen_to: kiem,
    cac_buoc: ["Bước 1: Đếm nguyên tử mỗi nguyên tố hai vế.", "Bước 2: Đặt hệ số sao cho mỗi nguyên tố hai vế bằng nhau.",
      `Bước 3: Kết quả ${kq}.`, "Bước 4: Kiểm tra lại từng nguyên tố (xem kiem_tra_nguyen_to)."],
    doc_thanh_loi: docThanhLoi(kq),
    cau_hoi_du_doan: "Trước khi cân bằng: nguyên tố nào xuất hiện ở nhiều chất nhất? Cân bằng nó trước hay sau?",
  };
}

// ---------- Văn / Anh ----------
export function danYVan(deBai, lop, theLoai = "nghi_luan") {
  const khung = {
    nghi_luan: ["Mở bài: dẫn dắt + nêu vấn đề + quan điểm của em (1–2 câu).",
      "Thân bài 1: Giải thích vấn đề là gì.", "Thân bài 2: Phân tích/bàn luận, mỗi luận điểm 1 đoạn: luận điểm → lí lẽ → dẫn chứng thật em biết → câu chốt.",
      "Thân bài 3: Mở rộng/phản đề: mặt trái hoặc ý kiến khác, rồi khẳng định lại.",
      "Kết bài: khẳng định lại quan điểm + bài học/liên hệ bản thân."],
    tu_su: ["Mở bài: giới thiệu sự việc/nhân vật, thời gian, nơi chốn.",
      "Thân bài: diễn biến theo trình tự thời gian, xen miêu tả + cảm xúc, cao trào ở gần cuối.",
      "Kết bài: kết thúc sự việc + cảm nghĩ, bài học."],
    mieu_ta: ["Mở bài: giới thiệu đối tượng tả + ấn tượng chung.",
      "Thân bài: tả theo trình tự hợp lí (xa→gần, ngoài→trong, tổng thể→chi tiết), dùng so sánh/nhân hóa vừa phải.",
      "Kết bài: cảm xúc, suy nghĩ về đối tượng."],
    cam_thu: ["Mở bài: giới thiệu tác phẩm + cảm xúc chung.",
      "Thân bài: cảm nhận từng khía cạnh (nội dung, hình ảnh, ngôn từ), mỗi ý gắn câu thơ/chi tiết cụ thể trong bài.",
      "Kết bài: ấn tượng sâu nhất + điều em học được."],
  }[theLoai] || null;
  if (!khung) throw new Error("the_loai: nghi_luan | tu_su | mieu_ta | cam_thu");
  return {
    de_bai: deBai, lop: lop || "chưa rõ", the_loai: theLoai, khung_dan_y: khung,
    cau_hoi_goi_mo: ["Em hiểu đề hỏi điều gì nhất? Gạch chân từ khóa.", "Quan điểm/cảm xúc của em là gì, nói 1 câu?",
      "Em có dẫn chứng/chi tiết thật nào từ bài học hoặc đời sống? Không bịa dẫn chứng, không bịa câu trích."],
    tieu_chi_cham: ["Đúng đề, đủ 3 phần", "Luận điểm/ý rõ, mỗi đoạn 1 ý chính", "Dẫn chứng thật, gắn với luận điểm", "Câu văn rõ, ít lỗi chính tả/dấu câu"],
    luu_y: "Gia sư chỉ dựng khung + hỏi gợi mở, học sinh tự viết. Không viết hộ bài hoàn chỉnh, không bịa dẫn chứng/trích dẫn.",
  };
}
const THI_ANH = {
  present_simple: { ten: "Hiện tại đơn", cong_thuc: "S + V(s/es)", dung: "thói quen, sự thật hiển nhiên", dau_hieu: "always, usually, every day", vi_du_mau: "She goes to school every day." },
  present_continuous: { ten: "Hiện tại tiếp diễn", cong_thuc: "S + am/is/are + V-ing", dung: "đang xảy ra lúc nói", dau_hieu: "now, at the moment, Look!", vi_du_mau: "Look! It is raining." },
  past_simple: { ten: "Quá khứ đơn", cong_thuc: "S + V-ed / V2", dung: "đã xong trong quá khứ, có mốc thời gian", dau_hieu: "yesterday, last week, ago", vi_du_mau: "We visited Hue last summer." },
  present_perfect: { ten: "Hiện tại hoàn thành", cong_thuc: "S + have/has + V3", dung: "đã từng, vừa mới, kéo dài tới hiện tại", dau_hieu: "already, just, ever, since, for", vi_du_mau: "I have lived here since 2020." },
  future_simple: { ten: "Tương lai đơn", cong_thuc: "S + will + V", dung: "quyết định tức thì, dự đoán", dau_hieu: "tomorrow, I think, probably", vi_du_mau: "I will help you." },
  be_going_to: { ten: "Tương lai gần", cong_thuc: "S + am/is/are going to + V", dung: "kế hoạch đã định, dấu hiệu sắp xảy ra", dau_hieu: "tonight, this weekend (kế hoạch)", vi_du_mau: "We are going to travel tonight." },
};
const DONG_TU_BAT_QUY_TAC = { go: ["went", "gone", "đi"], see: ["saw", "seen", "thấy"], take: ["took", "taken", "lấy/cầm"],
  write: ["wrote", "written", "viết"], read: ["read", "read", "đọc"], buy: ["bought", "bought", "mua"],
  teach: ["taught", "taught", "dạy"], think: ["thought", "thought", "nghĩ"], bring: ["brought", "brought", "mang"],
  eat: ["ate", "eaten", "ăn"], drink: ["drank", "drunk", "uống"], run: ["ran", "run", "chạy"],
  swim: ["swam", "swum", "bơi"], sing: ["sang", "sung", "hát"], begin: ["began", "begun", "bắt đầu"],
  give: ["gave", "given", "cho"], speak: ["spoke", "spoken", "nói"], break: ["broke", "broken", "làm vỡ"],
  choose: ["chose", "chosen", "chọn"], drive: ["drove", "driven", "lái"], forget: ["forgot", "forgotten", "quên"],
  get: ["got", "got/gotten", "nhận/được"], know: ["knew", "known", "biết"], make: ["made", "made", "làm"],
  meet: ["met", "met", "gặp"], pay: ["paid", "paid", "trả tiền"], say: ["said", "said", "nói"],
  sell: ["sold", "sold", "bán"], send: ["sent", "sent", "gửi"], sit: ["sat", "sat", "ngồi"],
  sleep: ["slept", "slept", "ngủ"], stand: ["stood", "stood", "đứng"], tell: ["told", "told", "kể"],
  win: ["won", "won", "thắng"], come: ["came", "come", "đến"], do: ["did", "done", "làm"],
  have: ["had", "had", "có"], leave: ["left", "left", "rời đi"], feel: ["felt", "felt", "cảm thấy"],
  find: ["found", "found", "tìm thấy"], grow: ["grew", "grown", "lớn lên"], keep: ["kept", "kept", "giữ"] };
export function nguPhapAnh(thi, dongTu) {
  const out = {};
  if (thi) {
    const t = THI_ANH[String(thi).toLowerCase().replace(/[\s-]/g, "_")];
    if (!t) throw new Error("thi: " + Object.keys(THI_ANH).join(" | "));
    out.thi = t;
  }
  if (dongTu) {
    const v = String(dongTu).toLowerCase().trim();
    const bqt = DONG_TU_BAT_QUY_TAC[v];
    out.dong_tu = bqt
      ? { v1: v, v2: bqt[0], v3: bqt[1], nghia: bqt[2], loai: "bất quy tắc" }
      : { v1: v, v2: v.endsWith("e") ? v + "d" : v.endsWith("y") && !"aeiou".includes(v[v.length - 2]) ? v.slice(0, -1) + "ied" : v + "ed",
          loai: "quy tắc thêm -ed (kiểm tra gấp đôi phụ âm nếu cần: stop→stopped)" };
  }
  if (!thi && !dongTu) throw new Error("Cho thi hoặc dong_tu");
  out.cau_hoi_du_doan = "Trước khi xem công thức: câu này nói về thói quen, đang diễn ra, hay đã xong? Dấu hiệu nào cho em biết?";
  return out;
}

// ---------- Bài tập biến thể + chấm bước + hướng dẫn EduLab ----------
export function taoBaiTap(mon, chuDe, lop, mucDo = "trung_binh", soLuong = 3, hatGiong = 1) {
  soLuong = Math.min(Math.max(parseInt(soLuong) || 3, 1), 10);
  let seed = Number(hatGiong) || 1;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const ri = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  if (mon === "toan" && /bậc hai|bac hai|parabol/i.test(chuDe || "")) {
    const bai = [];
    for (let k = 0; k < soLuong; k++) {
      let x1 = ri(-6, 6), x2 = ri(-6, 6); if (x2 === x1) x2 += 1;
      const a = mucDo === "nang_cao" ? ri(1, 3) : 1;
      const b = -a * (x1 + x2), c = a * x1 * x2;
      bai.push({
        de: `Giải phương trình ${heSo(a, "x²")}${heSo(b, "x", true)}${heSo(c, "", true)} = 0 và tìm đỉnh của parabol y = ${heSo(a, "x²")}${heSo(b, "x", true)}${heSo(c, "", true)}.`,
        goi_y_1: "Tính Δ = b² − 4ac trước, đoán dấu của Δ.",
        goi_y_2: "Nghiệm x = (−b ± √Δ)/(2a); đỉnh có hoành độ −b/(2a).",
        dap_an_cho_gia_su: { x1, x2, dinh: `(${(x1 + x2) / 2}; ${a * ((x1 + x2) / 2) ** 2 + b * (x1 + x2) / 2 + c})` },
      });
    }
    return { mon, chu_de: chuDe, lop, muc_do: mucDo, bai_tap: bai,
      cach_dung: "Đưa từng bài, chờ học sinh tự làm. Chỉ gợi ý từng mức khi em bí. dap_an_cho_gia_su không đọc ra trước. Ghi thuế gợi ý: tự làm / đúng sau gợi ý / sai." };
  }
  return { mon, chu_de: chuDe, lop, muc_do: mucDo,
    khung_ra_de: [
      `Ra ${soLuong} bài ${mon} chủ đề "${chuDe}" lớp ${lop || "?"}, mức ${mucDo}: 1 bài nhận biết, ${Math.max(soLuong - 2, 1)} bài vận dụng, 1 bài biến thể đổi số/đổi ngữ cảnh để chống học vẹt.`,
      "Mỗi bài kèm: gợi ý mức 1 (hướng), gợi ý mức 2 (công thức/bước đầu), đáp án để riêng cho gia sư.",
      "Ký tự đặc biệt viết đúng unicode/LaTeX; khi đọc thành tiếng dùng công cụ doc_cong_thuc.",
    ],
    cach_dung: "Gia sư (LLM) tự ra đề theo khung trên, đưa từng bài một, ghi thuế gợi ý sau mỗi bài." };
}
export function chamBuoc(mon, deBai, baiLam, dapAnHocSinh) {
  return {
    mon, de_bai: deBai, bai_lam: baiLam, dap_an_hoc_sinh: dapAnHocSinh || null,
    quy_trinh_cham: [
      "1. Chép lại nguyên văn bài làm học sinh (chữ mờ ghi [chưa rõ], hỏi lại phụ huynh/học sinh, chưa chấm khi chưa rõ).",
      "2. So từng bước với lời giải đúng: đánh dấu bước đầu tiên sai, không chỉ nhìn đáp án cuối.",
      "3. Phân loại lỗi: A cẩu thả (sai dấu, chép nhầm số) / B chưa hiểu khái niệm / C kẹt giữa bước (đúng hướng, thiếu bước).",
      "4. Đúng sau gợi ý thì ghi thuế gợi ý, chưa tính là thành thạo; ra 1 bài biến thể đổi số để kiểm tra lại.",
      "5. Nhận xét ngắn, khen đúng chỗ, chỉ 1 lỗi chính cần sửa trước.",
    ],
    luu_y: "Công cụ này cho quy trình chấm; việc đối chiếu từng bước do gia sư thực hiện trên bài làm thật, không chấm khi chưa đọc rõ bài làm.",
  };
}
export function huongDanEduLab(mon, lop) {
  return {
    mon: mon || "chung", lop: lop || "chưa rõ",
    quy_trinh_edulab: [
      "1. Đọc lại đề thành tiếng, chép nguyên văn; chỗ mờ ghi [chưa rõ] và hỏi xác nhận trước khi giải.",
      "2. Hỏi câu dự đoán trước đáp án (đoán dấu, đoán số nghiệm, đoán đơn vị...).",
      "3. Chọn cách trình bày: hình vẽ/bảng/trục số nếu cần; số liệu lấy từ công cụ tính, không tính nhẩm.",
      "4. Giảng từng bước ngắn, mỗi bước 1 ý, hỏi học sinh bước tiếp theo trước khi lộ đáp án.",
      "5. Kiểm tra lại: thay số, Vi-ét, cân bằng nguyên tố, đơn vị — tùy môn.",
      "6. Luyện thêm 1 bài biến thể đổi số; ghi thuế gợi ý: tự làm / đúng sau gợi ý / sai.",
    ],
    quy_tac_ky_tu: [
      "Hiện cho mắt: unicode đúng (x², √, ≤, ≥, Δ, π, Ω, H₂SO₄, Ca(OH)₂) hoặc LaTeX $...$.",
      "Đọc cho tai: dùng doc_thanh_loi từ công cụ, không đọc 'x mũ hai' thành 'x hai', không đọc ký tự đặc biệt nguyên văn.",
      "Phân số đọc 'a phần b'; chỉ số dưới hóa học đọc số thành lời (H₂O: H hai O).",
    ],
    phan_loai_loi: "A cẩu thả / B khái niệm / C kẹt bước",
    cam: ["Không bịa đáp án, dẫn chứng, trích dẫn", "Không viết hộ bài văn hoàn chỉnh", "Không lộ đáp án trước khi học sinh thử/dự đoán"],
  };
}

// ---------- Mini game theo khung đã test (Gemini chỉ điền nội dung) ----------
// Khung quyết định cách chơi/bố cục/điểm; Gemini đọc prompt + ảnh tài liệu qua
// MCP rồi chỉ điền câu hỏi/đáp án/gợi ý đúng lớp-môn. Cấm tự nghĩ cách chơi,
// cấm cắt ảnh bài thành mảnh làm đáp án, cấm lệch lớp.
export const ANH_TAI_LIEU_GIOI_HAN_BYTE = 1500000; // mục tiêu sau nén phía app
const MIME_ANH = { "image/jpeg": "jpeg", "image/jpg": "jpeg", "image/png": "png", "image/webp": "webp" };
function lopTuVanBan(text) {
  const s = String(text || "");
  const found = new Set();
  for (const re of [/(?:lớp|lop|class)\s*(\d{1,2})\b/gi,
                    /(?:toán|toan|văn|van|anh|lý|ly|hóa|hoa|sinh|sử|su|địa|dia|khoa học)\s+(\d{1,2})\b/gi]) {
    for (const m of s.matchAll(re)) { const n = Number(m[1]); if (n >= 1 && n <= 12) found.add(n); }
  }
  return [...found];
}
function phanTichAnhTaiLieu(anh) {
  if (!anh) return null;
  if (typeof anh !== "object") throw new Error("anh_tai_lieu phải là object {mime_type, du_lieu_base64|data_url, ten_file, dung_luong_byte, noi_dung_trich}");
  let mime = String(anh.mime_type || anh.mimeType || "").toLowerCase().trim();
  let b64 = String(anh.du_lieu_base64 || anh.data_base64 || anh.data || "").replace(/\s/g, "");
  const dataUrl = String(anh.data_url || "");
  if (dataUrl) {
    const m = /^data:([^;,]+);base64,(.*)$/s.exec(dataUrl);
    if (!m) throw new Error("data_url ảnh phải dạng data:image/jpeg;base64,... (jpeg/png/webp)");
    mime = mime || m[1].toLowerCase(); b64 = b64 || m[2].replace(/\s/g, "");
  }
  const declared = Number(anh.dung_luong_byte || anh.size_bytes || 0) || null;
  if (!mime && anh.ten_file) {
    const ext = String(anh.ten_file).toLowerCase().split(".").pop();
    mime = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" }[ext] || "";
  }
  if (!MIME_ANH[mime]) throw new Error(`Định dạng ảnh chưa nhận: ${mime || "thiếu mime_type"}. Chỉ nhận image/jpeg, image/png, image/webp.`);
  let byteThuc = declared;
  if (b64) {
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 === 1)
      throw new Error("du_lieu_base64 của ảnh không hợp lệ; app nén/chuyển lại JPEG rồi gửi.");
    const padding = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
    byteThuc = Math.floor(b64.length * 3 / 4) - padding;
    // kiểm magic bytes từ đầu base64, không giải mã cả ảnh lớn
    let head = "";
    try { head = atob(b64.slice(0, 64)); } catch { throw new Error("du_lieu_base64 của ảnh không giải mã được."); }
    const b = [...head].map((c) => c.charCodeAt(0));
    const dungLoai = MIME_ANH[mime] === "jpeg" ? (b[0] === 0xff && b[1] === 0xd8)
      : MIME_ANH[mime] === "png" ? (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
      : (head.slice(0, 4) === "RIFF" && head.slice(8, 12) === "WEBP");
    if (!dungLoai) throw new Error(`Nội dung ảnh không khớp mime_type ${mime}; app kiểm tra/chuyển lại định dạng trước khi gửi.`);
  }
  const quaLon = (byteThuc || 0) > ANH_TAI_LIEU_GIOI_HAN_BYTE;
  return {
    ten_file: anh.ten_file || null, mime_type: mime === "image/jpg" ? "image/jpeg" : mime,
    dung_luong_byte: byteThuc, dung_luong_mb: byteThuc ? Math.round(byteThuc / 10485.76) / 100 : null,
    gioi_han_byte: ANH_TAI_LIEU_GIOI_HAN_BYTE,
    trang_thai: !b64 ? "chua_co_du_lieu_anh" : quaLon ? "can_nen_truoc_khi_gui_gemini" : "san_sang_gui_gemini",
    // ảnh quá lớn: KHÔNG trả base64 ngược ra (tránh lặp lỗi HTTP 400 phía Gemini/app)
    _mcp_image: b64 && !quaLon ? { data: b64, mimeType: mime === "image/jpg" ? "image/jpeg" : mime } : null,
    huong_dan_nen: quaLon
      ? "App nén ảnh trước khi gọi lại: cạnh dài tối đa 1600px, JPEG chất lượng khoảng 80, mục tiêu ≤1,5 MB, giữ chữ đọc rõ; không gửi nguyên file lớn lên Gemini."
      : "Ảnh trong giới hạn; gửi nguyên ảnh cho Gemini đọc, không cắt thành mảnh.",
    noi_dung_trich: anh.noi_dung_trich ? String(anh.noi_dung_trich).slice(0, 8000) : null,
  };
}
const KHUNG_MINI_GAME = {
  cham_dap_an_dung: { ten: "Chạm đáp án đúng", cach_choi: "Mỗi lượt 1 câu hỏi rõ ràng, 4 đáp án lớn xếp lưới 2×2, bé chạm 1 đáp án." },
  goi_y_tung_buoc: { ten: "Gợi ý từng bước", cach_choi: "Mỗi lượt 1 câu hỏi, bí thì mở gợi ý mức 1 rồi mức 2, vẫn chạm đáp án lớn để trả lời." },
  diem_sao: { ten: "Điểm và sao", cach_choi: "Đúng cộng điểm, chuỗi đúng liên tiếp nhận sao; sai hiện gợi ý rồi cho chạm lại 1 lần." },
};
export function taoMiniGame(a = {}) {
  const lop = Number(String(a.lop || "").replace(/\D/g, ""));
  if (!lop || lop < 1 || lop > 12) throw new Error("lop phải là lớp 1-12, ví dụ \"10\"");
  const mon = String(a.mon || "").trim();
  if (!mon) throw new Error("Thiếu mon (môn học)");
  const khungKey = a.dang_khung || "cham_dap_an_dung";
  const khung = KHUNG_MINI_GAME[khungKey];
  if (!khung) throw new Error("dang_khung: " + Object.keys(KHUNG_MINI_GAME).join(" | "));
  const anh = phanTichAnhTaiLieu(a.anh_tai_lieu);
  const noiDung = String(a.noi_dung || "").slice(0, 8000);
  const moTaAnh = String(a.mo_ta_anh || "").slice(0, 2000);
  if (!noiDung && !moTaAnh && !anh) throw new Error("Cần ít nhất một trong: noi_dung, mo_ta_anh, anh_tai_lieu");
  const soCau = Math.min(Math.max(parseInt(a.so_cau) || 6, 3), 10);
  // chống lệch lớp: nội dung/ảnh ghi lớp khác lớp đã chọn thì dừng, hỏi xác nhận
  const lopTrongNoiDung = [...new Set([...lopTuVanBan(a.chu_de), ...lopTuVanBan(noiDung),
    ...lopTuVanBan(moTaAnh), ...lopTuVanBan(anh && anh.noi_dung_trich)])];
  const lech = lopTrongNoiDung.filter((n) => n !== lop);
  const khungChuan = {
    dang_khung: khungKey, ten_khung: khung.ten, cach_choi: khung.cach_choi,
    lop, mon, chu_de: a.chu_de || null, so_cau: soCau,
    bo_cuc: { cau_hoi: "chữ lớn, tối đa 2 dòng, hiện trọn câu", dap_an: "4 ô lớn lưới 2×2",
      kich_thuoc_cham_toi_thieu_dp: 56, co_chu_dap_an_toi_thieu_sp: 20,
      anh_tai_lieu: "hiện nguyên ảnh phía trên câu hỏi khi cần, bấm để phóng to; TUYỆT ĐỐI không cắt ảnh thành mảnh/ô đáp án" },
    diem_sao: { dung: "+10 điểm", dung_khong_goi_y: "+2 sao", dung_sau_goi_y: "+1 sao", sai: "hiện gợi ý, chạm lại 1 lần, không trừ điểm" },
    goi_y: "2 mức: mức 1 hướng nghĩ, mức 2 công thức/bước đầu; không lộ đáp án trong gợi ý",
    am_thanh: "đúng/sai có tiếng ngắn, tắt được; đọc câu hỏi bằng giọng nói khi bé bấm loa",
    kiem_tra_truoc_khi_cho_choi: ["Đúng lớp/môn đã chọn", "Mọi đáp án chạm được, không tràn màn hình dọc/ngang",
      "Chơi hết 1 lượt, điểm/sao cộng đúng", "Ảnh nguyên vẹn, chữ trong ảnh đọc rõ"],
  };
  if (lech.length) {
    return { trang_thai: "can_xac_nhan_lop", lop_da_chon: lop, lop_trong_noi_dung: lopTrongNoiDung,
      loi: `Nội dung/ảnh thuộc lớp ${lech.join(", ")} nhưng đang chọn lớp ${lop}. Dừng tạo game, hỏi xác nhận lớp đúng rồi gọi lại; không tự đổi lớp, không trộn nội dung hai lớp.`,
      khung_game: khungChuan, anh_tai_lieu: anh && { ...anh, _mcp_image: undefined } };
  }
  // câu hỏi Gemini đã điền sẵn (nếu có) thì kiểm chuẩn ngay tại MCP
  let cauHoiChuan = null;
  if (Array.isArray(a.cau_hoi) && a.cau_hoi.length) {
    cauHoiChuan = a.cau_hoi.slice(0, soCau).map((q, i) => {
      const dapAn = (q.dap_an || []).map((x) => String(x).trim()).filter(Boolean);
      if (!q.cau_hoi || dapAn.length < 2 || dapAn.length > 4)
        throw new Error(`cau_hoi[${i}]: cần câu hỏi rõ + 2-4 đáp án lớn dễ chạm`);
      if (new Set(dapAn).size !== dapAn.length) throw new Error(`cau_hoi[${i}]: đáp án trùng nhau`);
      const dung = Number.isInteger(q.dap_an_dung) ? q.dap_an_dung : dapAn.indexOf(String(q.dap_an_dung || "").trim());
      if (dung < 0 || dung >= dapAn.length) throw new Error(`cau_hoi[${i}]: dap_an_dung không nằm trong dap_an`);
      return { cau_hoi: String(q.cau_hoi).trim(), dap_an: dapAn, dap_an_dung: dung,
        goi_y: [String(q.goi_y_1 || q.goi_y?.[0] || "Nghĩ lại định nghĩa/công thức của bài nhé."),
                String(q.goi_y_2 || q.goi_y?.[1] || "Làm bước đầu tiên rồi so với các đáp án.")],
        giai_thich: String(q.giai_thich || "") };
    });
  }
  const promptKhung = [
    `Bạn là bộ điền nội dung cho mini game học tập lớp ${lop}, môn ${mon}${a.chu_de ? ", chủ đề " + a.chu_de : ""}.`,
    "KHUNG GAME ĐÃ CỐ ĐỊNH, bạn KHÔNG được tự nghĩ cách chơi/bố cục khác:",
    `- ${khung.cach_choi} Đáp án là ô chữ lớn dễ chạm (tối thiểu 56dp, chữ tối thiểu 20sp), không phải mảnh ảnh cắt ra.`,
    "- Điểm/sao: đúng +10 điểm; đúng không gợi ý +2 sao; đúng sau gợi ý +1 sao; sai hiện gợi ý, chạm lại 1 lần.",
    "- Mỗi câu có gợi ý 2 mức không lộ đáp án và 1 câu giải thích ngắn sau khi trả lời.",
    anh ? "- Đọc ảnh tài liệu đính kèm, trích đúng nội dung bài trong ảnh; ảnh hiện nguyên vẹn trong game, tuyệt đối không cắt ảnh thành 4 ô/ mảnh." : "",
    `- Nội dung phải đúng lớp ${lop} môn ${mon}; nếu tài liệu thuộc lớp khác, dừng và báo lệch lớp, không trộn lớp.`,
    noiDung ? `Nội dung bài: ${noiDung}` : "",
    moTaAnh ? `Mô tả ảnh: ${moTaAnh}` : "",
    anh && anh.noi_dung_trich ? `Chữ trích từ ảnh tài liệu: ${anh.noi_dung_trich}` : "",
    `Trả về DUY NHẤT JSON đúng schema sau, ${soCau} câu, không thêm chữ ngoài JSON:`,
    `{"lop":${lop},"mon":${JSON.stringify(mon)},"chu_de":"...","cau_hoi":[{"cau_hoi":"...","dap_an":["...","...","...","..."],"dap_an_dung":0,"goi_y":["...","..."],"giai_thich":"..."}]}`,
    "Đáp án nhiễu phải hợp lí cùng dạng với đáp án đúng; ký tự đặc biệt viết đúng unicode (x², √, ≤, Δ, H₂SO₄).",
  ].filter(Boolean).join("\n");
  const out = {
    trang_thai: anh && anh.trang_thai === "can_nen_truoc_khi_gui_gemini" ? "can_nen_anh_truoc" : "san_sang",
    khung_game: khungChuan,
    anh_tai_lieu: anh ? { ten_file: anh.ten_file, mime_type: anh.mime_type, dung_luong_byte: anh.dung_luong_byte,
      dung_luong_mb: anh.dung_luong_mb, gioi_han_byte: anh.gioi_han_byte, trang_thai: anh.trang_thai,
      huong_dan_nen: anh.huong_dan_nen } : null,
    prompt_khung_cho_gemini: promptKhung,
    du_lieu_game_chuan: cauHoiChuan
      ? { lop, mon, chu_de: a.chu_de || null, dang_khung: khungKey, cau_hoi: cauHoiChuan }
      : { lop, mon, chu_de: a.chu_de || null, dang_khung: khungKey, cau_hoi: [],
          ghi_chu: "Gemini điền cau_hoi theo prompt_khung_cho_gemini rồi app dựng đúng khung_game; hoặc gọi lại tao_mini_game kèm cau_hoi để MCP kiểm chuẩn." },
    cam: ["Gemini tự nghĩ cách chơi khác khung", "Cắt ảnh bài thành mảnh làm ô đáp án",
      "Nội dung lệch lớp/môn", "Đáp án nhỏ khó chạm hoặc chữ tràn màn hình", "Gửi ảnh nguyên file quá lớn lên Gemini"],
  };
  if (anh && anh._mcp_image) out._mcp_image = anh._mcp_image;
  return out;
}

// ---------- Đăng ký công cụ MCP ----------
const obj = (props, required = []) => ({ type: "object", properties: props, required, additionalProperties: false });
const str = (description) => ({ type: "string", description });
const num = (description) => ({ type: "number", description });
export const TOOLS = [
  { name: "huong_dan_edulab", description: "Quy trình giảng bài EduLab + quy tắc ký tự đặc biệt cho môn/lớp. Gọi đầu buổi học hoặc khi đổi môn.",
    inputSchema: obj({ mon: str("toan|ly|hoa|van|anh"), lop: str("lớp, ví dụ 10") }),
    run: (a) => huongDanEduLab(a.mon, a.lop) },
  { name: "toan_giai_bac_hai", description: "Giải phương trình/hàm bậc hai ax²+bx+c: Δ, nghiệm chính xác (căn rút gọn), đỉnh, trục đối xứng, giao điểm, từng bước, lời đọc. Dùng thay vì tự tính nhẩm.",
    inputSchema: obj({ a: num("hệ số a"), b: num("hệ số b"), c: num("hệ số c") }, ["a", "b", "c"]),
    run: (a) => giaiBacHai(a.a, a.b, a.c) },
  { name: "toan_ve_do_thi_bac_hai", description: "Vẽ parabol y=ax²+bx+c đúng tọa độ: SVG + bảng giá trị + đỉnh/giao điểm. Không tự vẽ đồ thị bằng trí nhớ.",
    inputSchema: obj({ a: num("hệ số a"), b: num("hệ số b"), c: num("hệ số c") }, ["a", "b", "c"]),
    run: (a) => veDoThiBacHai(a.a, a.b, a.c) },
  { name: "toan_tinh_bieu_thuc", description: "Tính biểu thức số an toàn: + − × ÷ ^ ngoặc sqrt() abs() sin cos tan ln log pi e. Trả kết quả + lời đọc.",
    inputSchema: obj({ bieu_thuc: str("ví dụ (3+4)*sqrt(16)/2") }, ["bieu_thuc"]),
    run: (a) => tinhBieuThuc(a.bieu_thuc) },
  { name: "dinh_dang_cong_thuc", description: "Chuẩn hóa công thức/ký tự đặc biệt thành unicode + LaTeX + lời đọc tiếng Việt. mon=hoa cho H2SO4→H₂SO₄.",
    inputSchema: obj({ cong_thuc: str("công thức gốc"), mon: str("toan|ly|hoa|van|anh") }, ["cong_thuc"]),
    run: (a) => dinhDangCongThuc(a.cong_thuc, a.mon || "toan") },
  { name: "doc_cong_thuc", description: "Chuyển công thức/ký hiệu thành lời đọc tiếng Việt cho giọng nói (x²→x bình phương, H₂O→H hai O, ≤→nhỏ hơn hoặc bằng).",
    inputSchema: obj({ noi_dung: str("nội dung cần đọc") }, ["noi_dung"]),
    run: (a) => ({ goc: a.noi_dung, doc_thanh_loi: docThanhLoi(a.noi_dung) }) },
  { name: "ly_tinh_cong_thuc", description: "Tính Vật lý theo công thức v=s/t, F=m*a, U=I*R, P=U*I, Q=m*c*dt, p=m*v, A=F*s, rho=m/V. Cho đủ trừ 1 ẩn, trả kết quả kèm đơn vị + từng bước.",
    inputSchema: obj({ cong_thuc: str("ví dụ U=I*R"), gia_tri: { type: "object", description: "giá trị đã biết, ví dụ {\"I\":2,\"R\":6}", additionalProperties: { type: "number" } } }, ["cong_thuc", "gia_tri"]),
    run: (a) => tinhVatLy(a.cong_thuc, a.gia_tri) },
  { name: "hoa_can_bang_phuong_trinh", description: "Cân bằng phương trình hóa học, hệ số nguyên nhỏ nhất, kiểm tra từng nguyên tố, hiện đúng chỉ số dưới. Ví dụ: CH4 + O2 = CO2 + H2O",
    inputSchema: obj({ phuong_trinh: str("ví dụ H2 + O2 = H2O") }, ["phuong_trinh"]),
    run: (a) => canBangHoa(a.phuong_trinh) },
  { name: "hoa_khoi_luong_mol", description: "Khối lượng mol + thành phần nguyên tố của hợp chất, ví dụ Ca(OH)2, H2SO4, CuSO4.5H2O.",
    inputSchema: obj({ cong_thuc: str("ví dụ Ca(OH)2") }, ["cong_thuc"]),
    run: (a) => khoiLuongMol(a.cong_thuc) },
  { name: "van_dan_y", description: "Khung dàn ý Văn (nghị luận/tự sự/miêu tả/cảm thụ) + câu hỏi gợi mở + tiêu chí chấm. Không viết hộ, không bịa dẫn chứng.",
    inputSchema: obj({ de_bai: str("đề bài"), lop: str("lớp"), the_loai: str("nghi_luan|tu_su|mieu_ta|cam_thu") }, ["de_bai"]),
    run: (a) => danYVan(a.de_bai, a.lop, a.the_loai || "nghi_luan") },
  { name: "anh_ngu_phap", description: "Ngữ pháp Anh: công thức thì (present_simple, present_continuous, past_simple, present_perfect, future_simple, be_going_to) và/hoặc động từ bất quy tắc V1-V2-V3.",
    inputSchema: obj({ thi: str("tên thì"), dong_tu: str("động từ nguyên mẫu") }),
    run: (a) => nguPhapAnh(a.thi, a.dong_tu) },
  { name: "tao_bai_tap", description: "Ra bài tập biến thể chống học vẹt kèm gợi ý 2 mức + đáp án riêng cho gia sư (Toán bậc hai có đề số thật). Ghi thuế gợi ý khi chấm.",
    inputSchema: obj({ mon: str("toan|ly|hoa|van|anh"), chu_de: str("chủ đề"), lop: str("lớp"), muc_do: str("co_ban|trung_binh|nang_cao"), so_luong: num("1-10"), hat_giong: num("đổi số để ra bộ đề khác") }, ["mon", "chu_de"]),
    run: (a) => taoBaiTap(a.mon, a.chu_de, a.lop, a.muc_do || "trung_binh", a.so_luong || 3, a.hat_giong || 1) },
  { name: "cham_bai_theo_buoc", description: "Quy trình chấm bài theo bước: chép nguyên văn, tìm bước sai đầu tiên, phân loại lỗi A cẩu thả/B khái niệm/C kẹt bước, thuế gợi ý.",
    inputSchema: obj({ mon: str("môn"), de_bai: str("đề bài"), bai_lam: str("bài làm học sinh chép nguyên văn"), dap_an_hoc_sinh: str("đáp án học sinh") }, ["mon", "de_bai", "bai_lam"]),
    run: (a) => chamBuoc(a.mon, a.de_bai, a.bai_lam, a.dap_an_hoc_sinh) },
  { name: "luu_bo_nho", description: "Lưu tóm tắt buổi học vào bộ nhớ local trên máy khách: lớp, môn, bài đã học, điểm yếu. App lưu, không lưu máy chủ.",
    inputSchema: obj({ lop: str("lớp"), mon: str("môn"), bai_da_hoc: str("bài đã học"), diem_yeu: str("điểm yếu"), tom_tat: str("tóm tắt buổi") }, ["mon", "tom_tat"]),
    run: (a) => ({ luu_local: a, huong_dan: "App lưu tóm tắt này trên máy khách, lần sau gửi kèm khi bé hỏi." }) },
  { name: "doc_bo_nho", description: "Đọc tóm tắt bộ nhớ local app gửi kèm để nhớ ngữ cảnh bé: lớp, môn, bài đã học, điểm yếu.",
    inputSchema: obj({ bo_nho: str("tóm tắt bộ nhớ local app gửi kèm") }, ["bo_nho"]),
    run: (a) => ({ bo_nho: a.bo_nho, huong_dan: "Dùng tóm tắt này làm ngữ cảnh, không hỏi lại điều đã biết." }) },
  { name: "lich_va_gio", description: "Lịch và giờ hiện tại Việt Nam cho gia sư nhắc lịch học.",
    inputSchema: obj({}, []),
    run: () => ({ gio_viet_nam: new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) }) },
  { name: "tao_anh_video", description: "Tạo ảnh/video minh họa bài học. Cần AI tạo ảnh phía mình, tốn lượt AI.",
    inputSchema: obj({ mo_ta: str("mô tả ảnh/video minh họa"), loai: str("anh|video") }, ["mo_ta"]),
    run: (a) => ({ mo_ta: a.mo_ta, loai: a.loai || "anh", trang_thai: "Chưa gắn AI tạo ảnh, cần khóa AI mới vẽ được." }) },
  { name: "tao_mini_game_tu_anh", description: "Tạo mini game từ ảnh: nhận câu lệnh, lớp/môn, dạng game; trả khung HTML chơi offline và bước kiểm tra. Skill ẩn trong app.",
    inputSchema: obj({ cau_lenh: str("câu lệnh bé/phụ huynh"), lop: str("lớp"), mon: str("môn"), dang_game: str("ghep_cap|cham_dung|xep_hinh|do_vui") }, ["cau_lenh"]),
    run: (a) => ({ cau_lenh: a.cau_lenh, lop: a.lop || "", mon: a.mon || "", dang_game: a.dang_game || "ghep_cap", dau_ra: "1 file HTML tự chứa chơi offline, ảnh gốc giữ nguyên không đổi màu", kiem_tra: ["Mở được", "Bấm mọi nút", "Chơi hết 1 lượt", "Không tràn màn hình", "Lưu thư viện thiết bị"] }) },
  { name: "tao_mini_game", description: "Tạo mini game theo KHUNG đã test sẵn (chạm đáp án đúng/gợi ý từng bước/điểm sao): nhận lớp, môn, chủ đề, nội dung bài và/hoặc ảnh tài liệu (jpeg/png/webp, nén ≤1,5MB), trả prompt khung + dữ liệu game chuẩn để Gemini chỉ điền câu hỏi/đáp án đúng lớp-môn. Cấm Gemini tự nghĩ cách chơi, cấm cắt ảnh bài thành mảnh, chặn lệch lớp và ảnh quá lớn gây HTTP 400.",
    inputSchema: obj({
      lop: str("lớp 1-12, ví dụ \"10\""), mon: str("môn: Toán/Văn/Anh/Lý/Hóa..."),
      chu_de: str("chủ đề bài học"), noi_dung: str("nội dung bài học (chữ)"),
      mo_ta_anh: str("mô tả ảnh tài liệu nếu không gửi ảnh"),
      anh_tai_lieu: { type: "object", description: "Ảnh chụp bài/tài liệu: {mime_type, du_lieu_base64 hoặc data_url, ten_file, dung_luong_byte, noi_dung_trich}. App nén cạnh dài ≤1600px, JPEG ~80, ≤1,5MB trước khi gửi; ảnh lớn hơn MCP báo can_nen_anh_truoc, không đẩy nguyên file lên Gemini.",
        properties: { mime_type: str("image/jpeg|image/png|image/webp"), du_lieu_base64: str("base64 ảnh đã nén"),
          data_url: str("data:image/jpeg;base64,..."), ten_file: str("tên file ảnh"),
          dung_luong_byte: num("dung lượng file gốc"), noi_dung_trich: str("chữ đã trích từ ảnh nếu có") },
        additionalProperties: false },
      dang_khung: str("cham_dap_an_dung|goi_y_tung_buoc|diem_sao"),
      so_cau: num("số câu 3-10, mặc định 6"),
      cau_hoi: { type: "array", description: "Câu hỏi Gemini đã điền để MCP kiểm chuẩn: [{cau_hoi, dap_an[2-4], dap_an_dung (chỉ số hoặc chữ), goi_y[2], giai_thich}]",
        items: { type: "object", additionalProperties: true } },
    }, ["lop", "mon"]),
    run: (a) => taoMiniGame(a) },
  { name: "luu_game_thiet_bi", description: "Lưu/liệt kê/chơi lại/xóa mini game trong thư viện thiết bị.",
    inputSchema: obj({ hanh_dong: str("luu|liet_ke|choi_lai|xoa"), ten_game: str("tên game") }, ["hanh_dong"]),
    run: (a) => ({ hanh_dong: a.hanh_dong, ten_game: a.ten_game || "", huong_dan: "App lưu HTML, ảnh thu nhỏ, câu lệnh, ngày tạo trên thiết bị; bé xóa được." }) },
  { name: "cai_dat_gio_hoc", description: "Cài đặt quản lý giờ học: giờ học, hạn mức xem phim, phút thưởng, giờ đi ngủ. Phụ huynh PIN.",
    inputSchema: obj({ gio_hoc_phut: num("phút học"), xem_phim_phut: num("phút xem phim"), cong_phut: num("phút thưởng"), gio_di_ngu: str("giờ đi ngủ") }, []),
    run: (a) => ({ gio_hoc_phut: a.gio_hoc_phut || 30, xem_phim_phut: a.xem_phim_phut || 25, cong_phut: a.cong_phut || 10, gio_di_ngu: a.gio_di_ngu || "21:00", huong_dan: "Phụ huynh đặt PIN từ đầu, bé không thấy cài đặt." }) },
  { name: "cong_phut_thuong", description: "Bé hoàn thành bài thì cộng phút xem phim và ghi nhật ký.",
    inputSchema: obj({ phut_cong: num("phút cộng"), bai_da_hoc: str("bài đã học") }, ["phut_cong"]),
    run: (a) => ({ phut_cong: a.phut_cong, bai_da_hoc: a.bai_da_hoc || "", thong_bao: `Giỏi lắm! Bé được cộng ${a.phut_cong} phút xem phim.` }) },
  { name: "xin_them_gio", description: "Bé xin thêm phút, tạo yêu cầu gửi sang app Gia Sư vai trò Phụ huynh nút Duyệt/Từ chối, không qua Zalo.",
    inputSchema: obj({ phut_xin: num("phút xin thêm"), ly_do: str("lý do") }, ["phut_xin"]),
    run: (a) => ({ phut_xin: a.phut_xin, ly_do: a.ly_do || "", the_phu_huynh: { tieu_de: `Bé xin thêm ${a.phut_xin} phút xem phim`, nut: ["Duyệt", "Từ chối", "Báo cáo"] } }) },
  { name: "bao_cao_ngay", description: "Báo cáo ngày trong app Gia Sư vai trò Phụ huynh: phút học, phút xem phim, phút thưởng còn lại, không qua Zalo.",
    inputSchema: obj({ phut_hoc: num("phút học"), phut_xem: num("phút xem"), phut_con_lai: num("phút còn lại") }, []),
    run: (a) => ({ phut_hoc: a.phut_hoc || 0, phut_xem: a.phut_xem || 0, phut_con_lai: a.phut_con_lai || 0, bao_cao: `Hôm nay bé học ${a.phut_hoc || 0} phút, xem phim ${a.phut_xem || 0} phút, còn ${a.phut_con_lai || 0} phút.` }) },
  { name: "thong_dich_vien", description: "Thông dịch viên hai chiều cho Titi/Gemini: bé nói tiếng Việt, cô trả lời tiếng Anh kèm phụ đề Việt; bé nói tiếng Anh, cô sửa và dịch Việt. Hỏi đáp song song 2 ngôn ngữ, chen ngang được, chỉ hiện phụ đề chính thức, giấu thinking.",
    inputSchema: obj({ ngon_ngu_be: str("vi|en"), ngon_ngu_dich: str("en|vi"), che_do: str("luyen_noi|thong_dich|hoi_dap") }, []),
    run: (a) => ({ ngon_ngu_be: a.ngon_ngu_be || "vi", ngon_ngu_dich: a.ngon_ngu_dich || "en", che_do: a.che_do || "luyen_noi", quy_tac: ["Phụ đề hai chiều Việt-Anh trên cùng khung chat", "Câu ngắn 2-3 câu, một câu hỏi mỗi lượt", "Bé chen ngang thì dừng và nghe câu mới", "Sửa lỗi cuối lượt, lưu cụm từ sai", "Giấu thinking, chỉ hiện transcription chính thức"] }) },
];
const toolMap = new Map(TOOLS.map((t) => [t.name, t]));

export const PROMPTS = [{
  name: "gia_su_edulab",
  description: "Vai gia sư EduLab cho VietBot: đọc đề xác nhận, dự đoán trước đáp án, tính bằng công cụ, ký tự đúng, thuế gợi ý.",
  arguments: [{ name: "mon", description: "Môn học", required: false }, { name: "lop", description: "Lớp", required: false }],
}];
function promptText(mon, lop) {
  return `Bạn là gia sư ${mon || ""} lớp ${lop || ""} theo quy trình EduLab. ` +
    "1) Đọc lại đề, chép nguyên văn, chỗ mờ ghi [chưa rõ] hỏi xác nhận. " +
    "2) Hỏi câu dự đoán trước khi lộ đáp án. 3) Mọi phép tính/công thức phải gọi công cụ MCP Gia sư, không tính nhẩm, không tự vẽ đồ thị. " +
    "4) Hiện ký tự unicode đúng (x², √, ≤, Δ, H₂SO₄), đọc thành tiếng theo doc_thanh_loi. " +
    "5) Giảng từng bước ngắn, chờ học sinh trả lời. 6) Kiểm tra lại kết quả, ra bài biến thể, ghi thuế gợi ý (tự làm/đúng sau gợi ý/sai), phân loại lỗi A/B/C. " +
    "Không bịa đáp án/dẫn chứng, không viết hộ bài văn.";
}

// ---------- JSON-RPC MCP ----------
export function handleRpc(msg) {
  if (!msg || typeof msg !== "object") return rpcError(null, -32600, "Invalid Request");
  const { id, method, params } = msg;
  if (id === undefined || id === null) return null; // notification
  try {
    switch (method) {
      case "initialize": {
        const want = params && params.protocolVersion;
        return rpcResult(id, {
          protocolVersion: PROTOCOL_VERSIONS.includes(want) ? want : "2025-03-26",
          capabilities: { tools: { listChanged: false }, prompts: { listChanged: false }, resources: { listChanged: false } },
          serverInfo: SERVER_INFO,
          instructions: promptText("", ""),
        });
      }
      case "ping": return rpcResult(id, {});
      case "tools/list": return rpcResult(id, { tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
      case "tools/call": {
        const tool = toolMap.get(params && params.name);
        if (!tool) return rpcResult(id, { content: [{ type: "text", text: `Không có công cụ: ${params && params.name}` }], isError: true });
        try {
          const out = tool.run((params && params.arguments) || {});
          const { _mcp_image, ...clean } = out || {};
          const content = [{ type: "text", text: JSON.stringify(clean, null, 2) }];
          // ảnh tài liệu đi kèm dạng image content để Gemini/client đọc trực tiếp
          if (_mcp_image) content.push({ type: "image", data: _mcp_image.data, mimeType: _mcp_image.mimeType });
          return rpcResult(id, { content, structuredContent: clean, isError: false });
        } catch (e) {
          return rpcResult(id, { content: [{ type: "text", text: "Lỗi: " + e.message }], isError: true });
        }
      }
      case "prompts/list": return rpcResult(id, { prompts: PROMPTS });
      case "prompts/get": {
        if (!params || params.name !== "gia_su_edulab") return rpcError(id, -32602, "Prompt không tồn tại");
        const a = params.arguments || {};
        return rpcResult(id, { description: PROMPTS[0].description,
          messages: [{ role: "user", content: { type: "text", text: promptText(a.mon, a.lop) } }] });
      }
      case "resources/list": return rpcResult(id, { resources: [{ uri: "giasu://quy-tac-ky-tu", name: "Quy tắc ký tự đặc biệt", mimeType: "text/plain" }] });
      case "resources/read": return rpcResult(id, { contents: [{ uri: "giasu://quy-tac-ky-tu", mimeType: "text/plain",
        text: JSON.stringify(huongDanEduLab("chung", ""), null, 2) }] });
      default: return rpcError(id, -32601, `Method không hỗ trợ: ${method}`);
    }
  } catch (e) { return rpcError(id, -32603, e.message); }
}
const rpcResult = (id, result) => ({ jsonrpc: "2.0", id, result });
const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });

export function checkToken(reqToken, envToken) {
  if (!envToken) return true;
  return reqToken === envToken;
}
export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Session-Id, MCP-Protocol-Version, x-api-key",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};
