"use client";
import { FormSelect } from "@/components/ui/form-controls";
import { Button } from "@/components/ui/primitives";
import { Plus, X } from "@/lib/icons";
import type { MappingField } from "@/lib/import-export-actions";
import css from "./personnel-import.module.css";

export type PersonnelField = MappingField & { group?: string; initial?: boolean };
export type ExtraGroup = { id: number; group: string; rows: { id: number; field: string; column: string }[] };
export const hintFor = (field: string) => {
  if (
    field.startsWith("onboardingDate") ||
    [
      "leftOn","returnedOn","resignationSubmittedOn",
      "birthDate",
      "dueDate",
      "identityIssuedDate",
      "passportIssuedDate",
      "passportExpiredDate",
      "officialStartDate",
      "endDate",
      "signedDate",
      "contractStart",
      "contractEnd",
    ].includes(field)
  )
    return "Nhập ngày theo định dạng dd/mm/yyyy.";
  if (field.startsWith("onboardingFile") || ["passportImage", "identityFront", "identityBack"].includes(field))
    return "Đặt một ảnh JPG, PNG hoặc WebP trong ô Excel hoặc nhập mã tệp HOFF thuộc hồ sơ này.";
  if (field.startsWith("onboardingItem") || field === "isDigitalContract") return "Nhập Có hoặc Không.";
  return (
    {
      concurrentHistory: "Ghép cột Kiêm nhiệm có phòng ban, vị trí, chức vụ và ngày bắt đầu. Quyền nhân sự được lưu để đối chiếu, không cấp quyền truy cập.",
      allowanceHistory: "Ghép Phụ cấp chi tiết. Mỗi kỳ bắt đầu bằng Từ ngày, sau đó mỗi dòng ghi tên phụ cấp và số tiền. Giữ số 0 khi ngừng áp dụng.",
      insuranceHistory: "Ghép Lịch sử đóng bảo hiểm gồm Từ tháng (MM/YYYY), Lý do và Mức đóng BH nếu có.",
      contractName: "Hợp đồng hiện có chỉ cần ghép mã và tên. Khi tạo mới cần cả loại hợp đồng và ngày bắt đầu.",
      department: "Sử dụng dấu || để phân cấp phòng ban. Ví dụ Công ty ABC||Chi nhánh Hà Nội||Phòng hành chính",
      managerId: "Nhập mã nhân sự hoặc họ tên duy nhất của quản lý trực tiếp.",
      avatar: "Đặt một ảnh trong ô Excel hoặc nhập đường dẫn ảnh.",
      salaryForm: "Lương thường, Lương theo ngạch, Theo giờ hoặc Theo doanh số.",
      salaryAllowances:
        "Với lương theo ngạch, thêm dòng -Bậc: MÃ_NGẠCH/1 trước số tiền. Mỗi kỳ cách nhau một dòng trống. Ví dụ\nTừ ngày: 01/01/2026\nGhi chú: Tiếp nhận\nLương\n-Hình thức: basic\n-Số tiền: 10000000\nPhụ cấp\n-Loại: other_allowance\n-Số tiền: 500000",
      family: "Mỗi người cách nhau một dòng trống. Ví dụ\nHọ tên: Nguyễn Văn A\nMối quan hệ: Con\nNăm sinh: 2020",
      certificates:
        "Mỗi chứng chỉ cách nhau một dòng trống. Ví dụ\nLoại chứng chỉ: Tin học\nSố hiệu chứng chỉ: A123\nNgày hiệu lực: 01/01/2026",
      trainingLevel: "Nhập trình độ học vấn dưới dạng văn bản.",
      degrees:
        "Mỗi bằng cấp cách nhau một dòng trống. Ví dụ\nTrình độ học vấn: Đại học\nNơi đào tạo: Trường A\nChuyên ngành: Kinh tế",
      contractType: "Nhập mã hoặc tên loại hợp đồng và ghép thêm cột Ngày bắt đầu.",
      minimumWage: "Giá trị phải khớp với vùng lương tối thiểu trong danh mục.",
    } as Record<string, string>
  )[field];
};
export function ExtraMappings({
  fields,
  groups,
  update,
  columns,
  busy,
}: {
  fields: PersonnelField[];
  groups: ExtraGroup[];
  update: (groups: ExtraGroup[]) => void;
  columns: { value: string; label: string }[];
  busy: boolean;
}) {
  const names = Array.from(new Set(fields.flatMap((f) => (f.group ? [f.group] : []))));
  if (!names.length) return null;
  const replace = (id: number, item: ExtraGroup) => update(groups.map((g) => (g.id === id ? item : g)));
  const blank = (id: number) => ({ id, field: "", column: "" });
  return (
    <div className={css.extra}>
      <h3>Thông tin khác</h3>
      {groups.map((g, index) => {
        const choices = fields.filter((f) => f.group === g.group);
        const rows = (items: ExtraGroup["rows"]) => replace(g.id, { ...g, rows: items });
        return (
          <div className={css.object} key={g.id}>
            <div className={css.objectName}>
              <FormSelect
                ariaLabel={"Đối tượng " + (index + 1)}
                placeholder="Đối tượng"
                menuLabel="Đối tượng"
                creatable
                registeredOnly
                required
                disabled={busy}
                options={names
                  .filter((name) => g.group === name || !groups.some((other) => other.group === name))
                  .map((name) => ({ value: name, label: name }))}
                value={g.group}
                onValueChange={(group) => {
                  if (group !== g.group) replace(g.id, { ...g, group, rows: [blank(1)] });
                }}
              />
              <button
                className={css.remove}
                type="button"
                aria-label={"Bỏ đối tượng " + (index + 1)}
                disabled={busy}
                onClick={() => update(groups.filter((x) => x.id !== g.id))}
              >
                <X size={18} />
              </button>
            </div>
            {g.group && (
              <>
                <div className={css.columnLabels}>
                  <span>
                    Trường dữ liệu <b>*</b>
                  </span>
                  <span>
                    Cột <b>*</b>
                  </span>
                </div>
                {g.rows.map((r, n) => (
                  <div key={r.id} className={css.mapping}>
                    <FormSelect
                      ariaLabel={g.group + " trường " + (n + 1)}
                      menuLabel="Trường dữ liệu"
                      placeholder="Trường dữ liệu"
                      value={r.field}
                      required
                      creatable
                      registeredOnly
                      disabled={busy}
                      options={choices
                        .filter((f) => r.field === f.key || !g.rows.some((other) => other.field === f.key))
                        .map((f) => ({ value: f.key, label: f.label }))}
                      onValueChange={(field) => rows(g.rows.map((v) => (v.id === r.id ? { ...r, field } : v)))}
                    />
                    <FormSelect
                      ariaLabel={g.group + " cột " + (n + 1)}
                      menuLabel="Cột"
                      placeholder="Cột"
                      value={r.column}
                      required
                      creatable
                      registeredOnly
                      disabled={busy}
                      options={columns}
                      onValueChange={(column) => rows(g.rows.map((v) => (v.id === r.id ? { ...r, column } : v)))}
                    />
                    {g.rows.length > 1 && (
                      <button
                        type="button"
                        className={css.remove}
                        disabled={busy}
                        aria-label={"Bỏ trường " + (n + 1)}
                        onClick={() => rows(g.rows.filter((v) => v.id !== r.id))}
                      >
                        <X size={18} />
                      </button>
                    )}
                  </div>
                ))}
                <Button
                  variant="text"
                  type="button"
                  className={css.add}
                  icon={<Plus size={18} />}
                  aria-label={"Thêm trường " + g.group}
                  disabled={busy || choices.length === g.rows.length}
                  onClick={() => rows([...g.rows, blank((g.rows.at(-1)?.id ?? 0) + 1)])}
                />
              </>
            )}
          </div>
        );
      })}
      <Button
        variant="text"
        type="button"
        className={css.add}
        icon={<Plus size={18} />}
        aria-label="Thêm đối tượng"
        disabled={busy || groups.length === names.length}
        onClick={() => update([...groups, { id: (groups.at(-1)?.id ?? 0) + 1, group: "", rows: [] }])}
      />
    </div>
  );
}
