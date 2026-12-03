# Thiết kế: nội dung site (static page, menu, thông báo, banner)

Thiết kế cho các task 11.1 → 11.6 trong [tasks.md](../tasks.md). Starter ban đầu không có phần nội dung, nhưng
static page, menu, thanh thông báo và banner gần như site nào cũng cần, nên được đưa vào. Các quyết định ở đây đã
được chốt; chi tiết triển khai có thể điều chỉnh khi làm, nhưng đổi quyết định thì cập nhật file này.

## 1. Quyết định chung

| Chủ đề | Quyết định |
|---|---|
| Admin | Một mục "Nội dung" trên menu admin, bên trong là các tab Trang, Menu, Thanh thông báo, Banner |
| Đọc ghi | Như phần còn lại: mọi đọc ghi qua Admin SDK và repository trong `src/lib/db`; Firestore rules không đổi |
| Cache | Phần hiển thị công khai đọc qua `"use cache"` có tag; action của admin làm mới tag. Nội dung có thời gian hiển thị dùng `cacheLife("minutes")` |
| Ảnh | Dùng thư viện media (8.11): lưu `mediaId`, dựng URL lúc render. Ảnh đang được trang hay banner dùng thì không xoá được |

## 2. Menu tài khoản và đăng xuất ở admin (11.1)

- Header: khi đã đăng nhập chỉ hiện nút "Hi, {tên}" (tên hiển thị, không có thì email). Bấm mở dropdown: Quản trị
  (chỉ admin), Tài khoản, Đăng xuất. Đóng khi bấm ra ngoài, nhấn Esc, hoặc chọn một mục; dùng được bằng bàn phím.
- Admin: nút Đăng xuất cạnh "Xem trang web"; đăng xuất xong về trang chủ.

## 3. Static page (11.2, 11.3)

- `pages/{slug}`: `title`, `content` (JSON của Tiptap), `description` (SEO), `published`, `mediaIds` (thêm ở 11.3),
  `createdAt`, `updatedAt`.
- Slug là document id, **không đổi** sau khi tạo (menu tham chiếu trang bằng slug). Chữ thường, số, `-`. Chặn slug
  trùng route có sẵn (`admin`, `account`, `checkout`, `payment`, `api`, ...).
- URL: `/{slug}` ở gốc site. Trang chưa đăng trả 404.
- Trình soạn thảo: Tiptap (headless, tự style bằng Tailwind). Nội dung lưu JSON và render phía server chỉ với các
  node/mark cho phép, nên không chèn được HTML hay script tuỳ ý.
- Ảnh trong nội dung (11.3): node ảnh lưu `mediaId`; lúc lưu, server tính lại `mediaIds` từ nội dung để kiểm tra
  khi xoá ảnh.

## 4. Menu header và footer (11.4)

- Menu một cấp. Mỗi mục: nhãn, đích (static page theo slug, hoặc URL tự nhập), mở tab mới hay không.
- Header: menu ngang cạnh logo; màn hình nhỏ thu vào nút ☰. Footer: các link nằm giữa.
- Mục trỏ tới trang chưa đăng hoặc đã xoá thì không hiện.

## 5. Thanh thông báo (11.5)

- Nội dung, link (không bắt buộc), bật/tắt, thời gian bắt đầu và kết thúc (giờ Việt Nam).
- Hiện trên đầu mọi trang công khai. Khách đóng được; thông báo được sửa thì hiện lại.

## 6. Banner ảnh trang chủ (11.6)

- Tối đa 5 slide: ảnh (từ thư viện), tiêu đề, mô tả, link và nhãn nút (không bắt buộc).
- Tự chuyển slide (tắt khi người dùng bật giảm chuyển động), có nút chuyển và chấm chỉ vị trí.
