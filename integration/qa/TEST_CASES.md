# OJT2026 · Bộ kiểm thử người dùng

Áp dụng cho bản tích hợp tại [lab cổng 8465](https://ojt.localhost:8465/). Dùng seed demo và một phiên riêng cho mỗi vai trò. Xem cách chạy tự động trong [hướng dẫn](../README.md).

| Mã | Vai trò và thao tác | Điều kiện đạt | Bằng chứng |
|---|---|---|---|
| WEB-01 | Khách mở trang đăng nhập. Bộ thử đọc API danh sách tài khoản trong cùng phiên khách. | Trang đăng nhập HTTP 200, API 401, Gateway trả mã yêu cầu và header an toàn được kiểm tra. | JSON, ảnh trang đăng nhập. |
| WEB-02 | Quản trị đăng nhập, mở Khóa học & Phòng học. | API danh mục HTTP 200, môn fixture `JAVA101` hiện trong bảng. | JSON, ảnh danh mục đã tải. |
| WEB-03 | Quản lý đăng nhập, mở và tải lại Tổng quan. Bộ thử đọc API danh sách tài khoản với quyền quản lý. | API tổng quan HTTP 200, biểu đồ tải xong, API danh sách tài khoản 403. | JSON, ảnh dashboard đã tải. |
| WEB-04 | Giảng viên `gv01` mở Lớp học phụ trách. | API hồ sơ và lớp đều 200. Yêu cầu danh sách có bộ lọc giảng viên khớp hồ sơ. Thẻ `DEMO-JAVA101` hiển thị. | JSON mã lớp fixture, ảnh danh sách. |
| WEB-05 | Học viên `sv01` mở hồ sơ. Bộ thử đọc API quản trị trong phiên học viên. | Hồ sơ hiện mục Thông tin học vụ, API hồ sơ 200 và API danh sách tài khoản 403. | JSON, ảnh hồ sơ demo. |
| SEC-01 | Bộ thử mô phỏng yêu cầu đăng xuất bị thiếu CSRF của phiên học viên. | Yêu cầu bị từ chối 403, hồ sơ của phiên hiện tại vẫn trả 200. | Hai mã HTTP và hai mã yêu cầu trong JSON. |
| SEC-02 | Học viên dùng nút Đăng xuất rồi mở lại dữ liệu cá nhân. | API đăng xuất 204, trang đăng nhập hiện lại, API dữ liệu cá nhân 401. | JSON, ảnh sau đăng xuất. |
| SEC-03 | Chạy phép thử giao thức cục bộ bằng một GET trang chủ có User-Agent rỗng. | HTTP 200 trong DetectionOnly, Gateway ghi rule 920330 cùng mã yêu cầu. | `waf-results.json` chứa trích đoạn curl, log access và log rule. |
| MAN-01 | Quản trị tạo và sửa một môn học mẫu, tải lại trang. | Danh mục phản ánh thay đổi và giữ dữ liệu sau tải lại. | Ảnh trước và sau, mã phản hồi nghiệp vụ. NOT RUN trong lượt bàn giao. |
| MAN-02 | Học viên dùng lớp demo còn chỗ để kiểm tra đăng ký, thời khóa biểu và luồng hủy nếu điều kiện thời hạn cho phép. | UI phản ánh trạng thái phù hợp với danh sách lớp và thời khóa biểu. | Ảnh các trạng thái và mã phản hồi. NOT RUN trong lượt bàn giao. |
| MAN-03 | Giảng viên mở lớp demo đúng quyền, kiểm tra điểm danh, kết quả và luồng xác nhận bằng dữ liệu mẫu. | UI phản ánh các trạng thái nghiệp vụ, quyền phù hợp với vai trò. | Ảnh trạng thái đã xác nhận và trace. NOT RUN trong lượt bàn giao. |

Chấm PASS khi cả hành vi và bằng chứng từng hàng khớp. Chấm FAIL khi hiện tượng trái dự kiến, PARTIAL nếu một phần ca đã xác minh nhưng thiếu điều kiện hoặc bằng chứng, NOT RUN nếu chưa thực hiện. Với thao tác ghi thủ công, dùng dữ liệu thử riêng và ghi lại những thay đổi để nhóm SE đối chiếu.
