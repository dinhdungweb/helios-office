# LV-28 · Đơn đăng ký ca nhiều ca một ngày — 18/12/2026

## Đối chiếu 1Office Trial (chỉ xem, không lưu)

- Form "Tạo mới đơn đăng ký ca": Kiểu đăng ký (Theo ngày cố định / Theo khoảng ngày), Từ ngày, Đến ngày; bảng "Chi tiết đăng ký ca" cột Ngày | Ca, ô Ca chọn nhiều ca dạng chip, có "Nghỉ tuần", "Nghỉ thường/Hủy ca", "Tự động lấy ca"; tên ca kèm "MÃ HH:MM - HH:MM". Đã chọn thử hai ca rồi HỦY BỎ.
- Chi tiết đơn: bảng "Chi tiết" gồm Ngày đăng ký | Ca làm việc | Tổng số giờ | Trạng thái; đơn chờ duyệt hiện "Chờ xác thực" và tổng số giờ 0, đơn đã duyệt hiện "Đã xác thực" và số giờ của ca.
- Cài đặt Đơn đăng ký ca không có quy tắc chặn ngày đã có lịch, nên đơn duyệt ghi đè lịch của ngày đăng ký.

## Thay đổi

- API: đơn đăng ký ca nhận tối đa 10 ngày, mỗi ngày tối đa 10 ca; nhận ba lựa chọn đặc biệt (không chọn cùng ca làm việc); chặn ca trùng giờ trong ngày; bỏ chặn ngày đã có lịch. Duyệt tạo phân ca cá nhân gắn `sourceRequestId` (ẩn khỏi danh sách Phân ca, không mở/rút từ đó); hủy hoặc hoàn duyệt gỡ phân ca. Đơn duyệt trước bản này vẫn gỡ được lịch cũ.
- Web: ô Ca chọn nhiều ca dạng chip; chi tiết đơn theo bốn cột của Trial; popover lịch hiện đúng nhãn lựa chọn đặc biệt.
- Không có migration, không có route mới.

## Kiểm tra

- API: tsc sạch; Jest toàn bộ 2.119/2.119; attendance-requests + shifts 244/244 (sau sửa định dạng ngày); E2E 119/119.
- Web: tsc sạch; eslint không lỗi mới; build đạt. UI policy 113/0. `audit:features --strict` đạt.
- QA local (DB `helios_at38_qa_20261209`):
  - Chọn Hành chính + QA AT31 Ca tối (17:00–21:00): báo "Các ca ngày 18/12/2026 bị trùng giờ làm việc."
  - Tạo ca thử QA_LV28_SOM 05:00–08:00; đơn DKC-2026-000064 chọn QA_LV28_SOM + HC ngày 18/12: chi tiết hiện hai dòng, Chờ xác thực.
  - Duyệt: tạo phân ca "Đăng ký ca theo đơn DKC-2026-000064", Bảng phân ca ngày 18/12 hiện "QA_LV28_SOM + HC".
  - Hủy đơn: phân ca inactive, có `withdrawnAt`; ô 18/12 trở về phân ca có sẵn "QA AT31 Khoảng ngày Safari 0512".
  - Ca thử QA_LV28_SOM đã chuyển lưu trữ.

## Lưu ý phát hành

Nhân viên đăng ký được ca cho cả ngày đã có lịch (giống Trial); lịch theo đơn thắng phân ca cũ hơn và bị gỡ khi hủy/hoàn duyệt. Chưa kiểm tra production.
