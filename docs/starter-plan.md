# Firebase Starter — Kế hoạch

Starter cho các site đơn giản: landing page, đăng ký/thanh toán, dashboard tối giản cho user, admin chỉ có thống kê và cài đặt.

Dự án tham chiếu: `~/Learning/ai/workshop`. Đây là nguồn ý tưởng và code đã kiểm chứng, nhưng starter không bắt buộc theo cấu trúc của nó.

## 1. Quyết định đã chốt

| Chủ đề | Quyết định |
|---|---|
| Framework | Next.js (App Router), TypeScript, Tailwind CSS, pnpm |
| Phiên bản | Theo bản mà `pnpm create next-app@latest` sinh ra; các gói thêm sau dùng bản mới nhất ổn định lúc cài (xem mục 5). Không nâng cấp máy móc chỉ để có bản mới nhất |
| Repo | Cấu trúc phẳng: app Next.js nằm ở root, code trong `src/`. Cloudflare Worker nằm ở `worker/`, là package riêng trong pnpm workspace (thêm ở task 9.1) |
| Auth | Firebase Auth (Google) ở client. Server dùng **session cookie** (`httpOnly`) do admin SDK tạo. Không truyền `idToken` qua từng action |
| Quyền admin | `role` trong document `users/{uid}`, đọc ở mỗi request admin để thu hồi có hiệu lực ngay |
| Dữ liệu | Mọi thao tác ghi và phần lớn thao tác đọc đi qua server bằng admin SDK. Client SDK **chỉ** dùng để nghe realtime: trạng thái đơn ở trang thanh toán, và thông báo nội bộ cho admin |
| Firestore rules | Mặc định chặn hết. Chỉ mở quyền đọc document đơn hàng của chính user, và `adminNotifications` cho admin (phục vụ realtime) |
| Thông báo | Hai interface theo kênh: `EmailProvider` (adapter: Resend) và `MessageProvider` (adapter: Telegram; sau này Slack, Discord, Zalo...). Dùng chung một outbox: ghi job vào `notificationJobs` trong transaction, kèm trường `channel`; cron xử lý và chọn provider theo kênh. Có chế độ dry-run |
| Thanh toán | SePay webhook: kiểm tra HMAC và timestamp, chống xử lý trùng, xử lý trong transaction |
| Cron | Cloudflare Worker (cron trigger) gọi `/api/cron/*` của web kèm `CRON_SECRET`. Sau này có thể mở rộng sang Cloudflare Queues |
| Deploy | Web (root) lên Vercel, region `sin1` (gần Firestore `asia-southeast1`). `worker/` lên Cloudflare bằng `wrangler` |
| Node | 26 LTS: `.nvmrc` cho máy dev, `engines.node: "26.x"` để Vercel chọn đúng bản Node khi build. Không bật `engineStrict`. Worker chạy trên runtime của Cloudflare, nên Node ở đây chỉ ảnh hưởng tới công cụ (wrangler, test) |
| UI | Tailwind CSS và `lucide-react` cho icon |

## 2. Không đưa vào starter

- Domain workshop (workshop, plan, registration theo workshop)
- Brevo và cơ chế tự chuyển nhà cung cấp email khi hết quota (interface cho phép thêm lại khi cần)
- Thư viện chart, Preline
- CMS đầy đủ (nhiều loại nội dung, phân quyền biên tập, lịch sử phiên bản). Phần nội dung cơ bản mà site nào cũng cần
  (static page, menu header/footer, thanh thông báo, banner trang chủ) đã được đưa vào starter: xem
  [plans/site-content.md](plans/site-content.md)

## 3. Cấu trúc dự kiến

```
firebase-starter/
├── src/
│   ├── app/
│   │   ├── (site)/                 # trang công khai: landing, ...
│   │   │   └── (protected)/        # trang cần đăng nhập: checkout, payment, account
│   │   ├── (admin)/admin/          # dashboard, orders, settings
│   │   └── api/
│   │       ├── webhooks/sepay/
│   │       └── cron/
│   ├── components/
│   └── lib/
│       ├── env/                    # validate env bằng zod (server và client riêng)
│       ├── firebase/               # admin.ts, client.ts
│       ├── auth/                   # session.ts, guards.ts (requireUser/requireAdmin), actions.ts
│       ├── db/                     # repository (admin SDK) và kiểu dữ liệu phía server
│       ├── notifications/
│       │   ├── outbox.ts           # ghi job (channel: email | message) trong transaction
│       │   ├── processor.ts        # cron: lấy job, chọn provider theo kênh, retry
│       │   ├── email/              # provider.ts (interface), resend.ts, templates/
│       │   └── message/            # provider.ts (interface), telegram.ts
│       └── payments/sepay/         # verify.ts, parse.ts, processor.ts
├── public/
├── worker/                         # Cloudflare Worker: cron (sau này: queue), package riêng
├── firebase/                       # firestore.rules, firestore.indexes.json
├── firebase.json                   # cấu hình deploy và emulator
├── docs/
├── AGENTS.md                       # do Next.js sinh ra, trỏ tới docs đi kèm package
├── CLAUDE.md
└── pnpm-workspace.yaml
```

Quy ước:
- `"use server"` chỉ đặt ở các file action, là "cửa vào" từ client.
- Mọi file trong `src/lib/` chạm tới secret hoặc admin SDK đều có `import "server-only"`.
- Kiểu dữ liệu phía server dùng `Timestamp` của admin SDK. Không dùng chung kiểu với client SDK (đây là lỗi của dự án cũ).

## 4. Các giai đoạn

Mỗi giai đoạn kết thúc ở trạng thái chạy được, có test và có commit. Các task chi tiết của từng giai đoạn nằm trong [tasks.md](tasks.md).

1. **Dự án và công cụ:** Next.js tạo bằng `create-next-app`, `.nvmrc`, TypeScript, ESLint (lint thật), Vitest.
2. **Khung Next.js:** các route group, layout, UI tối thiểu, trang lỗi và trang 404.
3. **Firebase và env:** validate env, khởi tạo admin/client, Firebase Emulator, script seed.
4. **Auth:** đăng nhập Google, tạo và xoá session cookie, `requireUser`/`requireAdmin`, bảo vệ route ở server, script gán quyền admin.
5. **Dữ liệu và rules:** repository mẫu (`users`, `orders`, `settings`), Firestore rules kèm test trên emulator.
6. **Thông báo:** outbox dùng chung, interface email và message, adapter Resend và Telegram, endpoint cron, test.
7. **Thanh toán:** webhook SePay, xử lý thanh toán (luồng mẫu `order → paid`), trang thanh toán realtime, unit test và integration test trên emulator.
8. **Admin:** dashboard với các ô thống kê, danh sách đơn, trang cài đặt.
9. **Worker:** cron trigger gọi endpoint của web, cấu hình `wrangler`.
10. **CI và tài liệu:** GitHub Actions (lint, typecheck, test, build), README, hướng dẫn deploy Vercel và Cloudflare.

## 5. Phiên bản

Do `pnpm create next-app@latest --yes` sinh ra (2026-11-03):

| Gói | Phiên bản |
|---|---|
| pnpm | 12.16.1 |
| next / eslint-config-next | 16.4.6 (nâng từ 16.4.3 vì cảnh báo bảo mật, 2026-11-17) |
| react / react-dom | 19.3.0 |
| tailwindcss | ^4 (4.3.3) |
| typescript | ^5 (5.9.3) |
| eslint | ^9 (9.39.5) |
| @types/node | ^26 (đổi từ ^20 cho khớp Node 26) |

Dự kiến cho các task sau (npm, 2026-10-29; kiểm tra lại khi cài):

| Gói | Phiên bản | Node yêu cầu |
|---|---|---|
| firebase | 13.1.0 (đã cài ở task 3.2) | |
| firebase-admin | 14.5.0 (đã cài ở task 3.2) | >= 22 |
| resend | 6.38.1 (đã cài ở task 6.2) | |
| zod | 4.6.7 (đã cài ở task 3.1) | |
| vitest | 5.0.5 (đã cài ở task 1.3) | ^22.12, ^24 hoặc >= 26 |
| wrangler | 4.162.0 (đã cài ở task 9.1; bản ít nhất 2 tuần tuổi lúc cài) | >= 22 |
| @firebase/rules-unit-testing | 6.0.0 (đã cài ở task 5.2) | |
| firebase-tools (devDependency, emulator) | 15.34.2 (đã cài ở task 3.3) | |

**Node:** 26 LTS (bản mới nhất 26.13.0, vào LTS ngày 2026-10-28). Đáp ứng yêu cầu của mọi gói ở trên. Phải dùng bản >= 26.12.1 vì các bản trước dính lỗ hổng Brotli (CVE-2026-111497).

## 6. Rủi ro cần kiểm tra khi tạo dự án

- **TypeScript và ESLint:** giữ bản template (TS 5.9, ESLint 9). Không lên TS 7 hay ESLint 10: `typescript-eslint` (do `eslint-config-next` kéo vào) chỉ hỗ trợ `typescript <6.1`, và một số plugin ESLint của Next mới khai báo peer tới ESLint 9.
- **Next.js 16** có thể đã đổi một số quy ước so với dự án cũ (bản 15), ví dụ tên file middleware. Phải đọc tài liệu của đúng phiên bản trước khi viết code: `node_modules/next/dist/docs/` (xem `AGENTS.md`).
- **Cache Components:** template bật sẵn `cacheComponents` và `partialPrefetching`. Với chế độ này, đọc `cookies()` (session) phải nằm trong `<Suspense>` hoặc phần dynamic. Cần đọc docs này trước task 2.1 và 4.4.
- **Worker trong cùng repo:** `tsconfig.json` ở root include `**/*.ts`, nên phải exclude `worker/` để typecheck của web không quét code worker (lỗi đã gặp ở dự án cũ).
- **firebase-admin 14:** kiểm tra API `createSessionCookie` và `verifySessionCookie` có thay đổi không.
- **Node 26 mới vào LTS:** một số gói có thể chưa được test trên 26. Nếu gặp lỗi tương thích, lùi về Node 24 (vẫn LTS đến 2028) và ghi lý do vào docs.
