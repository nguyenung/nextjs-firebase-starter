# Firebase Starter — Kế hoạch

Starter cho các site đơn giản: landing page, đăng ký/thanh toán, dashboard tối giản cho user, admin chỉ có thống kê và cài đặt.

Dự án tham chiếu: `~/Learning/ai/workshop`. Đây là nguồn ý tưởng và code đã kiểm chứng, nhưng starter không bắt buộc theo cấu trúc của nó.

## 1. Quyết định đã chốt

| Chủ đề | Quyết định |
|---|---|
| Framework | Next.js (App Router), TypeScript, Tailwind CSS, pnpm |
| Phiên bản | Bản mới nhất từ npm lúc tạo dự án (xem mục 5) |
| Repo | pnpm workspace: `apps/web` (Next.js) và `apps/worker` (Cloudflare Worker) |
| Auth | Firebase Auth (Google) ở client. Server dùng **session cookie** (`httpOnly`) do admin SDK tạo. Không truyền `idToken` qua từng action |
| Quyền admin | `role` trong document `users/{uid}`, đọc ở mỗi request admin để thu hồi có hiệu lực ngay |
| Dữ liệu | Mọi thao tác ghi và phần lớn thao tác đọc đi qua server bằng admin SDK. Client SDK **chỉ** dùng để nghe realtime trạng thái đơn ở trang thanh toán |
| Firestore rules | Mặc định chặn hết. Chỉ mở quyền đọc document đơn hàng của chính user (phục vụ realtime) |
| Thông báo | Hai interface theo kênh: `EmailProvider` (adapter: Resend) và `MessageProvider` (adapter: Telegram; sau này Slack, Discord, Zalo...). Dùng chung một outbox: ghi job vào `notificationJobs` trong transaction, kèm trường `channel`; cron xử lý và chọn provider theo kênh. Có chế độ dry-run |
| Thanh toán | SePay webhook: kiểm tra HMAC và timestamp, chống xử lý trùng, xử lý trong transaction |
| Cron | Cloudflare Worker (cron trigger) gọi `apps/web` `/api/cron/*` kèm `CRON_SECRET`. Sau này có thể mở rộng sang Cloudflare Queues |
| Deploy | `apps/web` lên Vercel, region `sin1` (gần Firestore `asia-southeast1`). `apps/worker` lên Cloudflare bằng `wrangler` |
| Node | 26 LTS, ghim bằng `.nvmrc` và `engines.node: "26.x"`. Vercel đã hỗ trợ chính thức. Worker chạy trên runtime của Cloudflare, nên Node ở đây chỉ ảnh hưởng tới công cụ (wrangler, test) |
| UI | Tailwind CSS và `lucide-react` cho icon |

## 2. Không đưa vào starter

- Domain workshop (workshop, plan, registration theo workshop)
- Brevo và cơ chế tự chuyển nhà cung cấp email khi hết quota (interface cho phép thêm lại khi cần)
- Thư viện chart, Preline
- CMS hay CRUD nội dung trong admin

## 3. Cấu trúc dự kiến

```
firebase-starter/
├── apps/
│   ├── web/                        # Next.js
│   │   ├── app/
│   │   │   ├── (site)/             # trang công khai: landing, ...
│   │   │   │   └── (protected)/    # trang cần đăng nhập: checkout, payment, account
│   │   │   ├── (admin)/admin/      # dashboard, orders, settings
│   │   │   └── api/
│   │   │       ├── webhooks/sepay/
│   │   │       └── cron/
│   │   ├── components/
│   │   └── lib/
│   │       ├── env/                # validate env bằng zod (server và client riêng)
│   │       ├── firebase/           # admin.ts, client.ts
│   │       ├── auth/               # session.ts, guards.ts (requireUser/requireAdmin), actions.ts
│   │       ├── db/                 # repository (admin SDK) và kiểu dữ liệu phía server
│   │       ├── notifications/
│   │       │   ├── outbox.ts       # ghi job (channel: email | message) trong transaction
│   │       │   ├── processor.ts    # cron: lấy job, chọn provider theo kênh, retry
│   │       │   ├── email/          # provider.ts (interface), resend.ts, templates/
│   │       │   └── message/        # provider.ts (interface), telegram.ts
│   │       └── payments/sepay/     # verify.ts, parse.ts, processor.ts
│   └── worker/                     # Cloudflare Worker: cron (sau này: queue)
├── firebase/                       # firestore.rules, firestore.indexes.json
├── firebase.json                   # cấu hình deploy và emulator
├── docs/
├── CLAUDE.md
└── pnpm-workspace.yaml
```

Quy ước:
- `"use server"` chỉ đặt ở các file action, là "cửa vào" từ client.
- Mọi file trong `lib/` chạm tới secret hoặc admin SDK đều có `import "server-only"`.
- Kiểu dữ liệu phía server dùng `Timestamp` của admin SDK. Không dùng chung kiểu với client SDK (đây là lỗi của dự án cũ).

## 4. Các giai đoạn

Mỗi giai đoạn kết thúc ở trạng thái chạy được, có test và có commit. Các task chi tiết của từng giai đoạn nằm trong [tasks.md](tasks.md).

1. **Workspace và công cụ:** pnpm workspace, `.nvmrc`, TypeScript, ESLint (lint thật), Vitest, script ở root.
2. **Khung Next.js:** các route group, layout, UI tối thiểu, trang lỗi và trang 404.
3. **Firebase và env:** validate env, khởi tạo admin/client, Firebase Emulator, script seed.
4. **Auth:** đăng nhập Google, tạo và xoá session cookie, `requireUser`/`requireAdmin`, bảo vệ route ở server, script gán quyền admin.
5. **Dữ liệu và rules:** repository mẫu (`users`, `orders`, `settings`), Firestore rules kèm test trên emulator.
6. **Thông báo:** outbox dùng chung, interface email và message, adapter Resend và Telegram, endpoint cron, test.
7. **Thanh toán:** webhook SePay, xử lý thanh toán (luồng mẫu `order → paid`), trang thanh toán realtime, unit test và integration test trên emulator.
8. **Admin:** dashboard với các ô thống kê, danh sách đơn, trang cài đặt.
9. **Worker:** cron trigger gọi endpoint của web, cấu hình `wrangler`.
10. **CI và tài liệu:** GitHub Actions (lint, typecheck, test, build), README, hướng dẫn deploy Vercel và Cloudflare.

## 5. Phiên bản (npm, 2026-10-29)

| Gói | Phiên bản | Node yêu cầu |
|---|---|---|
| next / eslint-config-next | 16.4.3 | >= 20.9 |
| react | 19.3.1 | |
| tailwindcss | 4.3.3 | |
| typescript | 7.0.2 | |
| firebase | 13.1.0 | |
| firebase-admin | 14.5.0 | >= 22 |
| resend | 6.35.0 | |
| zod | 4.6.7 | |
| vitest | 5.0.5 | ^22.12 hoặc ^24 |
| eslint | 10.13.0 | ^22.13 hoặc >= 24 |
| wrangler | 4.155.0 | >= 22 |
| @firebase/rules-unit-testing | 6.0.0 | |

**Node:** 26 LTS (bản mới nhất 26.13.0, vào LTS ngày 2026-10-28). Đáp ứng yêu cầu của mọi gói ở trên. Phải dùng bản >= 26.12.1 vì các bản trước dính lỗ hổng Brotli (CVE-2026-111497). Máy hiện chưa cài Node 26 (nvm có 12, 16, 18, 20, 22; mặc định 20).

## 6. Rủi ro cần kiểm tra khi tạo dự án

- **TypeScript 7:** bản viết lại bằng Go. Cần xác nhận Next.js 16, ESLint và Vitest tương thích. Nếu chưa, lùi về bản 5.x hoặc 6.x mới nhất và ghi lý do vào docs.
- **Next.js 16** có thể đã đổi một số quy ước so với dự án cũ (bản 15), ví dụ tên file middleware. Phải đọc tài liệu của đúng phiên bản trước khi viết code.
- **firebase-admin 14:** kiểm tra API `createSessionCookie` và `verifySessionCookie` có thay đổi không.
- **Node 26 mới vào LTS:** một số gói có thể chưa được test trên 26. Nếu gặp lỗi tương thích, lùi về Node 24 (vẫn LTS đến 2028) và ghi lý do vào docs.
