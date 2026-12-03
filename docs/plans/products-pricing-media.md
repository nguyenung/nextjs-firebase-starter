# Thiết kế: gói trong DB, giảm giá, mã khuyến mãi, ảnh

Thiết kế cho các task 8.8a → 8.11b trong [tasks.md](../tasks.md). Các quyết định ở đây đã được chốt;
chi tiết triển khai (tên hàm, file) có thể điều chỉnh khi làm, nhưng đổi quyết định thì cập nhật file này.

## 0. Hiện trạng (trước 8.8a)

- Gói là hằng số `PRODUCTS` trong `src/lib/products.ts` (`code`, `name`, `description`, `price`), không có `server-only`.
- Nơi đang dùng `getProductByCode` / `PRODUCTS`: trang chủ (`src/app/(site)/page.tsx`, đang là trang tĩnh `○`),
  trang checkout và action tạo đơn (`(protected)/checkout`), trang thanh toán và trang thành công,
  trang tài khoản và chi tiết đơn của user, danh sách và chi tiết đơn của admin.
- Đơn (`orders/{orderCode}`) đã lưu `productCode` và `amount` (giá lúc mua). Webhook SePay so tiền nhận được
  với `amount`, nên phần thanh toán không phụ thuộc vào gói.

## 1. Quyết định chung

| Chủ đề | Quyết định |
|---|---|
| Giá lúc mua | Đơn lưu lại cách tính giá: giá gốc, giảm giá theo gói, mã khuyến mãi, giảm theo mã, số phải trả. Sửa gói hay mã sau đó không đổi đơn cũ |
| Cộng dồn | Giảm giá theo gói và mã khuyến mãi cộng dồn: mã áp trên giá đã giảm. Mỗi đơn tối đa một mã |
| Số tiền tối thiểu | Hằng số `MIN_ORDER_AMOUNT` (ví dụ 10.000đ). Mã làm số phải trả xuống dưới mức này thì **bị từ chối** ("Mã không áp dụng được cho đơn này"), không giảm bớt. Form admin cũng không cho giá gói hay giảm giá theo gói xuống dưới mức này |
| Đơn 0đ | Không hỗ trợ. Hệ thống coi "có tiền vào" là sự kiện làm đơn thành đã thanh toán; đơn 0đ cần luồng riêng (tạo đơn đã thanh toán, tự gửi thông báo, bỏ trang QR, sửa thống kê), không đáng làm lúc này |
| Lượt dùng mã | Tính từ lúc tạo đơn. Đơn bỏ dở vẫn chiếm một lượt; sau này có thể thêm hết hạn đơn để trả lượt |
| Tiền | Số nguyên VND. Giảm theo phần trăm làm tròn xuống |
| Giá chỉ tính phía server | Client chỉ gửi mã gói và mã khuyến mãi; giá luôn được tính lại phía server lúc tạo đơn |

## 2. Gói trong DB (8.8a, 8.8b)

**Dữ liệu:** `products/{code}`

```
name: string
description: string
price: number            // giá gốc, VND
active: boolean          // false = ẩn: không hiện ở trang chủ, không mua được; đơn cũ vẫn hiển thị đúng
sortOrder: number
discount: ... | null     // thêm ở 8.9
imageIds: string[]       // thêm ở 8.11b; ảnh đầu tiên là ảnh đại diện
createdAt, updatedAt
```

- `code` là document id, **không đổi được** sau khi tạo (đơn tham chiếu `productCode`). Chỉ gồm chữ thường, số, `-`.
- Không xoá cứng gói; "xoá" là `active = false`.
- Đơn lưu thêm `productName` lúc tạo. Các trang đơn hàng đọc `order.productName` (đơn cũ trong emulator chưa có
  field này thì hiện `productCode`). Production chưa có dữ liệu thật nên không cần migration.
- Repository `src/lib/db/product-repository.ts`: `listActiveProducts()` (theo `sortOrder`), `getProduct(code)`,
  danh sách đầy đủ cho admin, tạo, sửa. Firestore rules không đổi (đọc qua Admin SDK).

**Cache trang chủ:** trang chủ hiện tĩnh; đọc Firestore mỗi lượt sẽ làm nó thành động.
Hàm đọc danh sách gói cho trang chủ dùng `"use cache"` gắn tag `products`; action lưu gói của admin làm mới tag đó.
Trước khi viết phải đọc docs đúng phiên bản trong `node_modules/next/dist/docs/` (`"use cache"`, `cacheTag`,
`cacheLife`, cách làm mới tag), vì API này thay đổi qua các phiên bản.
Checkout **không** dùng cache: luôn đọc gói trực tiếp, kiểm tra `active`, và tính giá lúc tạo đơn.

Hệ quả cho build (8.8a): hàm cache chạy ngay lúc `next build` để prerender trang chủ, nên build cần Firestore.
Ở local là emulator; trên CI bước build chạy dưới `firebase emulators:exec` (emulator trống, trang chủ build ra
"Chưa có gói nào"); trên Vercel, env của bước build phải có service account. Không bắt lỗi rồi trả danh sách rỗng:
build lỗi rõ ràng an toàn hơn một trang chủ production không có gói nằm trong cache.

**Dữ liệu ban đầu:** hai gói hiện tại (`basic` 199.000đ, `pro` 499.000đ) thành dữ liệu seed: script cho emulator
với cùng cơ chế "chỉ chạy ở local" như `scripts/seed-notification-jobs.mts`. Sau khi chuyển, bỏ hằng số `PRODUCTS`.

**Admin (8.8b):** `/admin/products`: danh sách (tên, code, giá, đang bán/đã ẩn, thứ tự), form tạo và sửa
(server action, `requireAdmin()`, zod; `code` chỉ nhập lúc tạo; `price` nguyên dương và ≥ `MIN_ORDER_AMOUNT`),
nút ẩn/hiện. Ghi chú trên form: đổi giá chỉ áp dụng cho đơn mới.

## 3. Giảm giá theo gói (8.9)

```
discount: {
  type: "percent" | "fixed"
  value: number          // percent: 1–99; fixed: VND
  startsAt: Timestamp | null
  endsAt: Timestamp | null
} | null
```

- Một hàm thuần duy nhất `getEffectivePrice(product, now)` tính giá đang bán; trang chủ, checkout và action tạo đơn
  đều gọi hàm này. Có unit test (đầu/cuối khoảng thời gian, làm tròn, không xuống dưới mức tối thiểu).
- Trang chủ hiện giá gốc gạch ngang và giá đang bán.
- Đơn lưu cách tính giá ngay từ 8.9 (không chờ 8.10): `listPrice` (giá gốc) và `productDiscount` (số tiền giảm theo gói,
  0 nếu không giảm); `amount` vẫn là số phải trả. Trang thanh toán, chi tiết đơn của user và admin hiện các dòng này khi
  có giảm giá; đơn cũ thiếu hai field thì chỉ hiện số tiền.
- Thời gian bắt đầu/kết thúc nhập theo giờ Việt Nam (UTC+7, không có giờ mùa hè); bỏ trống là không giới hạn phía đó.
- Trang chủ được cache: dùng `cacheLife("minutes")` (làm mới sau 1 phút, hết hạn sau 1 giờ; vẫn được prerender) để giá
  tự cập nhật trong vài phút khi đợt giảm giá bắt đầu hay kết thúc.
  Checkout luôn tính lại phía server nên không bao giờ bán sai giá.

## 4. Mã khuyến mãi (8.10)

**Dữ liệu:** `promoCodes/{CODE}` (mã viết hoa, là document id)

```
type: "percent" | "fixed"
value: number
maxDiscount: number | null       // trần số tiền giảm khi giảm theo phần trăm
minOrderAmount: number | null    // giá (sau giảm theo gói) tối thiểu để dùng được mã
productCodes: string[] | null    // null = mọi gói
startsAt, endsAt: Timestamp | null
maxRedemptions: number | null    // tổng lượt
perUserLimit: number | null      // lượt mỗi người
redemptionCount: number
active: boolean
createdAt, updatedAt
```

Lượt dùng: `promoCodes/{CODE}/redemptions/{orderCode}` lưu `userId`, `discount`, `createdAt`
(kiểm tra lượt mỗi người bằng truy vấn theo `userId` trong subcollection này).

**Checkout:**
- Ô "Mã khuyến mãi" và nút "Áp dụng": server action xem trước giá sau giảm, báo lỗi rõ ràng (hết hạn, hết lượt,
  không áp dụng cho gói này, dưới mức tối thiểu).
- Lúc tạo đơn, **kiểm tra lại toàn bộ trong một transaction**: mã còn hiệu lực, còn lượt, đúng gói, người dùng chưa
  vượt lượt, số phải trả ≥ `MIN_ORDER_AMOUNT`; tăng `redemptionCount`; ghi lượt dùng; tạo đơn. Hai người dùng cùng
  lúc không vượt được giới hạn.
- Việc tạo đơn hiện thử lại tối đa 5 lần khi mã đơn trùng; transaction mới phải giữ được cơ chế này.

**Đơn lưu cách tính giá:** `listPrice`, `productDiscount` (đã có từ 8.9), thêm `promoCode`, `promoDiscount`;
`amount` là số phải trả.
Webhook vẫn so với `amount`, nên phần thanh toán không phải sửa. Trang thanh toán, chi tiết đơn của user và admin
hiện các dòng giảm giá.

**Admin (8.10b):** `/admin/promo-codes`: tạo, sửa, tắt mã; xem số lượt đã dùng và đơn nào đã dùng.

**Triển khai (8.10a):** hàm thuần `evaluatePromoCode` trong `src/lib/pricing.ts` quyết định mã có áp dụng không;
`src/lib/checkout/place-order.ts` dùng nó cho cả xem trước (`quoteOrder`, không giữ lượt) và tạo đơn (`placeOrder`,
trong transaction). Mọi đơn, có mã hay không, đều tạo qua `placeOrder`. Chưa giới hạn số lần thử mã (chống dò mã):
để làm sau.
Mã đã áp dụng được giữ trên URL (`/checkout?product=…&promo=CODE`): F5 hay link chia sẻ đều áp lại mã, server luôn
kiểm tra lại. Thông báo lỗi không nêu mức thanh toán tối thiểu nội bộ, nhưng nêu giá trị đơn tối thiểu của mã.

**Đơn trả dư (cùng đợt 8.10a):** khách hay làm tròn số tiền chuyển. Dư tới `OVERPAYMENT_TOLERANCE` (2.000đ) thì đơn vẫn
là `overpaid` nhưng không bật cờ cần xử lý; danh sách đơn của admin hiện số tiền dư chính xác.

## 5. Ảnh và module media (8.11a, 8.11b)

### Lưu trữ: Cloudflare R2
- R2 tương thích API S3, nên Next.js trên Vercel dùng trực tiếp bằng thư viện S3, không cần worker ở giữa.
- Không tính phí băng thông tải ra; hợp với ảnh hiển thị công khai. (Kiểm tra bảng giá và hạn mức miễn phí hiện hành.)
- Hiển thị: bucket public gắn domain riêng (ví dụ `media.example.com`) qua CDN của Cloudflare.
  Subdomain `r2.dev` chỉ dùng cho dev (bị giới hạn tốc độ, Cloudflare không khuyến nghị cho production).

### Đổi nhà cung cấp sau này
- Interface `StorageProvider` (như `EmailProvider`): `createUploadUrl`, `headObject`, `deleteObject`, `publicUrl`.
- **Chỉ một adapter "S3-compatible"**: dùng được cho R2, AWS S3, MinIO, Backblaze B2, DigitalOcean Spaces,
  Google Cloud Storage (chế độ tương thích S3). Đổi nhà cung cấp thường chỉ là đổi env (endpoint, bucket, khoá,
  domain public). Không viết adapter riêng cho từng cloud khi chưa cần.
- DB lưu **key** của file (`media/<id>.<đuôi>`), không lưu URL đầy đủ; URL được dựng từ env lúc đọc.

### Thư viện và cách upload
- Next.js không có module lưu trữ hay upload sẵn; `next/image` chỉ lo hiển thị (cần khai báo domain trong
  `remotePatterns`).
- Dùng `@aws-sdk/client-s3` và `@aws-sdk/s3-request-presigner` (SDK chính thức; Cloudflare có hướng dẫn dùng với R2).
  Giao diện upload tự viết (`<input type="file">`, xem trước, tiến trình). Không dùng dịch vụ trả phí kiểu UploadThing.
- **Upload thẳng từ trình duyệt lên bucket bằng URL ký sẵn**, không đi qua server: function Vercel giới hạn body
  request khoảng 4,5 MB và Server Action mặc định khoảng 1 MB (kiểm tra lại khi làm).
- Tối ưu ảnh khi hiển thị: ban đầu dùng `next/image` với tối ưu của Vercel (có hạn mức miễn phí); nếu vượt hạn mức,
  đổi sang biến đổi ảnh của Cloudflare qua custom loader.

### Module media dùng chung
- `media/{id}`: `key`, `contentType`, `size`, `width`, `height`, `alt`, `createdBy`, `createdAt`.
  Gói, sau này banner hay slideshow, chỉ lưu `mediaId`.
- Luồng upload (chỉ admin):
  1. Server action kiểm tra loại file (JPEG, PNG, WebP, AVIF) và dung lượng (ví dụ ≤ 5 MB), trả URL ký sẵn có hạn
     vài phút cùng key.
  2. Trình duyệt `PUT` file lên bucket.
  3. Server action xác nhận: `headObject` kiểm tra file đã có, đúng loại, đúng dung lượng; rồi tạo document `media`.
- `/admin/media`: lưới ảnh, upload, sửa `alt`, xoá (không cho xoá ảnh đang được dùng).
- File upload nhưng không được xác nhận: dọn sau bằng cron trên worker có sẵn, hoặc quy tắc tự xoá của bucket cho
  một thư mục tạm.

### Phát triển ở local: bucket R2 riêng cho dev
- Dự án không dùng Docker, nhu cầu upload chỉ ở admin, nên dùng một bucket R2 riêng cho dev thay vì MinIO.
- Công cụ giả lập R2 của wrangler/miniflare không dùng được ở đây (chỉ cho code chạy trong worker).
- Bucket dev **tách hẳn** khỏi bucket production; khoá trong `.env.local` là API token chỉ có quyền trên bucket dev.
- Cấu hình **CORS** trên bucket dev cho phép `http://localhost:3000` gửi `PUT`, nếu không trình duyệt chặn upload.
- Reset emulator Firestore thì file trên bucket dev vẫn còn (vô hại, cron dọn dẹp xử lý sau); xoá file trên bucket thì
  admin thấy ảnh hỏng cho tới khi xoá document `media` tương ứng.
- Không có mạng thì không upload được; phần còn lại của app vẫn chạy với emulator.

### Triển khai (8.11a)
- Env `STORAGE_*` (endpoint, region, bucket, khoá, domain public): đặt đủ hoặc bỏ trống cả nhóm; bỏ trống thì upload tắt,
  phần còn lại chạy bình thường (CI không cần secret). Hướng dẫn tạo bucket dev, token và CORS ở `.env.example`.
- `src/lib/storage`: `StorageProvider` + adapter S3 (`@aws-sdk/client-s3`); URL ký sẵn ký cả `content-type` và
  `content-length`, hết hạn sau 5 phút. Tắt checksum mặc định của SDK mới (R2 và trình duyệt không gửi được).
- `src/lib/media/upload.ts`: xin URL (JPEG/PNG/WebP/AVIF, ≤ 5 MB, key `media/<id>.<đuôi>` do server dựng) → trình duyệt
  `PUT` → xác nhận (`headObject`, sai loại/dung lượng thì xoá file) → tạo `media/{id}`. Kích thước ảnh do trình duyệt đo
  (không dùng `sharp`), server chỉ kiểm tra hợp lệ.
- Server action ở `src/app/(admin)/admin/media/_lib/actions.ts` (giao diện ở 8.11b).
- `pnpm storage:check` kiểm tra bucket thật (upload, HEAD, đọc qua URL public, xoá); không kiểm tra CORS.
- Chưa làm: dọn file đã upload nhưng không xác nhận (cron hoặc quy tắc tự xoá của bucket).

### Triển khai (8.11b)
- `products.imageIds` (tối đa `MAX_PRODUCT_IMAGES` = 8, ảnh đầu là ảnh đại diện). Action lưu gói kiểm tra id hợp lệ,
  không trùng và ảnh còn trong thư viện.
- `/admin/media`: lưới ảnh 24 ảnh/trang, upload nhiều file (trình duyệt đo kích thước bằng `createImageBitmap`, gửi
  bằng `XMLHttpRequest` để có tiến trình), sửa `alt`, xoá. Xoá chạy trong một transaction: đọc ảnh, tìm gói có
  `imageIds` chứa ảnh (index đơn tự động), có gói dùng thì từ chối và nêu tên gói; xoá document rồi mới xoá file
  (xoá file lỗi thì file chỉ bị bỏ lại, không làm hỏng trang).
- Form gói: `MediaPicker` (chọn từ thư viện, upload ngay trong hộp thoại, đổi thứ tự, bỏ ảnh). Ảnh đã chọn giữ ở
  state ngoài form nên không mất khi form remount. Chưa cấu hình `STORAGE_*` thì form giữ nguyên `imageIds` đã lưu.
- Hiển thị bằng `next/image`. `next.config.ts` lấy `remotePatterns` từ `STORAGE_PUBLIC_BASE_URL` (đọc thẳng
  `process.env`: ngoại lệ với quy tắc env, vì config chạy trước app; Next nạp file `.env` trước khi đọc config).
  Trang chủ: mọi ảnh của gói, ảnh lớn 4:3 và hàng ảnh nhỏ để đổi (cache `products`; sửa `alt` hay lưu gói làm mới
  tag). Checkout: chỉ ảnh đại diện. Danh sách gói của admin: ảnh đại diện nhỏ. `alt` trống thì dùng tên gói. Không cấu hình lưu trữ thì không có ảnh.
- Còn có thể xảy ra (chấp nhận): admin lưu gói đúng lúc ảnh vừa bị xoá ở tab khác; trang hiển thị bỏ qua ảnh không
  còn, lần lưu sau báo lỗi.

### Test
- Unit test dùng `StorageProvider` giả trong bộ nhớ cho logic dùng lưu trữ (kiểm tra file, tạo `media`, chặn xoá).
- Adapter S3 được test bằng client S3 giả lập: đúng bucket, key, URL ký sẵn.
- CI không cần R2 và không cần secret.
- Có thể thêm một test với R2 thật, chỉ chạy khi env có khoá R2 của bucket dev (tự bỏ qua trên CI).

## 6. Thứ tự task

8.8a → 8.8b → 8.9 → 8.10 → 8.11a → 8.11b. Media (8.11) độc lập với phần giá, có thể làm trước nếu cần ảnh sớm.
Mỗi task một commit, trình bày kế hoạch và chờ duyệt trước khi code (theo `CLAUDE.md`).

Ngoài phạm vi: nhiều loại tiền tệ, hết hạn đơn và trả lượt mã, đơn 0đ.
