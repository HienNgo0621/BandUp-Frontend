# BandUp IELTS Frontend

BandUp IELTS Frontend là ứng dụng web giúp học viên luyện Reading và Listening, xem lại kết quả và theo dõi tiến độ học IELTS. Dự án cung cấp trang công khai, diễn đàn và workspace riêng cho Student, Teacher / Volunteer và Admin.

## Công nghệ sử dụng

| Nhóm | Công nghệ |
| --- | --- |
| Giao diện và định tuyến | React 18, TypeScript 5.7, React Router 6 |
| Build và CSS | Vite 6, Tailwind CSS 3.4, PostCSS, Autoprefixer |
| Nhập và xuất mẫu Excel | ExcelJS 4.4, dùng cho Question Bank trong Mock Mode |
| Kiểm thử | Vitest 3, React Testing Library, jsdom |
| Dữ liệu | `localStorage` và `sessionStorage` cho dữ liệu và phiên cục bộ. IndexedDB lưu minh chứng hồ sơ Teacher / Volunteer. API Mode lấy phiên, hồ sơ và danh mục luyện tập qua HTTP từ Backend riêng. |

## Tính năng chính

- **Trang công khai và workspace** có điều hướng theo vai trò Student, Teacher / Volunteer và Admin, cùng bố cục cho desktop và mobile.
- **Học tập trong Mock Mode** có danh mục Reading/Listening, làm và nộp bài, xem đáp án, tiếp tục bài đang làm, xem lịch sử, mục tiêu và tiến độ học tập.
- **Cộng đồng và quản trị trong Mock Mode** có bài viết, bình luận và báo cáo trên diễn đàn, lịch sử chấm của Teacher, duyệt hồ sơ tình nguyện viên, quản lý tài khoản và soạn đề trong Question Bank. Question Bank hỗ trợ nhập câu hỏi từ tệp `.xlsx`.
- **Tài khoản trong API Mode** hỗ trợ đăng ký Student, đăng nhập, khôi phục và làm mới phiên, đăng xuất, phân quyền workspace và xem hồ sơ. Các màn hình nghiệp vụ chưa kết nối hiển thị trạng thái chưa tích hợp.
- **Practice Catalogue trong API Mode** hiển thị danh sách và chi tiết bộ đề, section Reading/Listening, bộ lọc và phân trang theo Backend.

## Cấu trúc thư mục

```text
.
├── src/
│   ├── main.tsx                 # Điểm vào React
│   ├── App.tsx                  # Chọn chế độ chạy
│   ├── app/                     # Router và route guard
│   ├── runtime/                 # Khởi tạo API, Mock và Legacy
│   ├── contexts/                # Context xác thực, dữ liệu và repository
│   ├── hooks/                   # Truy cập context, query và mutation
│   ├── pages/                   # Trang công khai và workspace
│   ├── layouts/                 # Bố cục cấp route
│   ├── components/              # Giao diện dùng chung, bài thi và tài khoản
│   ├── features/question-bank/   # Soạn đề, xem trước và nhập Excel
│   ├── services/
│   │   ├── auth/                 # Luồng xác thực
│   │   ├── http/                 # HTTP transport và refresh phiên
│   │   ├── domain/               # Kiểu dữ liệu và quy tắc nghiệp vụ
│   │   ├── repositories/         # Truy cập dữ liệu
│   │   └── storage/              # Lưu và di chuyển dữ liệu cục bộ
│   ├── data/                    # Nội dung tĩnh và cấu hình điều hướng
│   ├── types/                   # Kiểu dữ liệu của ứng dụng
│   ├── styles/                  # Design tokens và CSS từ prototype v10
│   └── test/                    # Thiết lập và tiện ích kiểm thử
├── docs/
│   ├── backend/                 # Bản OpenAPI và ghi chú Backend cục bộ
│   └── integration/             # Báo cáo tích hợp Backend và checklist thủ công
├── reference/                   # Prototype và tài liệu tham chiếu cục bộ
├── index.html                   # Điểm vào HTML
├── package.json                 # Scripts và dependencies
├── package-lock.json
├── vite.config.ts               # Dev server, build và proxy
├── vitest.config.ts             # Môi trường kiểm thử
├── tsconfig*.json
├── tailwind.config.cjs
└── postcss.config.cjs
```

Tài liệu tích hợp nằm trong `docs/integration/` và `docs/backend/`. Cấu hình Git hiện bỏ qua `docs/` và `reference/`, nên các tài liệu cục bộ có thể chưa có trong bản clone. Các test đơn vị và tích hợp nằm cạnh mã nguồn hoặc trong thư mục `__tests__`.

## Yêu cầu môi trường và cài đặt

- **Git** để clone repository.
- **Node.js 20.19+ hoặc 22.12+** và **npm 10+** là mức khuyến nghị để chạy các script.

```bash
git clone https://github.com/HienNgo0621/BandUp-Frontend.git
cd BandUp-Frontend
npm ci
```

### Biến môi trường

Clone mới có thể chạy bằng giá trị mặc định trong mã nguồn. Khi cần ghi đè cấu hình API cục bộ, khai báo biến sau trong `.env.api.local`.

| Tên biến | Bắt buộc | Mục đích |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Không | Đường dẫn gốc cùng origin cho request của API Mode. Khi đổi đường dẫn, cập nhật proxy tương ứng. |

### Chạy ứng dụng

| Chế độ | Lệnh | Địa chỉ | Khi nào dùng |
| --- | --- | --- | --- |
| Mock | `npm run dev` | `http://localhost:5190` | Phát triển giao diện và kiểm thử nghiệp vụ với dữ liệu mẫu lưu trong trình duyệt. |
| API | `npm run dev:api` | `http://localhost:5190` | Kiểm thử tài khoản, luyện tập và Admin Question Bank với Backend. |
| Legacy | `npm run dev:legacy` | `http://localhost:5173` | Kiểm thử luồng tài khoản và dữ liệu cục bộ của runtime cũ. |

Mock Mode cũng chạy được ở `http://localhost:3000` bằng `npm run dev:3000`. Dữ liệu Mock được lưu riêng theo origin. Khi chuyển giữa Mock và API trên cổng 5190, dừng server đang chạy trước. Dùng đúng hostname `localhost` cho Mock Mode.

### Kiểm tra và build

```bash
npm run typecheck
npm run test
npm run build
npm run build:api
```

`npm run build` tạo bản Mock. `npm run build:api` tạo bản API. Cả hai ghi vào `dist/`. Dùng `npm run preview` và mở `http://localhost:5190` để kiểm tra bản build gần nhất. Để triển khai bản API, môi trường hosting cần phục vụ các route React qua `index.html` và chuyển tiếp `/api` đến Backend. Kiểm tra cấu hình origin và cookie trên môi trường triển khai.

Các test xác thực API dùng fetch giả lập và chạy độc lập với Render. Dùng `npm run test:watch` để chạy lại test khi sửa mã nguồn.

## Hướng dẫn sử dụng

| Màn hình | Đường dẫn |
| --- | --- |
| Trang chủ và thông tin | `/`, `/about`, `/help` |
| Tài khoản | `/login`, `/signup`, `/register/student` |
| Student | `/workspace/student`, `/workspace/student/practice/reading`, `/workspace/student/practice/listening` |
| Teacher / Volunteer | `/apply`, `/workspace/teacher`, `/workspace/teacher/grading-history` |
| Admin | `/workspace/admin`, `/workspace/admin/question-bank`, `/workspace/admin/applications` |

**Mock Mode.** Mở `/register/student`, tạo tài khoản bằng dữ liệu mẫu rồi kích hoạt cục bộ tại `/verify`. Sau khi đăng nhập, vào workspace Student để chọn Reading hoặc Listening, làm bài và xem kết quả.

**API Mode.** Server Vite chuyển tiếp `/api` đến Backend tại `https://bandup-be.onrender.com`. Sau khi đăng ký bằng email và mật khẩu, frontend đăng nhập riêng và dùng hai trường tên tùy chọn để cập nhật tên hiển thị. Dùng tài khoản do Backend cấp để kiểm thử Teacher và Admin.

| Endpoint dưới `/api/v1` | Hành vi trên frontend |
| --- | --- |
| `POST /auth/register` | Tạo tài khoản Student. |
| `POST /auth/login` | Đăng nhập bằng email và mật khẩu. Backend đặt cookie HttpOnly. |
| `GET /users/me` | Đọc hồ sơ và role sau khi đăng nhập hoặc tải lại trang. |
| `PATCH /users/me` | Cập nhật tên hiển thị từ My Account hoặc sau khi tạo tài khoản. |
| `POST /auth/refresh` | Dùng chung một request refresh khi các request đồng thời nhận `401 UNAUTHENTICATED`. |
| `POST /auth/logout` | Đăng xuất và xóa trạng thái người dùng trên frontend sau khi Backend xác nhận. |

Khách mở workspace được đưa đến `/login`. Người dùng mở workspace thuộc role khác được đưa về workspace của mình. Xem checklist dành cho tài khoản Backend thật trong [báo cáo tích hợp Authentication](docs/integration/AUTH_INTEGRATION.md).

Mở `/practice/reading` hoặc `/practice/listening` để xem **Sections** và **Full tests**. Tài khoản Student có thể bắt đầu bài từ chi tiết Catalogue, nộp để nhận điểm Backend và mở lại kết quả từ `/workspace/student/history`. [Practice Catalogue](docs/integration/PRACTICE_CATALOG_INTEGRATION.md) · [Practice Attempt & Results](docs/integration/PRACTICE_ATTEMPT_INTEGRATION.md)

Tại `/workspace/admin/question-bank`, Admin quản lý đề Reading/Listening và các section Writing/Speaking độc lập. API Mode hỗ trợ tải ảnh/audio và xem trước, sửa lỗi ô Excel. Thao tác áp dụng cả workbook vào bản nháp đang chờ contract. [Excel và Media](docs/integration/IMPORT_MEDIA_INTEGRATION.md)

Trong API Mode, My Account lưu tên hiển thị. Catalogue Writing/Speaking đọc prompt, còn Forum hỗ trợ đọc bài nộp, bình luận và vote theo quyền. Đổi mật khẩu, quản lý tài khoản và luồng nộp Writing/Speaking còn các phần cần Backend hỗ trợ. [Báo cáo tích hợp](docs/integration/FINAL_INTEGRATION_REPORT.md)
