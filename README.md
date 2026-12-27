# BandUp IELTS

**Luyện tập IELTS và trao đổi cùng cộng đồng.**

Đây là phần giao diện người dùng của BandUp IELTS, phục vụ học viên luyện tập bốn kỹ năng Nghe, Nói, Đọc, Viết; giáo viên tham gia phản hồi bài làm; và quản trị viên quản lý nội dung.

> Chế độ chạy mặc định kết nối API BandUp đang triển khai. Dữ liệu không được thay bằng mock khi API lỗi. Chế độ mock chỉ dùng riêng cho phát triển giao diện với `npm run dev:mock`.

## Mục lục

- [Tính năng chính](#tính-năng-chính)
- [Công nghệ sử dụng](#công-nghệ-sử-dụng)
- [Yêu cầu](#yêu-cầu)
- [Cài đặt](#cài-đặt)
- [Sử dụng](#sử-dụng)
- [Kiểm tra và đóng gói](#kiểm-tra-và-đóng-gói)
- [Cấu trúc dự án](#cấu-trúc-dự-án)

## Tính năng chính

| Đối tượng | Khu vực chức năng |
| --- | --- |
| Khách | Xem thư viện luyện tập, diễn đàn và các trang giới thiệu, liên hệ, trợ giúp. |
| Học viên | Luyện tập bốn kỹ năng IELTS, tham gia diễn đàn, theo dõi lịch sử, mục tiêu học và tài khoản. |
| Giáo viên | Phản hồi bài làm trên diễn đàn, xem lịch sử chấm bài, quản lý tài khoản. |
| Quản trị viên | Quản lý người dùng, giáo viên, ngân hàng câu hỏi, diễn đàn và nội dung trợ giúp. |

Bài thi thử kết hợp nhiều kỹ năng (Mock Tests) hiện đang tắt theo [cấu hình tính năng](src/data/featureFlags.ts).

## Công nghệ sử dụng

| Thành phần | Công nghệ |
| --- | --- |
| Giao diện | React 18, TypeScript |
| Điều hướng | React Router 6 |
| Định dạng giao diện | Tailwind CSS 3.4, CSS |
| Môi trường phát triển và đóng gói | Vite 6 |
| Kiểm thử | Vitest, React Testing Library |
| Xử lý tệp Excel | ExcelJS |

Chi tiết các thư viện nằm trong [package.json](package.json).

## Yêu cầu

- Node.js 22 — cùng phiên bản chính được dùng trong [quy trình CI](.github/workflows/ci.yml).
- npm để cài đặt thư viện và chạy các lệnh của dự án.
- Git nếu tải mã nguồn bằng lệnh `git clone`.

## Cài đặt

1. Tải mã nguồn và chuyển vào thư mục dự án:

   ```sh
   git clone https://github.com/HienNgo0621/BandUp-Frontend.git
   cd BandUp-Frontend
   ```

   Nếu đã có mã nguồn, mở terminal tại thư mục chứa dự án và bắt đầu từ bước 2.

2. Cài đặt thư viện theo tệp khóa phiên bản:

   ```sh
   npm ci
   ```

3. Khởi động máy chủ phát triển:

   ```sh
   npm run dev
   ```

4. Mở **http://localhost:5190/** trên trình duyệt.

## Kết nối backend

Vite chuyển tiếp `/api/v1` đến `https://bandup-be.onrender.com` khi chạy dev/preview. Khi triển khai FE, cấu hình reverse proxy cùng origin cho `/api/v1` (khuyến nghị cookie) hoặc đặt `VITE_API_BASE_URL` đến base API được BE cho phép credential/CORS. BE cần cho phép origin FE thật, và đặt APP_URL đúng domain FE để link email hoạt động. Không lưu tài khoản/mật khẩu vào mã nguồn.

## Sử dụng

### Khám phá ứng dụng

- Truy cập trang chủ tại `/`.
- Mở thư viện bài luyện tập tại `/practice/listening`, `/practice/speaking`, `/practice/reading` hoặc `/practice/writing`.
- Xem diễn đàn tại `/forum`.
- Truy cập `/login` để đăng nhập.

Các khu vực làm việc có kiểm tra đăng nhập và vai trò ở phía giao diện:

| Vai trò | Đường dẫn |
| --- | --- |
| Học viên | `/workspace/student` |
| Giáo viên | `/workspace/teacher` |
| Quản trị viên | `/workspace/admin` |

Xem các tuyến trang khác trong [cấu hình bộ định tuyến](src/app/router.tsx).

## Kiểm tra và đóng gói

| Lệnh | Mục đích |
| --- | --- |
| `npm run typecheck` | Kiểm tra kiểu dữ liệu TypeScript. |
| `npm test` | Chạy bộ kiểm thử. |
| `npm run test:watch` | Chạy kiểm thử và theo dõi thay đổi. |
| `npm run build` | Kiểm tra TypeScript và tạo bản dựng ở chế độ `api`. |
| `npm run preview` | Xem trước bản dựng tại `http://localhost:5190/`. |

Để xem bản dựng trên máy:

```sh
npm run build
npm run preview
```

Khi chạy hoặc xem trước bản dựng, dùng đúng địa chỉ **http://localhost:5190/**, không thay `localhost` bằng `127.0.0.1`.

## Cấu trúc dự án

```text
src/
├── app/           # Bộ định tuyến và kiểm tra quyền truy cập trang
├── assets/        # Tài nguyên giao diện
├── components/    # Các thành phần giao diện dùng chung
├── contexts/      # Các React Context
├── data/          # Dữ liệu tham chiếu, điều hướng và cấu hình tính năng
├── features/      # Các mô-đun chức năng
├── hooks/         # Các React hook dùng chung
├── layouts/       # Bố cục trang công khai và khu vực làm việc
├── pages/         # Các trang giao diện
├── runtime/       # Chế độ chạy và luồng tài khoản phát triển
├── services/      # Xử lý nghiệp vụ, truy cập và lưu trữ dữ liệu
├── styles/        # Các tệp định dạng CSS
├── test/          # Thiết lập và tiện ích kiểm thử
├── types/         # Các kiểu dữ liệu dùng chung
└── utils/         # Các hàm tiện ích
```
