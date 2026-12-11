// AT-40: the Chấm công → Import kinds (1Office Trial order and wording), shared by the toolbar menu,
// the import page title and its instructions.
import type { ReactNode } from "react";

export type TimesheetImportType = "attendance-punches" | "attendance-workdays" | "attendance-punch-logs" | "attendance-overtime-hours" | "attendance-day-fields";

type Kind = {
  title: string;
  file: string;
  failed: string;
  columns: string[];
  notes: ReactNode[];
  done: (result: Record<string, number>) => string;
  // AT-40: the file has no fixed headers; the user maps each field to a column of their own file.
  mapping?: boolean;
};

const DAY_COLUMNS = ["Cột A: Số thứ tự", "Cột B: Mã chấm công hoặc mã nhân sự", "Cột C: Họ và tên nhân sự", "Cột D: Phòng ban nhân sự", "Cột E: Tháng (MM/YYYY)"];
const CODE_NOTE = "Mã chấm công/mã nhân sự là cột bắt buộc nhập, và phải tồn tại trong hệ thống, trong phạm vi bạn được sửa chấm công. Hệ thống sẽ ưu tiên mã chấm công trước.";

// Menu order and wording follow 1Office Trial's Import menu.
export const TIMESHEET_IMPORTS: Record<TimesheetImportType, Kind> = {
  "attendance-punches": {
    title: "Import chốt vân tay",
    file: "mau-import-chot-van-tay.xlsx",
    failed: "Không import được chốt vân tay.",
    columns: [...DAY_COLUMNS, "Cột F đến cột AJ: Giờ chốt vân tay của từng ngày 1 đến 31"],
    notes: [
      CODE_NOTE,
      "Mỗi ô nhập các giờ chốt cách nhau bởi dấu cách, định dạng Giờ:phút:giây hoặc Giờ:phút, ví dụ 07:58 17:05:30.",
      "Thêm V (vào) hoặc R (ra) ngay sau giờ để phân loại chốt, ví dụ 07:58V 17:05R. Không có V/R thì hệ thống tự ghép vào/ra.",
      "Ngày có dữ liệu trong file: toàn bộ chốt vân tay cũ của ngày đó bị xoá và thay bằng dữ liệu trong file.",
      "Điền x để xoá hết chốt vân tay của ngày đó. Để trống thì giữ nguyên.",
      "Tháng đã chốt không import được. Chốt vân tay xoá ở đây có thể được thêm lại nếu máy chấm công đồng bộ lại cùng giờ đó."
    ],
    done: (result) => `Đã import ${result.punches ?? 0} lần chốt của ${result.people ?? 0} nhân sự (xoá ${result.removed ?? 0} lần chốt cũ); bảng chấm công đang được tính lại.`
  },
  "attendance-workdays": {
    title: "Import công ngày",
    file: "mau-import-cong-ngay.xlsx",
    failed: "Không import được công ngày.",
    columns: ["Cột A: Số thứ tự của công import", "Cột B: Mã nhân sự cần import công ngày", "Cột C: Họ và tên nhân sự", "Cột D: Phòng ban nhân sự", "Cột E: Tháng của công (MM/YYYY)", "Cột F đến cột AJ: Công làm việc tương ứng của từng ngày 1 đến 31"],
    notes: [
      "Mã nhân sự là cột bắt buộc nhập, và phải tồn tại trong hệ thống, trong phạm vi bạn được sửa chấm công.",
      <>Công của từng ngày làm việc chỉ được phép nhập số (0 đến 3), ký hiệu x hoặc bỏ trống. Trong đó:<br />+ Nếu nhập số, hệ thống sẽ cập nhật số công ngày hôm đó tương ứng với số bạn nhập<br />+ Nếu điền x, hệ thống sẽ hiểu ngày hôm đó nhân sự nghỉ không lý do<br />+ Nếu để trống, hệ thống sẽ bỏ qua mà không cập nhật công của ngày hôm đó. Công ngày hôm đó vẫn giữ nguyên giá trị ở bảng chấm công.</>,
      "Công import được ghi như HR sửa tay: ô hiện dấu sửa tay, có thể “Bỏ sửa tay” từng ngày. Tháng đã chốt không import được."
    ],
    done: (result) => `Đã import ${result.days ?? 0} ngày công của ${result.people ?? 0} nhân sự; bảng chấm công đang được tính lại.`
  },
  "attendance-punch-logs": {
    title: "Import chốt vân tay (Máy chấm công)",
    file: "mau-import-log-van-tay.xlsx",
    failed: "Không import được log vân tay.",
    columns: ["Cột A: Số thứ tự", "Cột B: Mã chấm công", "Cột C: Họ và tên nhân sự", "Cột D: Phòng ban nhân sự", "Cột E: Thời gian chốt vân tay (Ngày/tháng/năm Giờ:phút:giây)", "Cột F: Mã máy chấm công", "Cột G: Địa chỉ IP của máy", "Cột H: Loại chốt (V: vào, R: ra)"],
    notes: [
      CODE_NOTE + " Mã chấm công có tiền tố mã máy được tìm theo cột Mã máy.",
      "Thời gian chốt nhập dạng 20/01/2026 08:30:25.",
      "Loại chốt để trống thì lấy theo loại của máy chấm công (máy chỉ vào / chỉ ra); máy chấm cả vào và ra thì hệ thống tự ghép.",
      "Mỗi dòng là một lần chốt và được thêm vào log. Lần chốt trùng nhân sự và trùng thời gian đã có sẽ bỏ qua.",
      "Tháng đã chốt không import được."
    ],
    done: (result) => `Đã thêm ${result.punches ?? 0} lần chốt từ ${result.rows ?? 0} dòng (bỏ qua ${result.duplicated ?? 0} dòng trùng); bảng chấm công đang được tính lại.`
  },
  "attendance-overtime-hours": {
    title: "Import số giờ làm thêm theo ngày",
    file: "mau-import-gio-lam-them.xlsx",
    failed: "Không import được số giờ làm thêm.",
    columns: [...DAY_COLUMNS, "Cột F đến cột AJ: Số giờ làm thêm thực tế của từng ngày 1 đến 31"],
    notes: [
      CODE_NOTE,
      <>Số giờ làm thêm của từng ngày chỉ được phép nhập số (0 đến 24, tối đa 2 chữ số thập phân), ký hiệu x hoặc bỏ trống. Trong đó:<br />+ Nếu nhập số, hệ thống sẽ cập nhật số giờ làm thêm thực tế ngày hôm đó<br />+ Nếu điền x, ngày hôm đó không có giờ làm thêm<br />+ Nếu để trống, hệ thống sẽ bỏ qua, số giờ làm thêm ngày hôm đó giữ nguyên.</>,
      "Số giờ import được ghi như HR sửa tay; công và giờ chấm của ngày giữ nguyên. Tháng đã chốt không import được."
    ],
    done: (result) => `Đã import số giờ làm thêm ${result.days ?? 0} ngày của ${result.people ?? 0} nhân sự; bảng chấm công đang được tính lại.`
  },
  "attendance-day-fields": {
    title: "Import thông số công theo ngày",
    file: "",
    failed: "Không import được thông số công.",
    mapping: true,
    columns: [],
    notes: [
      "Mỗi dòng là thông số công của một nhân sự trong một ngày. Mã nhân sự và Ngày là hai trường bắt buộc.",
      "Mã nhân sự/mã chấm công phải tồn tại trong hệ thống, trong phạm vi bạn được sửa chấm công. Hệ thống sẽ ưu tiên mã chấm công trước.",
      "Ngày nhập dạng Ngày/tháng/năm, ví dụ 20/01/2026.",
      "Giờ và phút của cùng một thông số (làm việc thực tính, làm thêm trong ngày) chỉ điền một trong hai.",
      "Thông số import được ghi như HR sửa tay; thông số không có trong file giữ nguyên. Tháng đã chốt không import được."
    ],
    done: (result) => `Đã import thông số công ${result.days ?? 0} ngày của ${result.people ?? 0} nhân sự; bảng chấm công đang được tính lại.`
  }
};
