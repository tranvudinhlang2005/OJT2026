# OJT2026 · Tích hợp Security Gateway

Bộ nguồn dành cho hai SE. Backend và Frontend lấy từ `develop` tại `c58b3f32d8d431e4dcffdb822167b73190005849`. Backend có thay đổi gần nhất tại `d98ec9ed0cce211effd28c7c92a1544b51b31c77`. Phần tích hợp bổ sung Gateway độc lập và sửa hiển thị lớp giảng viên tại `FE/src/services/instructorService.ts`.

## Khởi động trên Windows

Cần Docker Desktop chạy Linux containers có Docker Compose v2, PowerShell 7, Git for Windows có OpenSSL. Cần Chrome, Node.js 22.12+ và npm nếu chạy bộ Chrome tự động. Mở PowerShell tại thư mục chứa `BE/`, `FE/` và `integration/`.

```powershell
pwsh -NoProfile -File ./integration/start-lab.ps1
```

Lệnh trên dành cho bộ Compose tích hợp trong `integration/`. Bộ Compose ở thư mục gốc là luồng phát triển riêng. Script kiểm tra Docker Linux containers, quyền sở hữu project, cổng loopback và xung đột subnet trước khi tạo runtime. URL chỉ được in khi các service sẵn sàng và demo seed đã chạy xong.

Nếu có lab khác đang chạy, dùng một checkout riêng và chọn cả ba giá trị còn trống.

```powershell
pwsh -NoProfile -File ./integration/start-lab.ps1 -ProjectName ojt2026_docker_replay_retest_20261201 -HttpsPort 8467 -ApiSubnet 172.31.248.0/24
```

Ví dụ này mở tại `https://ojt.localhost:8467/`. Thêm `-NoCache` cho lượt cần build lại sạch. Gateway vẫn giữ cùng hostname chứng chỉ và kiểm tra theo cổng đã chọn. Giữ đúng project, cổng và subnet khi chạy lại từ cùng checkout. Các script QA bên dưới dùng thiết lập mặc định 8465.

Mở [ứng dụng qua Gateway](https://ojt.localhost:8465/). Cổng 8465 chỉ bind trên `127.0.0.1`. Chứng chỉ tự ký có SAN `ojt.localhost`, được tạo cục bộ trong `integration/.runtime/tls-ojt`. Với Chrome thủ công, áp dụng quy trình tin cậy chứng chỉ nội bộ của máy kiểm thử. Bộ tự động xác minh bằng SPKI của chứng chỉ lab trong Chromium profile tạm. Giữ nguyên cấu hình xác minh TLS của các trang khác.

Stack Compose `ojt2026_se_gateway_20261130` tự build Gateway, BE và FE. Backend chạy Flyway trên PostgreSQL lab trước khi seed dữ liệu mẫu. Kiểm tra Docker Desktop nếu cổng 8465 hoặc subnet `172.31.246.0/24` bị trùng. Runtime tạo bí mật DB/JWT và khóa TLS trong `integration/.runtime`. Giữ thư mục runtime cục bộ và giữ volume PostgreSQL nếu cần dữ liệu giữa các lượt chạy. Để tạm dừng riêng lab, chọn Compose project đúng tên trong Docker Desktop và nhấn Stop.

## Kiểm tra

Tài khoản mẫu dùng trong lab gồm `admin`, `manager`, `gv01`, `sv01`. Dùng mật khẩu demo do nhóm SE cấp cho bộ seed. Mỗi lần chạy dùng thư mục đầu ra mới.

```powershell
npm ci --prefix FE
npm run verify --prefix FE
$env:OJT_DEMO_PASSWORD = Read-Host 'Mật khẩu tài khoản demo' -MaskInput
node integration/qa/smoke.mjs ./qa-evidence/run-01/browser
Remove-Item Env:OJT_DEMO_PASSWORD
pwsh -NoProfile -File ./integration/qa/verify-waf.ps1 -OutputDirectory ./qa-evidence/run-01/gateway
```

[Ma trận kiểm thử và thao tác thủ công](qa/TEST_CASES.md). Chrome xuất ảnh và JSON theo ca. Tập lệnh WAF gửi một GET tới hostname lab cố định, lưu phần curl liên quan cùng bản ghi Gateway khớp mã. Gửi báo lỗi cho SE kèm mã ca, thời gian UTC, mã HTTP, `X-WAF-Request-Id`, `X-Trace-Id` nếu có và ảnh. Loại thông tin xác thực trước khi chia sẻ.

## Luồng và giới hạn

`Chrome → HTTPS Gateway → /api/* đến Spring Boot; các đường dẫn khác đến Frontend`. Gateway đặt lại thông tin chuyển tiếp, và Spring Boot chỉ tin địa chỉ proxy của lab. PostgreSQL chỉ nằm trên mạng dữ liệu nội bộ. Web dùng một origin và giữ cơ chế cookie/CSRF của Backend.

Gateway dùng CRS 4.30.0 ở PL1 và DetectionOnly. Console Gateway ghi request ID, status, Backend trace ID và danh sách rule match khi có. Dữ liệu phiên bản lab phục vụ kiểm chứng tích hợp. Dashboard WAF, API Events, IP Denylist và Filtered Audit Evidence thuộc hồ sơ Candidate hoặc thiết kế riêng. Sử dụng dữ liệu mẫu cho các lần chạy lại.
