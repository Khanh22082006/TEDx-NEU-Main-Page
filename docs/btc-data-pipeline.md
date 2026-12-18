# [NỘI BỘ BTC] Hướng Dẫn Kỹ Thuật Tiếp Nhận Dữ Liệu Đăng Ký TEDx NEU 2026

> **Lưu ý bảo mật:** Tài liệu này chỉ lưu hành nội bộ Ban Tổ Chức (Ban Kỹ thuật & Công nghệ, Ban Đối ngoại, Ban Hậu cần) và không công khai lên giao diện người dùng bên ngoài.

---

## 1. Tổng Quan Quy Trình Tiếp Nhận

Hệ thống được thiết kế theo mô hình **Serverless Webhook qua Google Apps Script**, kết nối trực tiếp với 1 file Google Sheets của BTC:
1. **Chi phí:** 0đ (Sử dụng hạ tầng miễn phí của Google Workspace).
2. **Quyền truy cập:** Chia sẻ file Google Sheets cho các Trưởng ban trong BTC theo dõi dữ liệu thời gian thực.
3. **Phân luồng 2 sự kiện:**
   - **Sự kiện 1: Triển lãm "RẠN" (Dự kiến 18/12/2026 - B-101/B-102 NEU):**
     - Cấp vé mời QR Check-in cho tất cả người đăng ký hợp lệ (chia theo các khung giờ tham quan).
   - **Sự kiện 2: Sự kiện chính TEDx Talk (Dự kiến 25/12/2026):**
     - Áp dụng cơ chế **Early Bird**: Giới hạn số lượng (ví dụ Top 100 người đăng ký sớm nhất).
     - Script tự động đếm số thứ tự: Nếu người đăng ký nằm trong Top 100, trạng thái là `EARLY_BIRD` và tự động gửi Email kèm Mã QR Vé Early Bird.
     - Từ người thứ 101 trở đi, trạng thái tự động chuyển thành `WAITLIST_REGULAR` (Danh sách chờ đợt vé tiếp theo).

---

## 2. Cấu Trúc Bảng Tính Google Sheets (2 Tabs)

Tạo một Google Sheets mới với tên: `[TEDx NEU 2026] Du_Lieu_Dang_Ky_Chinh_Thuc`.
Tạo 2 Trang tính (Sheets/Tabs) với các cột như sau:

### Tab 1: `TrienLam_RAN`
| Cột | Tên trường | Ý nghĩa |
| :--- | :--- | :--- |
| A | `Timestamp` | Thời gian đăng ký |
| B | `TicketID` | Mã vé tự sinh (VD: `TEDX-RAN-001`) |
| C | `FullName` | Họ và tên người tham dự |
| D | `Email` | Địa chỉ email nhận vé |
| E | `Phone` | Số điện thoại liên hệ |
| F | `Organization` | Sinh viên NEU (kèm Khóa/Viện) hoặc Trường khác |
| G | `TimeSlot` | Khung giờ tham quan (Sáng / Chiều / Tối) |
| H | `QRCodeURL` | Link ảnh mã QR Check-in |
| I | `CheckinStatus` | Trạng thái check-in tại bàn lễ tân (`Chưa check-in` / `Đã vào`) |

### Tab 2: `TEDxTalk_25Dec`
| Cột | Tên trường | Ý nghĩa |
| :--- | :--- | :--- |
| A | `Timestamp` | Thời gian nộp đơn |
| B | `OrderNo` | Số thứ tự nộp đơn (1, 2, 3...) |
| C | `TicketCategory` | Phân loại: `EARLY_BIRD` (nếu <= Quota) hoặc `WAITLIST_REGULAR` |
| D | `TicketID` | Mã vé (VD: `TEDX-EB-042` hoặc `TEDX-WL-108`) |
| E | `FullName` | Họ và tên |
| F | `Email` | Email |
| G | `Phone` | Số điện thoại |
| H | `Organization` | Đơn vị / Trường |
| I | `ReasonToJoin` | Câu hỏi chia sẻ ngắn (nếu có) |
| J | `QRCodeURL` | Link mã QR (Chỉ cấp cho nhóm Early Bird) |
| K | `EmailSent` | Trạng thái gửi mail (`ĐÃ GỬI QR` / `ĐÃ GỬI MAIL CHỜ`) |
| L | `CheckinStatus` | Trạng thái check-in tại ngày 25/12 |

---

## 3. Các Bước Cài Đặt Google Apps Script (3 phút)

1. Mở file Google Sheets vừa tạo.
2. Trên thanh công cụ, chọn **Tiện ích mở rộng (Extensions)** > **Apps Script**.
3. Xóa toàn bộ mã mặc định và dán toàn bộ nội dung từ tệp `scripts/googleAppsScriptWebhook.js` vào.
4. Điều chỉnh biến cấu hình ở đầu file nếu cần:
   ```javascript
   const EARLY_BIRD_QUOTA = 100; // Số suất vé Early Bird
   const SENDER_NAME = "Ban Tổ Chức TEDx NEU 2026";
   ```
5. Bấm **Lưu (Save)** > Bấm nút **Triển khai (Deploy)** ở góc trên bên phải > **Triển khai mới (New deployment)**.
6. Chọn loại: **Ứng dụng web (Web app)**.
   - Mô tả: `TEDx NEU Registration Webhook v1`
   - Thực thi dưới dạng: `Tôi (Tài khoản của bạn)`
   - Ai có quyền truy cập: `Bất kỳ ai (Anyone)` *(Để website gửi dữ liệu được)*.
7. Bấm **Triển khai** > Cho phép cấp quyền truy cập > Sao chép đường dẫn **Web App URL** (Dạng `https://script.google.com/macros/s/.../exec`).
8. Dán đường dẫn Web App URL này vào file `src/data/exhibitionData.js` ở trường `registrationWebhookUrl`.

---

## 4. Quá Trình Kiểm Tra & Quét Check-in Ngày Sự Kiện

- Khi người tham gia đến bàn lễ tân phòng B-101 / B-102 NEU ngày 18/12 hoặc hội trường ngày 25/12:
- Tình nguyện viên mở camera điện thoại quét mã QR trên vé của khách:
  - Mã QR chứa chuỗi: `https://tedxneu.vn/checkin?ticket=TEDX-EB-042`
  - Hoặc dùng App quét QR bất kỳ để đọc chuỗi `TEDX-EB-042`, sau đó đối soát nhanh trên Google Sheets hoặc Web Check-in nội bộ.
