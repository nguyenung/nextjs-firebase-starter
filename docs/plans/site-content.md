# Thiết kế: nội dung site (static page, menu, thông báo, banner)

Thiết kế cho các task 11.1 → 11.6 trong [tasks.md](../tasks.md). Starter ban đầu không có phần nội dung, nhưng
static page, menu, thanh thông báo và banner gần như site nào cũng cần, nên được đưa vào. Các quyết định ở đây đã
được chốt; chi tiết triển khai có thể điều chỉnh khi làm, nhưng đổi quyết định thì cập nhật file này.

## 1. Quyết định chung

| Chủ đề | Quyết định |
|---|---|
| Admin | Một mục "Nội dung" trên menu admin (`/admin/content/...`), bên trong là các tab Trang, Menu, Thanh thông báo, Banner |
| Đọc ghi | Như phần còn lại: mọi đọc ghi qua Admin SDK và repository trong `src/lib/db`; Firestore rules không đổi |
| Cache | Phần hiển thị công khai đọc qua `"use cache"` có tag; action của admin làm mới tag. Nội dung có thời gian hiển thị dùng `cacheLife("minutes")` |
| Ảnh | Dùng thư viện media (8.11): lưu `mediaId`, dựng URL lúc render. Ảnh đang được trang hay banner dùng thì không xoá được |

## 2. Menu tài khoản và đăng xuất ở admin (11.1)

- Header: khi đã đăng nhập chỉ hiện nút "Hi, {tên}" (tên hiển thị, không có thì email). Bấm mở dropdown: Quản trị
  (chỉ admin), Tài khoản, Đăng xuất. Đóng khi bấm ra ngoài, nhấn Esc, hoặc chọn một mục; dùng được bằng bàn phím.
- Admin: nút Đăng xuất cạnh "Xem trang web"; đăng xuất xong về trang chủ.

## 3. Static page (11.2, 11.3)

- `pages/{slug}`: `title`, `content` (JSON của Tiptap, lưu dạng **chuỗi**: danh sách lồng nhau có thể vượt giới hạn
  20 tầng lồng của Firestore; tối đa 200 KB), `description` (SEO), `published`, `mediaIds` (thêm ở 11.3),
  `createdAt`, `updatedAt`.
- Slug là document id, **không đổi** sau khi tạo (menu tham chiếu trang bằng slug). Chữ thường, số, `-`. Chặn slug
  trùng route có sẵn (`admin`, `account`, `checkout`, `payment`, `api`, ...).
- URL: `/{slug}` ở gốc site. Trang chưa đăng trả 404.
- Trình soạn thảo: Tiptap (headless, tự style bằng Tailwind). Nội dung lưu JSON và render phía server chỉ với các
  node/mark cho phép, nên không chèn được HTML hay script tuỳ ý.
- Ảnh trong nội dung (11.3): node ảnh lưu `mediaId`; lúc lưu, server tính lại `mediaIds` từ nội dung để kiểm tra
  khi xoá ảnh.

**Triển khai (11.2):**
- `src/lib/rich-text`: `RICH_TEXT_EXTENSIONS` (StarterKit: H2/H3, đậm, nghiêng, gạch chân, gạch ngang, link, hai loại
  danh sách, trích dẫn, đường kẻ; không có code) dùng chung cho editor, kiểm tra và render. `validateRichText` dựng lại
  tài liệu theo schema (`Node.fromJSON` + `check()`), chặn heading ngoài H2/H3, chỉ giữ `href` của link và chỉ nhận
  `http(s)`, `mailto`, `tel`, đường dẫn `/...`; lưu bản đã chuẩn hoá. `RichText` render JSON thành phần tử React trên
  server (`@tiptap/static-renderer`), style bằng class `.rich-text` trong `globals.css` (không dùng plugin typography).
- Slug bị chặn: `RESERVED_PAGE_SLUGS` (route có sẵn và `new`); unit test so với các thư mục route trong `src/app`.
  Form gợi ý slug từ tiêu đề (bỏ dấu tiếng Việt) cho tới khi admin tự sửa slug.
- Admin: `/admin/content/pages` (danh sách, đăng/ẩn, xoá có xác nhận), `/new`, `/[slug]`. Xoá là xoá hẳn.
- Trang công khai `src/app/(site)/[slug]`: không có `generateStaticParams` (với Cache Components hàm này phải trả về ít
  nhất một trang, mà DB có thể trống); `params` được đọc trong `<Suspense>`, dữ liệu qua `getPublishedPage` (`"use cache"`,
  tag `page:{slug}`, action của admin làm mới tag).
- Hệ quả đã biết: slug không có trang trả **mã 200** kèm trang "không tìm thấy" và thẻ `noindex` (Next gửi khung trang
  trước khi biết trang có tồn tại không), không phải mã 404. Công cụ tìm kiếm không index các URL này.

**Triển khai (11.3):**
- Node `image` (`@tiptap/extension-image` mở rộng thêm `mediaId`). Nội dung lưu chỉ giữ `{ mediaId }`; `validateRichText`
  từ chối ảnh không có `mediaId` hợp lệ (vd. ảnh dán từ web), tối đa 50 ảnh, và trả về `mediaIds`. Action kiểm tra ảnh
  còn trong thư viện rồi lưu `pages.mediaIds`.
- Editor: nút "Ảnh" mở `MediaLibraryDialog` (dùng chung với form gói; upload được ngay trong hộp thoại). Form sửa nhận
  nội dung đã điền `src`/`alt` từ thư viện (`withImageSources`); không cấu hình lưu trữ thì giữ nguyên nội dung đã lưu
  để không mất ảnh.
- Hiển thị: `RichText` vẽ ảnh bằng `next/image` từ map `mediaId → ảnh`, rộng tối đa bằng ảnh gốc và khung nội dung; ảnh
  không còn thì bỏ qua. `alt` lấy từ thư viện.
- Cache: tag chung `media` gắn cho danh sách gói ở trang chủ và trang công khai; sửa `alt` làm mới tag này.
- Xoá ảnh: `deleteUnusedMedia` kiểm tra cả `pages.mediaIds` (kể cả trang nháp) trong cùng transaction; `/admin/media`
  hiện ảnh đang dùng ở gói và trang nào.

## 4. Menu header và footer (11.4)

- Menu một cấp. Mỗi mục: nhãn, đích (static page theo slug, hoặc URL tự nhập), mở tab mới hay không.
- Header: menu ngang cạnh logo; màn hình nhỏ thu vào nút ☰. Footer: các link nằm giữa.
- Mục trỏ tới trang chưa đăng hoặc đã xoá thì không hiện.

### Triển khai (11.4)

- Dữ liệu: một document `settings/menus` `{header, footer, updatedAt}`; mỗi mục `{label, type: page | url, pageSlug, url,
  newTab}` (chỉ giữ trường của loại đã chọn). Tối đa 10 mục mỗi menu, nhãn tối đa 40 ký tự. `menu-repository` đọc
  phòng thủ (bỏ mục sai dạng) và lưu đè cả hai menu.
- URL chỉ nhận `http(s)://...` hoặc đường dẫn bắt đầu bằng `/` (`isAllowedMenuUrl`); không nhận `mailto:`/`tel:`, `//host`,
  `/\host` hay khoảng trắng. Mục trang phải trỏ tới trang đang tồn tại (trang nháp được chọn, hiện khi trang được đăng).
- Admin: tab "Menu" ở `/admin/content/menus` (thay cho `/admin/menus` dự kiến, để chung khu "Nội dung"). Hai khối đầu
  trang / chân trang; mỗi mục có nhãn, loại, chọn trang (trang nháp ghi "(nháp)") hoặc nhập URL, "Mở tab mới", lên/xuống,
  xoá. Một nút lưu cả hai menu (`saveMenusAction`), lỗi chỉ rõ menu và số thứ tự mục.
- Hiển thị: `getPublicMenus()` (`"use cache"`, tag `menus`) đổi mục thành link và ẩn mục trỏ tới trang nháp/đã xoá
  (`toMenuLinks`). Lưu menu và mọi thao tác trên trang (tạo, sửa, đăng/bỏ đăng, xoá) làm mới tag `menus`.
- Header: link ngang cạnh logo từ `md`, dưới `md` là nút ☰ mở panel (đóng khi bấm link, Esc hoặc bấm ra ngoài); link của
  trang hiện tại được tô đậm. `usePathname` chỉ có lúc request trên route động (`/[slug]`), nên menu nằm trong
  `<Suspense>` với fallback là cùng danh sách link chưa tô. Footer: link ở giữa, © bên dưới.
- Link mở tab mới có `rel="noopener noreferrer"`. Trang chủ vẫn prerender tĩnh.

## 5. Thanh thông báo (11.5)

- Nội dung, link (không bắt buộc), bật/tắt, thời gian bắt đầu và kết thúc (giờ Việt Nam).
- Hiện trên đầu mọi trang công khai. Khách đóng được; thông báo được sửa thì hiện lại.

### Triển khai (11.5)

- Dữ liệu: một document `settings/announcement` `{message, linkUrl, linkLabel, enabled, startsAt, endsAt, updatedAt}`.
  Nội dung là một dòng chữ thường (tối đa 200 ký tự, xuống dòng thành dấu cách); link cùng quy tắc với URL menu
  (`isAllowedMenuUrl`); chữ trên link tối đa 30 ký tự, bỏ trống thì hiện "Xem thêm". Màu nền `color` chọn trong bảng màu
  cố định (`ANNOUNCEMENT_COLOR`: tối, xanh dương, xanh lá, vàng, đỏ, tím; mỗi màu đi kèm màu chữ đủ tương phản), giá trị
  lạ hoặc thiếu đọc thành màu tối. Giờ nhập theo giờ Việt Nam
  (`vietnamDateTimeField`), giờ kết thúc phủ hết phút đã chọn và phải sau giờ bắt đầu.
- Admin: tab "Thông báo" ở `/admin/content/announcement`: form, xem trước và nhãn trạng thái (Đang hiện / Chưa tới giờ /
  Đã hết hạn / Đang tắt). Lưu (`saveAnnouncementAction`) làm mới tag `announcement`.
- Hiển thị: `getPublicAnnouncement()` (`"use cache"`, tag `announcement`) chỉ trả thông báo đang bật, kèm khung giờ
  (epoch ms) và `version` (= `updatedAt`). Thanh nằm trên header trong layout `(site)`; trang chủ vẫn prerender tĩnh.
- Khung giờ và việc khách đã đóng được xét ở trình duyệt, không ở server, để trang vẫn cache được mà thông báo bật/tắt
  đúng giờ:
  - Script inline ngay sau thanh (`announcementScript`) chạy trước lần vẽ đầu, ẩn thanh nếu ngoài khung giờ hoặc khách đã
    đóng đúng `version` này (`localStorage["announcement-dismissed"]`), nên không bị nháy hay nhảy layout.
  - `AnnouncementBarClient` xét lại sau khi hydrate và đặt hẹn giờ tới lần bắt đầu/kết thúc kế tiếp cho tab mở lâu.
    Nút ✕ lưu `version` rồi ẩn thanh. Sửa thông báo đổi `version`, nên thanh hiện lại.
- Đánh đổi: thông báo đã hết hạn nhưng chưa tắt vẫn được gửi trong HTML (ẩn) cho tới khi admin tắt. Không có mã màu tự
  nhập (khó bảo đảm chữ đọc được) hay tuỳ chọn mở tab mới.

## 6. Banner ảnh trang chủ (11.6)

- Tối đa 5 slide: ảnh (từ thư viện), tiêu đề, mô tả, link và nhãn nút (không bắt buộc).
- Tự chuyển slide (tắt khi người dùng bật giảm chuyển động), có nút chuyển và chấm chỉ vị trí.

### Triển khai (11.6)

- Dữ liệu: một document `settings/homeBanner` `{enabled, slides, mediaIds, updatedAt}`; tối đa 5 slide, mỗi slide
  `{mediaId, title, description, linkUrl, linkLabel}`, chỉ ảnh là bắt buộc (tiêu đề ≤ 80, mô tả ≤ 200, chữ nút ≤ 30 ký
  tự, link cùng quy tắc URL menu). `mediaIds` do repository tính lại mỗi lần lưu. `enabled` là công tắc ẩn/hiện cả
  banner mà vẫn giữ các slide; document lưu trước khi có công tắc được đọc là đang bật.
- Admin: tab "Banner" ở `/admin/content/banner`: công tắc "Hiện banner trên trang chủ", thêm slide hoặc đổi ảnh bằng `MediaLibraryDialog` (upload được ngay),
  sửa chữ và link, lên/xuống, xoá; một nút lưu cả banner (`saveHomeBannerAction`, kiểm tra ảnh còn trong thư viện).
  Chưa cấu hình lưu trữ thì trang chỉ báo chưa dùng được.
- Xoá ảnh: `deleteUnusedMedia` đọc `settings/homeBanner` trong cùng transaction và chặn ảnh banner đang dùng ("banner
  trang chủ"), kể cả khi banner đang tắt (slide được giữ để bật lại); trang Ảnh ghi "Banner trang chủ" ở ảnh đó.
- Hiển thị: `getPublicHomeBanner()` (`"use cache"`, tag `homeBanner` và `media`) trả rỗng khi banner tắt, còn lại ghép
  slide với ảnh, bỏ slide mất ảnh;
  alt trống thì dùng tiêu đề slide. Trang chủ vẫn prerender tĩnh; không có slide thì không hiện banner.
- Carousel (`HomeBanner`): khung bo góc rộng bằng cột nội dung, tỉ lệ 4:3 trên điện thoại và 21:9 từ `sm`, ảnh
  `object-cover`, chữ và nút nằm trên lớp gradient tối. Tự chuyển mỗi 5 giây; dừng khi rê chuột hoặc focus, khi tab ẩn,
  và tắt hẳn khi người dùng bật giảm chuyển động. Nút ‹ › (từ `sm`), chấm vị trí, vuốt trên màn hình cảm ứng; 1 slide
  thì không có điều khiển. Slide đang ẩn có `inert` để link không nhận focus. Ảnh đầu `loading="eager"`, các ảnh sau lazy.

