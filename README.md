# Gia Sư MCP cho VietBot

MCP server riêng cho gia sư: Toán / Lý / Hóa / Văn / Anh, giữ đúng ký tự đặc
biệt và công thức (x², √, ≤, Δ, π, Ω, H₂SO₄, Ca(OH)₂), kèm bản đọc thành lời
tiếng Việt cho giọng nói. Quy trình EduLab: đọc đề xác nhận → dự đoán trước
đáp án → tính bằng công cụ (không tính nhẩm) → từng bước → kiểm tra lại →
bài biến thể → thuế gợi ý, lỗi A/B/C.

Không khóa API, không gọi LLM: LLM của VietBot gọi công cụ này để lấy số
liệu/định dạng đúng rồi giảng. Không dùng khóa Gemini cũ (401), không khóa lộ.

## Hub cho bản web (29/12/2026, Cloudflare hanhcygnus@gmail.com)
- Worker riêng `gia-su-mcp-web`, bản sao đủ 25 công cụ, endpoint MCP HTTP chuẩn:
  `https://gia-su-mcp-web.cygnus-gia-su.workers.dev/mcp` (POST JSON-RPC
  initialize/tools/list/tools/call, CORS cho web, trần body 2,5MB, quota lượt/ngày).
  Công cụ không giữ secret/không gọi LLM nên web gọi thẳng, không key thô phía khách.
- Hub VietBot cũ `gia-su-mcp.cygnus-gia-su.workers.dev` giữ nguyên, không đụng.
- Role Thầy Toto/Titi: xem `ROLE-TOTO-TITI-WEB.md`.

## Công cụ (25)

| Công cụ | Việc |
|---|---|
| `huong_dan_edulab` | Quy trình giảng + quy tắc ký tự theo môn/lớp |
| `toan_giai_bac_hai` | Δ, nghiệm chính xác, đỉnh I, trục đối xứng, giao điểm, từng bước |
| `toan_ve_do_thi_bac_hai` | SVG parabol đúng tọa độ + bảng giá trị |
| `toan_tinh_bieu_thuc` | Tính biểu thức an toàn, không eval |
| `dinh_dang_cong_thuc` | Unicode + LaTeX + lời đọc |
| `doc_cong_thuc` | Công thức → lời đọc tiếng Việt cho TTS |
| `ly_tinh_cong_thuc` | v=s/t, F=m*a, U=I*R, P=U*I, Q=m*c*Δt, p=m*v, A=F*s, ρ=m/V |
| `hoa_can_bang_phuong_trinh` | Cân bằng hệ số nguyên, kiểm tra từng nguyên tố |
| `hoa_khoi_luong_mol` | Khối lượng mol, thành phần |
| `van_dan_y` | Khung dàn ý + gợi mở, không viết hộ/bịa dẫn chứng |
| `anh_ngu_phap` | Công thức thì + động từ bất quy tắc V1-V2-V3 |
| `tao_bai_tap` | Bài biến thể chống học vẹt, gợi ý 2 mức, đáp án riêng |
| `cham_bai_theo_buoc` | Chấm theo bước, lỗi A/B/C, thuế gợi ý |
| `luu_bo_nho` | Lưu tóm tắt học tập local trên máy khách |
| `doc_bo_nho` | Đọc tóm tắt học tập đã lưu |
| `lich_va_gio` | Lịch và giờ Việt Nam |
| `tao_anh_video` | Chưa gắn AI tạo ảnh/video thật, chỉ gợi ý ý tưởng/prompt |
| `tao_mini_game` | Mini game theo KHUNG đã test (chạm đáp án đúng/gợi ý từng bước/điểm sao): nhận lớp, môn, chủ đề, nội dung + ảnh tài liệu (jpeg/png/webp, nén ≤1,5MB, cạnh dài ≤1600px), trả prompt khung + dữ liệu game chuẩn cho Gemini chỉ điền câu hỏi/đáp án đúng lớp-môn; chặn lệch lớp, cấm cắt ảnh bài thành mảnh, ảnh quá lớn báo nén trước thay vì lỗi HTTP 400 |
| `tao_mini_game_tu_anh` | Khung mini game từ ảnh, HTML offline |
| `luu_game_thiet_bi` | Thư viện mini game trên thiết bị |
| `cai_dat_gio_hoc` / `cong_phut_thuong` / `xin_them_gio` / `bao_cao_ngay` | Quản lý giờ học, phút thưởng, xin thêm giờ, báo cáo ngày (phụ huynh trong app) |
| `thong_dich_vien` | Thông dịch hai chiều Việt-Anh cho Titi/Gemini, phụ đề chính thức, giấu thinking |

Prompt sẵn: `gia_su_edulab`. Resource: `giasu://quy-tac-ky-tu`.

## Đường websocket (VietBot chỉ, 26/12/2026) — khuyên dùng

VietBot không có ô gắn MCP ngoài; thay vào đó MCP tự nối ra ngoài tới
**Địa chỉ kết nối của Agent** (`wss://vietbot.vn/mcp/?token=...`) ở màn
MCP của agent trên web.vietbot.vn. Bản client: `src/vietbot-ws.mjs`
(Node ≥ 22, không thư viện ngoài), tự reconnect backoff 1s→60s + jitter,
heartbeat ping 30s, log không lộ token.

Chạy thật (máy phải mở 24/7 khi muốn bot dùng công cụ — Surface/máy chủ
nhỏ/VPS; tắt máy là bot mất công cụ Gia sư):

```bash
# Chị tự copy địa chỉ ở mục "Địa chỉ kết nối của Agent" rồi đặt biến môi
# trường ngay trên máy chạy. TUYỆT ĐỐI không dán token vào chat/repo/log.
VIETBOT_MCP_WS_URL='wss://...' node src/vietbot-ws.mjs
```

Sau khi nối, kiểm tra: hỏi bot "Giải x² − 2x − 3 = 0, đỉnh ở đâu" — bot
phải gọi `toan_giai_bac_hai`, trả nghiệm −1 và 3, đỉnh I(1; −4).
Đã test bằng mock websocket server cục bộ 26/12/2026: 8/8 đạt
(initialize, tools/list đủ 13, tools/call bậc hai đúng, ping, heartbeat,
log sạch token, reconnect, sau reconnect vẫn đủ 13). Chưa nối VietBot
thật vì chưa có token/máy chạy 24/7.

## Địa chỉ gắn vào VietBot Manager (đường HTTP/SSE dự phòng)

Sau khi triển khai (mục dưới), địa chỉ có dạng:

- Streamable HTTP (ưu tiên): `https://<ten-mien>/mcp?token=<MCP_TOKEN>`
- SSE cũ (nếu Manager chỉ nhận SSE): `https://<ten-mien>/sse?token=<MCP_TOKEN>`

Cách gắn: VietBot Manager → Agent "Em gái miền Tây" → mục MCP / Công cụ →
Thêm máy chủ MCP → dán địa chỉ trên → lưu → bật các công cụ Gia sư cho agent.
Nếu Manager hỏi header thay vì token trong URL: `Authorization: Bearer <MCP_TOKEN>`.
Kiểm tra: hỏi bot "Giải x² − 2x − 3 = 0, đỉnh ở đâu" — bot phải gọi
`toan_giai_bac_hai`, trả nghiệm −1 và 3, đỉnh I(1; −4).

## Triển khai miễn phí

Chưa có tài khoản triển khai nào được kết nối trong Muse (Cloudflare /
Vercel / Manufact đều `not_connected`), nên chưa có địa chỉ công khai.
Chọn 1 đường, đều miễn phí:

1. **Cloudflare Workers (khuyên dùng, có cả /mcp và /sse):** kết nối
   Cloudflare trong Muse rồi triển khai thư mục này (`wrangler.toml` sẵn),
   đặt secret `MCP_TOKEN` (giá trị trong file `.mcp-token`, không đưa lên
   repo công khai). Hoặc tự dán `dist/worker-single.js` (1 file, 46.773
   byte) vào Workers dashboard → Deploy → Settings đặt biến `MCP_TOKEN`.
2. **Vercel:** import thư mục này, endpoint `https://<du-an>.vercel.app/api/mcp`
   (chỉ Streamable HTTP), đặt env `MCP_TOKEN`.
3. **Manufact (host MCP):** kết nối Manufact trong Muse, triển khai từ
   thư mục này.
4. **Máy chủ riêng / cục bộ:** `node src/node.mjs` (PORT, MCP_TOKEN qua
   biến môi trường), địa chỉ `http://localhost:8787/mcp`.

## Test cục bộ

```bash
node test/test.mjs   # 20 test: bậc hai, đồ thị, Lý, Hóa, định dạng, RPC, mini game khung + ảnh tài liệu
node test/ws.test.mjs # 8 test websocket client với mock VietBot cục bộ
node src/node.mjs    # rồi POST /mcp initialize, tools/list, tools/call
```

Đã kiểm chứng 26/12/2026: 15/15 test đạt; HTTP initialize/tools/call trả
đúng (Δ=16, nghiệm −1/3, đỉnh I(1; −4)); SSE trả event endpoint.
Chưa kiểm chứng: gắn thật vào VietBot Manager (cần địa chỉ công khai trước).

## MCP Hub trên Cloudflare (24/7, miễn phí)

- 1 MCP Hub giữ nhiều endpoint VietBot (nhiều agent/môn: Toán, Tiếng Việt/Văn,
  Tiếng Anh, Khoa học tự nhiên, Lịch sử/Địa lý), tự nối lại khi ngắt.
- Chạy trên Cloudflare Durable Object gói miễn phí, không tốn phí duy trì.
- Hạn mức miễn phí khoảng 50.000 câu hỏi/ngày. Hết lượt trong ngày, hub trả lời
  hẹn mai vào lại, không phát sinh phí.
- Ghi chú trong app cho học sinh: "Bé được hỏi miễn phí 50 câu mỗi ngày.
  Hỏi hết 50 câu thì mai bé vào hỏi tiếp nhé!"
- App Gia sư chỉ cần màn hình hướng dẫn kết nối VietBot + MCP; học sinh úp
  ảnh/video hỏi bài trong VietBot.
- Endpoint/token không ghi cứng trong mã, không đưa lên GitHub.
