# OutlineAI — Web app tạo đề cương kiểm tra sát tài liệu

Nhà sáng lập: **Nguyễn Đình Anh** · © 2026 Nguyễn Đình Anh

Đây là gói mã nguồn hoàn chỉnh đã được tách sẵn **frontend (`index.html`)** và **serverless proxy (`api/generate.js`)** để bạn đưa lên **Vercel** (miễn phí khởi chạy, có HTTPS sẵn) và khai báo lên **Google Search Console**.

## Cấu trúc thư mục

```text
outlineai-web/
├── index.html          # Giao diện web PWA + SEO + JSON-LD + 4 tab tương tác đề cương
├── api/
│   └── generate.js     # Proxy server giấu GEMINI_API_KEY + giới hạn lượt gọi theo IP
├── icons/              # Biểu tượng app (SVG, PNG 192/512) & ảnh bìa chia sẻ MXH (og-banner.png)
├── manifest.json       # Cấu hình PWA ("Thêm vào màn hình chính")
├── sw.js               # Service Worker nhẹ (không cache /api/*)
├── robots.txt          # Cho phép Googlebot thu thập trang chủ, chặn /api/
├── sitemap.xml         # Sơ đồ trang web gửi Google Search Console
├── vercel.json         # Security headers & Clean URLs
├── package.json        # Khai báo ES Module cho Vercel Functions
├── .env.example        # Mẫu biến môi trường (KHÔNG điền key thật vào file commit)
└── .gitignore          # Ngăn tải nhầm .env lên GitHub
```

## Đưa lên Internet & Google trong 5 bước

### 1. Tạo GitHub repository và tải thư mục này lên
1. Đăng nhập GitHub → bấm **New repository** (ví dụ `outlineai-web`).
2. Tải toàn bộ **nội dung bên trong** thư mục `outlineai-web/` lên repository (đảm bảo `index.html`, `package.json` và thư mục `api/` nằm ngay ở thư mục gốc của repo).

### 2. Deploy lên Vercel & giấu Gemini API key
1. Đăng nhập [Vercel](https://vercel.com) bằng GitHub → **Add New → Project** → chọn repo `outlineai-web`.
2. Ở mục **Environment Variables**, thêm biến:
   - Key: `GEMINI_API_KEY` → Value: API key lấy từ [Google AI Studio](https://aistudio.google.com/apikey)
   - *(Tùy chọn)* Key: `GEMINI_MODEL` → Value: `gemini-3-flash-preview` (hoặc tên model hiện hành trên Google AI Studio)
   - *(Tùy chọn)* Key: `RATE_LIMIT_MAX` → Value: `10` (số lượt gọi/IP trong 10 phút)
3. Bấm **Deploy**. Chờ khoảng 1 phút là bạn nhận được link `https://ten-du-an.vercel.app`.

### 3. Cập nhật lại URL thật cho SEO
Thay chuỗi `https://YOUR-DOMAIN.vercel.app` trong 3 file bằng link thật (hoặc tên miền riêng của bạn):
- `index.html` (thẻ `canonical`, `og:url`, `og:image`, `JSON-LD`)
- `robots.txt`
- `sitemap.xml`

Đẩy lại lên GitHub → Vercel tự động cập nhật.

### 4. Khai báo với Google Search Console
1. Mở [Google Search Console](https://search.google.com/search-console) → **Thêm tài sản (Add property)** → chọn **Tiền tố URL (URL prefix)** nếu dùng `.vercel.app` (hoặc **Miền** nếu dùng tên miền riêng).
2. Xác minh quyền sở hữu bằng thẻ HTML (`<meta name="google-site-verification" ... />`) dán vào phần `<head>` của `index.html`, đẩy lên GitHub.
3. Gửi `sitemap.xml` ở mục **Sơ đồ trang web (Sitemaps)**.
4. Dùng ô **Kiểm tra URL** dán trang chủ → **Yêu cầu lập chỉ mục (Request Indexing)**.

### 5. Lưu ý khi vận hành nhiều người dùng thật
- Rate limit trong `api/generate.js` chạy trên bộ nhớ của từng serverless instance để chặn spam tức thời; khi lượng người dùng lớn, bạn nên kết hợp thêm **Upstash Redis** hoặc **Firebase Auth** để giới hạn chặt theo tài khoản/ngày.
- Hãy bật cảnh báo ngân sách (budget alerts) trên Google Cloud / AI Studio để kiểm soát chi phí API.
- Chế độ **Demo** và **Cá nhân (BYOK)** có sẵn ngay trong mục **Cài đặt** để kiểm thử trước khi cấu hình server.
