# Danh sách task

Chi tiết các quyết định nằm trong [starter-plan.md](starter-plan.md).

## Cách làm

- Mỗi lần chỉ làm **một task**. Mỗi task là một commit, đủ nhỏ để review được.
- Claude làm xong một task thì dừng lại và báo: những gì đã thay đổi, đã kiểm tra những gì, còn gì chưa kiểm tra.
- Bạn review và commit, sau đó mới sang task tiếp theo.
- Đánh dấu `[x]` khi task đã được commit.
- Nếu đang làm mà thấy một task quá lớn, tách nó ra trước khi làm tiếp.

## 1. Dự án và công cụ

- [x] **1.1 Khung repo:** `.nvmrc`, `.editorconfig`, `.gitignore`, README tối thiểu.
- [x] **1.2 Tạo app Next.js:** `pnpm create next-app@latest --yes` ở root (cấu trúc phẳng, `src/`), bổ sung `.gitignore`, `engines.node`, `@types/node` ^26. Xác nhận `lint` và `build` chạy được.
- [x] **1.3 Lint, typecheck, test:** cấu hình ESLint, script typecheck, Vitest kèm một test mẫu.
- [x] **1.4 Tài liệu cho agent:** viết `docs/conventions/` (folder structure, server/client, TypeScript).

## 2. Khung Next.js

- [x] **2.1 Route groups:** `(site)`, `(site)/(protected)`, `(admin)/admin` với layout và trang placeholder; trang lỗi và 404.
- [x] **2.2 UI cơ bản:** Header, Footer, Container, Button, cài `lucide-react`.

## 3. Firebase và env

- [x] **3.1 Validate env:** schema zod riêng cho server và client, `.env.example`.
- [x] **3.2 Khởi tạo Firebase:** `src/lib/firebase/admin.ts` (server-only) và `src/lib/firebase/client.ts`.
- [x] **3.3 Emulator và rules:** `firebase.json`, rules mặc định chặn hết, script chạy emulator, cấu hình app trỏ vào emulator khi dev.

## 4. Auth

- [x] **4.1 Đăng nhập ở client:** `AuthProvider`, đăng nhập Google, nút đăng nhập/đăng xuất.
- [ ] **4.2 Session cookie:** `src/lib/auth/session.ts`, `src/lib/auth/actions.ts`, đồng bộ cookie trong `AuthProvider` (dựa trên bản đã làm ở dự án cũ).
- [x] **4.3 Document user:** tạo `users/{uid}` **phía server** khi tạo session (client không cần quyền ghi `users`). Script `make-admin` tạm hoãn.
- [x] **4.4 Guard:** `requireUser` và `requireAdmin`, redirect từ server ở layout `(protected)` và `(admin)`, kèm unit test.

## 5. Dữ liệu và rules

- [x] **5.1 Tầng dữ liệu:** kiểu dữ liệu phía server (dùng `Timestamp` của admin SDK), quy ước repository, repository `orders` và `settings`.
- [x] **5.2 Rules và test trên emulator:** cho user đọc order của chính mình (phục vụ realtime). Cấu hình Vitest riêng cho integration test và test rules.

## 6. Thông báo

- [x] **6.1 Outbox:** model `notificationJobs`, hàm ghi job trong transaction, unit test.
- [x] **6.2 Email:** interface `EmailProvider`, adapter Resend, template mẫu, unit test.
- [x] **6.3 Message:** interface `MessageProvider`, adapter Telegram, unit test.
- [x] **6.4 Processor:** lấy job, chọn provider theo kênh, retry, dry-run, endpoint `/api/cron/notifications` có `CRON_SECRET`, unit test.

## 7. Thanh toán (SePay)

- [x] **7.1 Webhook:** kiểm tra chữ ký và timestamp, đọc payload, unit test (port từ dự án cũ).
- [x] **7.2 Checkout:** cấu hình sản phẩm mẫu, server action tạo order, sinh mã đơn.
- [x] **7.3 Xử lý thanh toán:** khớp đơn, tính tiền (đủ, thiếu, thừa), chống xử lý trùng, ghi job thông báo, unit test.
- [x] **7.4 Route webhook:** `/api/webhooks/sepay`.
- [x] **7.5 Trang thanh toán:** hiển thị QR, nghe realtime trạng thái đơn bằng client SDK, trang thành công.
- [x] **7.6 Integration test:** chạy luồng thanh toán thật trên emulator.
- [x] **7.7 Đơn hàng của user:** danh sách đơn của user đang đăng nhập, trang chi tiết đơn thể hiện rõ trạng thái thanh toán.

## 8. Admin

- [x] **8.1 Dashboard:** các ô thống kê.
- [x] **8.2 Danh sách đơn:** có phân trang.
- [x] **8.3 Cài đặt:** đọc và ghi document cài đặt của site.
- [x] **8.4 User list:** Danh sách user dạng list.
- [x] **8.5 Đơn cần xử lý và ghi chú:** cờ `needsAttention` (bật khi thiếu hoặc dư tiền), admin đánh dấu đã xử lý kèm ghi chú, ghi chú trên mọi đơn, dashboard và bộ lọc danh sách đơn theo cờ.
- [x] **8.7 Thông báo nội bộ cho admin:** quả chuông kèm số chưa đọc, danh sách thông báo gần nhất, toast khi có tiền vào (realtime bằng client SDK, rules chỉ cho admin đọc), bấm chuông để đánh dấu đã đọc tất cả.
- [x] **8.6 Giao dịch không khớp:** trang liệt kê, gắn giao dịch vào đơn hoặc bỏ qua kèm ghi chú.

### Gói, giảm giá, mã khuyến mãi, ảnh

Thiết kế chi tiết và lý do các quyết định: [plans/products-pricing-media.md](plans/products-pricing-media.md).

Quyết định chung: mỗi đơn lưu lại cách tính giá lúc mua (giá gốc, giảm giá, mã, số phải trả), nên sửa gói hay mã sau đó không làm đổi đơn cũ. Giảm giá theo gói và mã khuyến mãi cộng dồn (mã áp trên giá đã giảm), mỗi đơn tối đa một mã. Số phải trả không được thấp hơn mức tối thiểu (hằng số, ví dụ 10.000đ); mã làm giá xuống dưới mức này thì bị từ chối, không giảm bớt; không có đơn 0đ.

- [x] **8.8a Gói trong DB:** collection `products` (`code` là id, không đổi; ẩn thay vì xoá), repository, trang chủ đọc có cache (`"use cache"` + tag, làm mới khi admin lưu), checkout đọc trực tiếp và kiểm tra gói đang bán, đơn lưu `productName`, script seed cho emulator.
- [x] **8.8b Quản lý gói:** `/admin/products`: danh sách, tạo, sửa, ẩn/hiện.
- [x] **8.9 Giảm giá theo gói:** `discount` (phần trăm hoặc số tiền, thời gian áp dụng), hàm `getEffectivePrice` dùng chung, hiển thị giá gạch ngang, form gói.
- [x] **8.10a Mã khuyến mãi ở checkout:** collection `promoCodes` (giới hạn tổng lượt và lượt mỗi người, gói áp dụng, thời gian, đơn tối thiểu), nhập mã ở checkout, kiểm tra và ghi lượt dùng trong transaction lúc tạo đơn (lượt tính từ lúc tạo đơn), đơn lưu mã và số tiền giảm, script seed mã mẫu cho emulator.
- [x] **8.10b Quản lý mã khuyến mãi:** `/admin/promo-codes`: tạo, sửa, tắt mã; xem số lượt đã dùng và đơn nào đã dùng.
- [x] **8.11a Hạ tầng media:** `StorageProvider` và một adapter S3-compatible (Cloudflare R2; local dùng một bucket R2 riêng cho dev), upload thẳng từ trình duyệt bằng URL ký sẵn, collection `media` dùng chung (gói, sau này banner/slideshow).
- [x] **8.11b Thư viện ảnh và ảnh gói:** `/admin/media`, chọn ảnh cho gói, hiển thị ảnh gói ở trang chủ và checkout.

## 9. Cloudflare Worker

- [x] **9.1 Khung worker:** `worker/` là package riêng trong pnpm workspace (thêm `packages` vào `pnpm-workspace.yaml`, exclude khỏi `tsconfig.json` ở root), `wrangler`, cron trigger gọi endpoint cron của web, unit test.

## 10. CI và deploy

- [x] **10.1 CI:** GitHub Actions chạy lint, typecheck, test và build.
- [ ] **10.2 Hướng dẫn deploy:** Vercel (region `sin1`), Cloudflare (`wrangler deploy`), Firestore rules và indexes (`firebase deploy --only firestore`), README hoàn chỉnh.

## 11. Nội dung site

Thiết kế chi tiết và lý do các quyết định: [plans/site-content.md](plans/site-content.md).

- [x] **11.1 Menu tài khoản và đăng xuất ở admin:** header chỉ hiện "Hi, {tên}", bấm mở dropdown (Quản trị, Tài khoản, Đăng xuất); nút Đăng xuất cạnh "Xem trang web" trong admin.
- [x] **11.2 Static page:** collection `pages` (slug là id, không đổi, chặn slug trùng route có sẵn), trình soạn thảo Tiptap (lưu JSON, render phía server), `/admin/pages` (tạo, sửa, đăng/ẩn, xoá), trang `/{slug}` có cache và metadata.
- [x] **11.3 Ảnh trong static page:** chèn ảnh từ thư viện media (lưu id ảnh, dựng URL lúc render), không xoá được ảnh trang đang dùng.
- [x] **11.4 Menu header và footer:** menu một cấp (link tới static page hoặc URL), `/admin/content/menus`, menu ngang cạnh logo (☰ trên điện thoại), link ở giữa footer, có cache.
- [x] **11.5 Thanh thông báo:** nội dung, link, bật/tắt, thời gian hiển thị; hiện trên mọi trang công khai, khách đóng được.
- [x] **11.6 Banner ảnh trang chủ:** tối đa 5 slide (ảnh từ thư viện, tiêu đề, mô tả, link), tự chuyển slide, không xoá được ảnh banner đang dùng.
