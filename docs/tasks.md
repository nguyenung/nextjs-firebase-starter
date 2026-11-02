# Danh sách task

Chi tiết các quyết định nằm trong [starter-plan.md](starter-plan.md).

## Cách làm

- Mỗi lần chỉ làm **một task**. Mỗi task là một commit, đủ nhỏ để review được.
- Claude làm xong một task thì dừng lại và báo: những gì đã thay đổi, đã kiểm tra những gì, còn gì chưa kiểm tra.
- Bạn review và commit, sau đó mới sang task tiếp theo.
- Đánh dấu `[x]` khi task đã được commit.
- Nếu đang làm mà thấy một task quá lớn, tách nó ra trước khi làm tiếp.

## 1. Workspace và công cụ

- [ ] **1.1 Khung workspace:** `package.json` ở root (`packageManager`, `engines`), `pnpm-workspace.yaml`, `.nvmrc`, `.gitignore`, `.editorconfig`, README tối thiểu.
- [ ] **1.2 Tạo `apps/web`:** chạy `create-next-app` (TypeScript, Tailwind, App Router, ESLint). Xác nhận `dev` và `build` chạy được. Quyết định giữ TypeScript 7 hay lùi phiên bản.
- [ ] **1.3 Lint, typecheck, test:** cấu hình ESLint, script typecheck, Vitest kèm một test mẫu. Script ở root chạy cho mọi app.
- [ ] **1.4 Tài liệu cho agent:** cập nhật `CLAUDE.md` theo code thật và viết `docs/conventions/` (folder structure, server/client, TypeScript).

## 2. Khung Next.js

- [ ] **2.1 Route groups:** `(site)`, `(site)/(protected)`, `(admin)/admin` với layout và trang placeholder; trang lỗi và 404.
- [ ] **2.2 UI cơ bản:** Header, Footer, Container, Button, cài `lucide-react`.

## 3. Firebase và env

- [ ] **3.1 Validate env:** schema zod riêng cho server và client, `.env.example`.
- [ ] **3.2 Khởi tạo Firebase:** `lib/firebase/admin.ts` (server-only) và `lib/firebase/client.ts`.
- [ ] **3.3 Emulator và rules:** `firebase.json`, rules mặc định chặn hết, script chạy emulator, cấu hình app trỏ vào emulator khi dev.

## 4. Auth

- [ ] **4.1 Đăng nhập ở client:** `AuthProvider`, đăng nhập Google, nút đăng nhập/đăng xuất.
- [ ] **4.2 Session cookie:** `lib/auth/session.ts`, `lib/auth/actions.ts`, đồng bộ cookie trong `AuthProvider` (dựa trên bản đã làm ở dự án cũ).
- [ ] **4.3 Document user:** tạo `users/{uid}` **phía server** khi tạo session (client không cần quyền ghi `users`), script `make-admin`.
- [ ] **4.4 Guard:** `requireUser` và `requireAdmin`, redirect từ server ở layout `(protected)` và `(admin)`, kèm unit test.

## 5. Dữ liệu và rules

- [ ] **5.1 Tầng dữ liệu:** kiểu dữ liệu phía server (dùng `Timestamp` của admin SDK), quy ước repository, repository `orders` và `settings`.
- [ ] **5.2 Rules và test trên emulator:** cho user đọc order của chính mình (phục vụ realtime). Cấu hình Vitest riêng cho integration test và test rules.

## 6. Thông báo

- [ ] **6.1 Outbox:** model `notificationJobs`, hàm ghi job trong transaction, unit test.
- [ ] **6.2 Email:** interface `EmailProvider`, adapter Resend, template mẫu, unit test.
- [ ] **6.3 Message:** interface `MessageProvider`, adapter Telegram, unit test.
- [ ] **6.4 Processor:** lấy job, chọn provider theo kênh, retry, dry-run, endpoint `/api/cron/notifications` có `CRON_SECRET`, unit test.

## 7. Thanh toán (SePay)

- [ ] **7.1 Webhook:** kiểm tra chữ ký và timestamp, đọc payload, unit test (port từ dự án cũ).
- [ ] **7.2 Checkout:** cấu hình sản phẩm mẫu, server action tạo order, sinh mã đơn.
- [ ] **7.3 Xử lý thanh toán:** khớp đơn, tính tiền (đủ, thiếu, thừa), chống xử lý trùng, ghi job thông báo, unit test.
- [ ] **7.4 Route webhook:** `/api/webhooks/sepay`.
- [ ] **7.5 Trang thanh toán:** hiển thị QR, nghe realtime trạng thái đơn bằng client SDK, trang thành công.
- [ ] **7.6 Integration test:** chạy luồng thanh toán thật trên emulator.

## 8. Admin

- [ ] **8.1 Dashboard:** các ô thống kê.
- [ ] **8.2 Danh sách đơn:** có phân trang.
- [ ] **8.3 Cài đặt:** đọc và ghi document cài đặt của site.

## 9. Cloudflare Worker

- [ ] **9.1 Khung worker:** `apps/worker` với `wrangler`, cron trigger gọi endpoint cron của web, unit test.

## 10. CI và deploy

- [ ] **10.1 CI:** GitHub Actions chạy lint, typecheck, test và build.
- [ ] **10.2 Hướng dẫn deploy:** Vercel (region `sin1`, root `apps/web`), Cloudflare (`wrangler deploy`), README hoàn chỉnh.
