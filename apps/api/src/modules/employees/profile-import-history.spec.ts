import { parseHistory, historyPlan } from "./profile-import-history";
import { parseCells } from "./profile-import-cells";
import { displayImportValue } from "./profile-import-plan";
import { importRights } from "./profile-import-writer";

describe("HR-43 · Lịch sử từ file hồ sơ", () => {
  it("tách cả khi tháng tiếp theo dính liền số tiền, giữ kỳ không có số tiền", () => {
    const data = parseHistory({
      insuranceHistory:
        "Từ tháng: 5/2024\nLý do: Tăng mới\nMức đóng BH: 5,500,000Từ tháng: 12/2025\nLý do: Nghỉ thai sản",
    });
    expect(data.insurance?.map((r) => [r.date, r.value])).toEqual([
      ["2024-05", "5500000"],
      ["2025-12", ""],
    ]);
  });
  it("phân biệt số 0 và khoản vắng mặt, đọc được tên phụ cấp ngoài danh mục", () => {
    const data = parseHistory({
      allowanceHistory:
        "Từ ngày : 1/1/2020\r\nPhụ cấp Quản lý : 1.250.000 \r\nTừ ngày : 3/2/2022\nPhụ cấp Quản lý : 0",
    });
    expect(data.allowances?.map((r) => [r.date, r.value])).toEqual([
      ["2020-01-01", "1250000"],
      ["2022-02-03", "0"],
    ]);
  });
  it("không tự đặt quyền từ nội dung kiêm nhiệm", () => {
    const data = parseHistory({
      concurrentHistory:
        "Phòng ban kiêm nhiệm: A\nVị trí: B\nChức vụ: C\nQuyền nhân sự: Xem\nNgày bắt đầu: 1/2/2025",
    });
    expect(data.concurrent?.[0]).toEqual({
      date: "2025-02-01",
      label: "A",
      value: "B",
      title: "C",
      rights: "Xem",
      detail: "",
      end: "",
    });
  });
  it("chặn mốc lỗi và lịch sử mâu thuẫn", async () => {
    expect(() => parseHistory({ insuranceHistory: "Từ tháng: 13/2024\nLý do: x" })).toThrow();
    expect(() => parseHistory({ allowanceHistory: "Từ ngày: 1/1/2025\nPhụ cấp A: -10" })).toThrow();
    expect(() => parseHistory(parseCells({ leftOn: "3/2/2024", returnedOn: "2/2/2024" }))).toThrow();
    await expect(
      historyPlan({} as never, {} as never, undefined, {
        allowanceHistory: "Từ ngày: 1/1/2025\nPhụ cấp A: 1\nPhụ cấp A: 2",
      }),
    ).rejects.toThrow(/Trùng mốc/);
  });
  it("không lộ tiền trong xem trước và kiểm tra quyền lương", async () => {
    for (const field of ["allowanceHistory", "insuranceHistory"]) {
      expect(displayImportValue(field, "500000")).not.toContain("500000");
      await expect(
        importRights(
          { grantsFor: async () => [], resolve: async () => ({}) } as never,
          { account: { id: "test" } } as never,
          [field],
        ),
      ).rejects.toThrow();
    }
  });
});
