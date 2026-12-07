# 5S_HCNSTP — Hệ Thống Theo Dõi Vệ Sinh 5S (BHVS 002/1)

Ứng dụng web quản lý, chấm điểm vệ sinh 5S theo biểu mẫu **BHVS 002/1**, thống kê trực quan tuân thủ 5S, lưu trữ ảnh minh chứng Trước/Sau, phân quyền nhân sự theo phạm vi khu vực (RBAC) và sao lưu đám mây Firestore.

## 1. Xuất bản link dùng chung trên GitHub Pages

Repository đã cấu hình sẵn workflow tự động tại `.github/workflows/deploy-pages.yml`.

1. Tạo repository mới trên GitHub (ví dụ: `5S_HCNSTP`) và đẩy mã nguồn lên nhánh `main` (hoặc dùng nút **Save to GitHub** trực tiếp trên thanh công cụ AI Studio).
2. Vào **Settings → Pages → Build and deployment → Source** và chọn **GitHub Actions**.
3. Sau khi workflow chạy xong (khoảng 1–2 phút), ứng dụng sẽ hoạt động tại:
   `https://<ten-tai-khoan-github>.github.io/5S_HCNSTP/`

## 2. Cấu hình đăng nhập Google cho tên miền GitHub Pages (Bắt buộc)

Để nhân sự đăng nhập Google và đồng bộ dữ liệu Firestore trên link GitHub Pages:

1. Mở [Firebase Console](https://console.firebase.google.com/project/dulcet-buffer-15v9p/authentication/settings) (dự án `dulcet-buffer-15v9p`).
2. Vào **Authentication → Settings → Authorized domains**.
3. Nhấn **Add domain** và thêm tên miền `<ten-tai-khoan-github>.github.io`.
4. Kiểm tra lại tệp `firestore.rules` để đảm bảo phù hợp quy định bảo mật nội bộ trước khi chia sẻ rộng rãi.

## 3. Chạy thử trên máy cá nhân

```bash
npm install
npm run dev
```

Xây dựng bản sản xuất:

```bash
npm run build
```
