# Firewall P02 trên candidate 8464

## Phạm vi và đường request

- Website ở [https://localhost:8464](https://localhost:8464) và Firewall ở [https://localhost:8464/admin/firewall](https://localhost:8464/admin/firewall).
- Dùng project Compose hiện có `ojt2026_security_rebuild_20261128`. Luồng đi từ gateway Nginx qua frontend, backend và PostgreSQL theo các network `web`, `app`, `data`. Chỉ gateway publish cổng, bind `127.0.0.1:8464`.
- Gateway chạy Nginx 1.30.8, ModSecurity v3.0.17 và OWASP CRS 4.30.0 từ image khóa digest. Chế độ ModSecurity là Detection Only. Nginx rate limiting và danh sách IP chặn của P02 vẫn có hiệu lực riêng.
- Spring Security kiểm role trước controller. Admin xem nhật ký và quản lý cấu hình. Manager nhận tổng số, số lượng theo loại và health. Student và Instructor bị chặn ở UI và API. Cập nhật cấu hình dùng CSRF hiện có và revision để chống ghi đè khi có hai Admin.
- Quy tắc có thể điều chỉnh giới hạn ở catalog `920300` và `1008466`. Log có mã request gateway, rule ID, action, HTTP status thật và X-Trace-Id từ backend nếu có. Event chặn bởi Nginx có thể không có Trace ID backend.
- Audit thô được truyền qua FIFO cục bộ. Chỉ các trường đã cho phép được lưu trong hai file NDJSON luân chuyển. Header, body, query, JWT, cookie và thông tin xác thực không nằm trong các file sự kiện. Trace ID và status được nối bằng request ID với access log đã lọc. UDP cục bộ là cơ chế best effort, nên một số event vẫn có thể thiếu status hoặc Trace ID khi ghép không thành công.
- Backend đọc sự kiện qua mount read-only và ghi chính sách vào volume riêng. Gọi `SELECT 1` để kiểm tra PostgreSQL. Tài khoản, xác thực, volume và schema PostgreSQL giữ nguyên.

## Cập nhật source và triển khai

Lấy `runtime.env` đang dùng từ thư mục private của candidate. Trên máy dựng, đây là thư mục Windows được mô tả trong hồ sơ khôi phục 8464. Dùng đường dẫn Windows thực tới tệp, rồi chạy từ thư mục gốc repo.

```powershell
git pull --ff-only origin codex/security-rebuild-20261128

$cfg = 'ops/security-rebuild/compose.yaml'
$runtimeEnv = 'C:/path/to/existing/runtime.env'
docker compose --env-file $runtimeEnv -f $cfg config --quiet
docker compose --env-file $runtimeEnv -f $cfg build backend frontend gateway
docker compose --env-file $runtimeEnv -f $cfg up -d --no-deps --no-build --wait backend frontend
docker compose --env-file $runtimeEnv -f $cfg up -d --no-deps --no-build --wait gateway
docker compose --env-file $runtimeEnv -f $cfg up -d --no-deps --no-build --force-recreate ids
docker compose --env-file $runtimeEnv -f $cfg ps
```

`git pull` cập nhật source. `docker compose build` dựng image từ checkout, `docker compose pull` chỉ lấy image đã publish vào registry và `docker compose up -d` triển khai container. Lệnh trên giả định các container database và volume TLS hiện tại đang sẵn sàng. IDS gắn lại vào namespace của gateway sau khi thay container. Gateway dùng lại chứng chỉ lab hiện có.

## Xác minh ngày 29/11/2026

| Phạm vi đã chạy | Kết quả |
|---|---|
| HTTPS/TLS và giao diện | TLS 1.3 với CA lab đã biết. Edge đăng nhập thành công bốn role synthetic và mỗi role đọc được một chức năng được cấp quyền. |
| Dashboard và RBAC | Admin xem event, quản lý IP/rule. Manager chỉ nhận tổng hợp, ba endpoint chi tiết trả 403. Student/Instructor nhận 403 và UI chuyển hướng. Anonymous nhận 401. |
| Tín hiệu chẩn đoán | Request chẩn đoán lành tính đến endpoint CSRF trả 204. Rule 1008466 ghi sự kiện. HTTP status, mã request và Trace ID khớp. |
| Phương thức ngoài hợp đồng | Request PROPFIND không có payload tới /login. CRS phát hiện rule 911100 và 949110. Frontend trả 405. |
| Rate limiting | Hai GET hợp lệ tới endpoint probe của candidate trả 200 rồi 429. Event khớp mã request 429. |
| IP denylist | Admin dùng UI thêm IP loopback của gateway. Request kiểm soát trả 200, 403 khi IP bị chặn, và 200 sau khi Admin gỡ IP. Có event 403 khớp. |
| Quản lý rule | Admin tắt rule chẩn đoán rồi bật lại qua UI. Rule ngừng tạo event trong lúc tắt và ghi event sau khi bật lại. |
| False positive | CRS ban đầu gắn cờ PUT hợp lệ của Admin theo rule 911100. Sau khi cấu hình danh sách theo hợp đồng phương thức P02, bốn lần PUT đều 200 và không kích hoạt rule đó. PROPFIND vẫn được phát hiện. |
| Regression | 232 JUnit và 101 Vitest đạt. Oxlint chạy trên source/test, TypeScript, kiểm comment và kiểm UI tối giản đều đạt trong container test. |
| SQL Injection, XSS, Path Traversal | Rule CRS được nạp. Kiểm thử bằng payload các nhóm này là NOT RUN. Điều kiện nghiệm thu để chuyển Blocking chưa đạt. |

Endpoint probe chỉ phục vụ verification của candidate 8464. Rate zone chính của API là `p02_api`. Các bộ đếm Dashboard phản ánh cửa sổ sự kiện đang lưu, gồm cả lần chạy trước khi tinh chỉnh. Chọn thư mục bằng chứng 29/11 khi cần đối chiếu sát lần chạy cuối.

## Rollback

Commit ngay trước thay đổi Firewall là `169984af33dd54de53da1ae23fbdb972dd645475`. Trên chính nhánh đang dùng, tạo commit revert của commit tích hợp WAF, rồi build lại backend và frontend từ cây đã revert. Kiểm tra Compose revert dùng image gateway Nginx trước đó. Chạy lại các bước deploy bên trên với Compose đã revert và xác minh 8464. Database đang chạy tiếp tục được dùng và hai volume WAF có thể giữ để điều tra.

Nếu danh sách IP tự chặn kết nối, ưu tiên Admin từ địa chỉ vẫn được phép hoặc rollback gateway. Docker Desktop có thể ghi một IP NAT đại diện cho nhiều client. Kiểm chứng địa chỉ gateway nhìn thấy trước khi áp dụng denylist. Phân vùng bảo vệ kết nối từ máy trạm. Quyền Docker Admin vẫn có thể truy cập trực tiếp các network nội bộ.

[Tài liệu image OWASP CRS](https://github.com/coreruleset/modsecurity-crs-docker) · [Tham chiếu ModSecurity v3](https://github.com/owasp-modsecurity/ModSecurity/wiki/Reference-Manual-%28v3.x%29)
