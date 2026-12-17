# Bàn giao tích hợp Authentication và Authorization

Nhánh `feat/backend-integration` dùng API cùng origin tại `/api/v1`. Khi phát triển, Vite proxy chuyển tiếp đến `https://bandup-be.onrender.com`. Hợp đồng lấy từ [OpenAPI](docs/backend/openapi.json). Trạng thái allowlist của môi trường kiểm tra dựa trên xác nhận mới nhất của người dùng.

## Kiến trúc trước và sau

| Chế độ | Kiến trúc |
| --- | --- |
| API trước giai đoạn này | `ApiApp` luôn cấp guest cho `AuthContext`. Các route xác thực bị chặn bởi `ApiIntegrationGate`. Transport đã xử lý cookie và refresh single-flight. |
| API sau giai đoạn này | `ApiApp` kiểm tra phiên trước khi mount router và cấp hồ sơ đã xác thực cho `AuthContext`. Adapter xác thực đọc DTO OpenAPI qua transport hiện có. `ProtectedRoute` và `RoleGuard` dùng chung trong cả ba chế độ. |
| Mock | `DevelopmentApp` tiếp tục dùng fixture, repository snapshot, credential và phiên cô lập theo origin phát triển. Register vẫn đi qua luồng kích hoạt cục bộ. |
| Legacy | `AuthProvider`, `authService`, `AppDataProvider` và luồng đăng ký cũ tiếp tục hoạt động trong Legacy Mode. |

API Mode sử dụng `credentials: 'include'` và `cache: 'no-store'`. Cookie HttpOnly do trình duyệt và Backend quản lý. Hồ sơ xác thực nằm trong bộ nhớ. Trong API Mode, shell không tải `AppDataProvider` cũ và các tính năng hoãn tích hợp không lấy fixture hoặc browser storage.

## API và luồng sử dụng

| API dưới `/api/v1` | Luồng |
| --- | --- |
| `POST /auth/login` | Gửi `email` và `password`. Form khóa submit khi request đang chạy và hiển thị lỗi chung hoặc lỗi theo trường. Sau HTTP thành công, gọi `GET /users/me` và kiểm tra ID khớp trước khi cập nhật `AuthContext`. Hướng người dùng về route yêu cầu ban đầu nếu route thuộc role hợp lệ. |
| `POST /auth/register` | Gửi `email` và `password`. Sau khi Backend tạo tài khoản mới, FE thực hiện Login rồi `GET /users/me`. Nếu bước đăng nhập hoặc xác minh phiên lỗi, UI xác nhận tài khoản đã được tạo và cung cấp đường dẫn đăng nhập riêng. First name và Last name vẫn xuất hiện, là trường tùy chọn và có thông báo chưa được lưu. |
| `GET /users/me` | Là nguồn chính thức của ID, profile và role. Khi mở hoặc tải lại trang, router chờ kết quả kiểm tra. Phiên hợp lệ mở trang theo role. Khi Backend xác nhận hết phiên, người dùng trở về guest. Lỗi mạng, timeout, HTTP 5xx hoặc phản hồi sai định dạng hiển thị lỗi kiểm tra phiên và nút thử lại. |
| `POST /auth/refresh` | Transport thực hiện một refresh dùng chung cho các request cùng nhận `401 UNAUTHENTICATED` rồi thử lại request gốc một lần. HTTP 403 giữ nguyên kết quả thiếu quyền. Refresh lỗi mạng hoặc server được trả về cho nơi gọi. |
| `POST /auth/logout` | Nút Sign out hiển thị loading. FE đợi Backend xác nhận rồi bỏ hồ sơ, hủy phạm vi dữ liệu của phiên và về `/`. Lỗi hiển thị trên trang hiện tại, kèm khả năng thử lại. |

### Role và route

| Role Backend | Role FE | Route Workspace |
| --- | --- | --- |
| Guest | `guest` | Route công khai. Truy cập workspace chuyển về `/login`. |
| `STUDENT` | `student` | `/workspace/student/*`. |
| `TEACHER` | `teacher` | `/workspace/teacher/*`. |
| `ADMIN` | `admin` | `/workspace/admin/*`. |

RoleGuard đưa người dùng về workspace của chính họ khi đi vào workspace của role khác. Các trang nghiệp vụ trong workspace tiếp tục hiển thị trạng thái chưa tích hợp. My Account và Settings đọc hồ sơ hiện tại, với trường hợp `displayName` trống hiển thị email. Avatar HTTPS do Backend cung cấp có thể hiển thị trên hồ sơ. Trường hợp thiếu ảnh hoặc ảnh tải lỗi dùng chữ cái đại diện hiện có.

### Đổi tài khoản và request đồng thời

- Login, Register kèm Login và Logout dùng cơ chế chuyển phiên riêng của transport để tránh ghi cookie đồng thời trong cùng runtime.
- Khi bắt đầu chuyển phiên, transport đánh dấu các request cũ hết hiệu lực. Nếu refresh đang chạy, transport chờ nó kết thúc trước khi gửi yêu cầu có thể ghi hoặc xóa cookie. Kết quả cũ, kể cả HTTP 200 hoặc HTTP 401 đến muộn, bị loại và không thể mở refresh mới cho phiên cũ.
- Repository và UI được gắn với phiên bản principal theo ID và role. Thay đổi principal dựng lại shell, query, form và toast. Repository cũ trả về trạng thái đã hủy ngay cả khi được giữ lại và gọi sau khi đổi tài khoản. Browser không được yêu cầu tái sử dụng HTTP cache khi gọi API.

## Phạm vi còn lại và hỗ trợ Backend

- Backend chưa có hợp đồng cho lưu tên lúc đăng ký, chỉnh hồ sơ và avatar, đổi mật khẩu, quên mật khẩu, xác minh email, duyệt hồ sơ Teacher, quản lý người dùng và thông báo. Các điểm vào từ UI vẫn có mặt. `GET /users/me` hỗ trợ đọc hồ sơ. Phiên bản hồ sơ dùng cho workflow ghi của Mock Mode không có trong API hiện tại.
- Practice Catalogue, Practice Attempt, Question Bank và Media Upload có API theo OpenAPI và được hoãn sang giai đoạn nghiệp vụ. Excel Import, Writing, Speaking, Forum và các tính năng nghiệp vụ còn lại tiếp tục ở trạng thái chưa tích hợp.
- Cần tài khoản kiểm thử Teacher và Admin do Backend cấp để xác minh phân quyền qua trình duyệt. Register công khai chỉ tạo Student. Khi triển khai FE ở origin khác, cần xác minh lại proxy, allowlist và cấu hình cookie thực tế cho origin đó.
- OpenAPI mô tả logout xóa cookie của trình duyệt và token đã sao chép còn hiệu lực tới khi hết hạn. Đồng bộ giao diện và thứ tự ghi cookie giữa nhiều tab nằm ngoài phạm vi cơ chế chuyển phiên trong một runtime. Nếu cần thu hồi phiên toàn thiết bị, Backend cần cung cấp hợp đồng hỗ trợ.
- Sau timeout, FE có thể thiếu xác nhận cho một thao tác mà Backend đã xử lý. Form không tự gửi lại Register. Kiểm tra tình trạng tài khoản bằng Login trước khi quyết định đăng ký lại. Nếu Login đã đặt cookie nhưng profile chưa xác minh được, UI giữ nguyên form và người dùng có thể thử lại.

## Kiểm thử tự động

| Tệp | Kịch bản |
| --- | --- |
| [apiRuntime.test.tsx](src/runtime/__tests__/apiRuntime.test.tsx) | Login thành công và chờ profile, submit trùng, sai thông tin, 403, lỗi mạng, profile khác ID, Register rồi Login, trùng email, Register thành công nhưng Login thất bại, restore phiên và refresh, guest/protected route, phân quyền ba role, lỗi refresh mạng/server, logout thất bại rồi thành công, đổi tài khoản, bỏ qua mock session, không ghi storage, giữ các tính năng chưa tích hợp và hồi quy form Mock/Legacy. |
| [apiAuthService.test.ts](src/services/auth/__tests__/apiAuthService.test.ts) | DTO thiếu/sai role, trạng thái hoặc dữ liệu hồ sơ, projection thiếu displayName, login timeout, đọc hồ sơ đúng phạm vi và từ chối request cũ sau đổi principal. |
| [apiTransport.test.ts](src/services/http/__tests__/apiTransport.test.ts) | Bổ sung HTTP 403 trên protected API, logout khi refresh đang chờ với nhiều kết quả, response HTTP 200/401 sau đổi tài khoản và response của request retry sau logout. Suite hiện có kiểm tra nhiều 401 cùng dùng một refresh, 401 refresh và hủy riêng một waiter. |

Tất cả test xác thực API dùng fetch giả lập. Xác nhận kết nối, Login, Cookie và Refresh trực tiếp với Backend thật là kết quả baseline do người dùng cung cấp. Giai đoạn này chưa chạy lại luồng trình duyệt bằng tài khoản Render thật.

| Lệnh | Kết quả |
| --- | --- |
| `npm run typecheck` | Pass. |
| `npm run test` | Pass 800/800 test trong 65 tệp. |
| `npm run build` | Pass, Mock Mode. |
| `npm run build:api` | Pass, API Mode. |

Vitest phát cảnh báo future flags của React Router. Hai bản build phát cảnh báo Vite về chunk lớn hơn 500 kB.

## Checklist kiểm thử trên Backend thật

1. Chạy `npm run dev:api` và mở **http://localhost:5190**. Trong DevTools Network, quan sát đường dẫn `/api/v1/*`. Dùng tài khoản kiểm thử do người dùng nhập. Khi Render khởi động lại sau thời gian rảnh, kiểm tra trạng thái chờ của UI.
2. Dùng trình duyệt hoặc hồ sơ trình duyệt sạch, mở `/workspace/admin/question-bank`. Chờ xác minh phiên rồi xác nhận trang chuyển tới Login. Nhập sai mật khẩu, kiểm tra thông báo lỗi và kiểm tra lần đăng nhập đó chỉ gọi một POST Login.
3. Đăng nhập bằng từng role có sẵn. Kiểm tra Login rồi `/users/me`, workspace tương ứng và My Account. Thử route Admin với Student, Teacher và Admin. Student và Teacher phải được đưa về workspace của chính họ. Admin thấy trạng thái chưa tích hợp của Question Bank.
4. Đăng ký với email kiểm thử chưa dùng. Kiểm tra chỉ email và mật khẩu được gửi, Register trả 201, Login được gọi tiếp và `/users/me` trả Student. Thử lại email đó sau khi đăng xuất để kiểm tra HTTP 409, và xác nhận không phát sinh POST Login từ lần đăng ký bị từ chối.
5. Tải lại workspace để kiểm tra restore. Hết hạn chờ hoặc xóa riêng cookie access trong DevTools của phiên kiểm thử, giữ cookie refresh rồi tải lại. Xác nhận Network theo thứ tự `/users/me` → `/auth/refresh` → `/users/me`. Lặp lại với cả hai cookie đã hết hạn hoặc được xóa để kiểm tra guest.
6. Tắt mạng trong DevTools rồi tải lại protected route. Xác nhận UI báo lỗi kiểm tra phiên và giữ URL. Bật lại mạng và bấm Check session again.
7. Đăng xuất từ các vị trí Sign out trên desktop và thiết bị nhỏ. Xác nhận UI chờ Backend, về trang chủ sau xác nhận và không khôi phục phiên sau khi refresh. Khi mạng tắt lúc bấm Sign out, xác nhận lỗi và thử lại sau khi bật mạng.
8. Dùng cùng tab để đăng xuất tài khoản A và đăng nhập tài khoản B. Xác nhận tên, email và workspace chỉ thuộc B. Kiểm tra cookie có cờ HttpOnly và localStorage/sessionStorage không chứa password, token hoặc bản ghi phiên API. Tránh sao chép giá trị cookie vào log hoặc ảnh bàn giao.
9. Kiểm tra Forgot password, Change password, Save changes, Teacher application và Account Management. Các điểm vào phải dẫn tới thông báo chưa tích hợp đúng ngữ cảnh. Kiểm tra riêng Mock Mode bằng `npm run dev` và Legacy Mode bằng `npm run dev:legacy`.

## Tệp bàn giao

| Loại | Tệp |
| --- | --- |
| Tạo mới | [apiAuthService.ts](src/services/auth/apiAuthService.ts), [useSignOut.ts](src/hooks/useSignOut.ts), [apiAuthService.test.ts](src/services/auth/__tests__/apiAuthService.test.ts), báo cáo này. |
| Runtime, route và provider | [ApiApp.tsx](src/runtime/ApiApp.tsx), [AccountFlowGate.tsx](src/runtime/AccountFlowGate.tsx), [router.tsx](src/app/router.tsx), [RepositoryIntegrationContext.tsx](src/contexts/RepositoryIntegrationContext.tsx), [provider.ts](src/services/repositories/provider.ts), [revisionAccess.ts](src/services/repositories/revisionAccess.ts). |
| Transport và types | [apiTransport.ts](src/services/http/apiTransport.ts), [httpTransport.ts](src/services/http/httpTransport.ts), [auth.ts](src/types/auth.ts), [user.ts](src/types/user.ts). |
| Trang và shell | [LoginPage.tsx](src/pages/LoginPage.tsx), [StudentRegistrationForm.tsx](src/pages/StudentRegistrationForm.tsx), [ProfilePage.tsx](src/pages/ProfilePage.tsx), [WorkspacePages.tsx](src/pages/WorkspacePages.tsx), [AccountAvatar.tsx](src/components/account/AccountAvatar.tsx), [AccountSecurityPanel.tsx](src/components/account/AccountSecurityPanel.tsx), [AppHeader.tsx](src/components/layout/AppHeader.tsx), [AppSidebar.tsx](src/components/layout/AppSidebar.tsx), [MobileNav.tsx](src/components/layout/MobileNav.tsx), [NotificationMenu.tsx](src/components/layout/NotificationMenu.tsx). |
| Test chỉnh sửa | [apiRuntime.test.tsx](src/runtime/__tests__/apiRuntime.test.tsx), [apiTransport.test.ts](src/services/http/__tests__/apiTransport.test.ts). |

## Đề xuất cho Practice Catalogue

Tích hợp các GET `/practice/tests`, `/practice/tests/{testId}`, `/practice/sections` và `/practice/sections/{sectionId}` qua repository hiện có. Chuyển DTO sang view model của danh mục và giữ bộ lọc, phân trang, loading, empty và error theo UI cũ. Kiểm thử guest lẫn Student. Danh mục vẫn mở cho guest, còn `myLastAttempt` là dữ liệu theo phiên và phải dùng phạm vi tài khoản. Backend có thể trả danh mục như guest khi access cookie hết hạn mà không trả HTTP 401. Cần chốt cách tái xác minh phiên trước khi đọc kết quả cá nhân hóa của Student. Các thao tác làm bài thuộc giai đoạn Practice Attempt.
