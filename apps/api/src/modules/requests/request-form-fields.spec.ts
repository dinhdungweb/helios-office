import { prepareRequestFormExtras, type RequestFormField } from "./request-form-fields";

function setup(definitions: RequestFormField[]) {
  const tx = { adminSetting: { findUnique: jest.fn().mockResolvedValue({ payload: definitions }) }, request: { count: jest.fn().mockResolvedValue(1) } };
  return { tx, prepare: (input: unknown, existing?: Parameters<typeof prepareRequestFormExtras>[4]) => prepareRequestFormExtras(tx as never, "leave", input, "owner", existing) };
}

describe("Request extras", () => {
  it("gets display labels from the field configuration and limits new links to owned requests", async () => {
    const { tx, prepare } = setup([{ key: "source", label: "Nguồn", kind: "choice", required: true, options: ["Nội bộ"] }]);
    const result = await prepare({ fields: { source: "Nội bộ", unexpected: "ignored" }, relatedRequestIds: ["own", "own"] });
    expect(result).toEqual({ fields: [{ key: "source", label: "Nguồn", value: "Nội bộ" }], relatedRequestIds: ["own"] });
    expect(tx.request.count).toHaveBeenCalledWith({ where: { id: { in: ["own"] }, requesterId: "owner" } });
    tx.request.count.mockResolvedValue(0);
    await expect(prepare({ fields: { source: "Nội bộ" }, relatedRequestIds: ["other"] })).rejects.toThrow("Chỉ liên kết");
  });

  it("validates dates, enforces required configuration, and keeps values of retired fields", async () => {
    const { prepare } = setup([{ key: "date", label: "Ngày", kind: "date", required: true, options: [] }]);
    await expect(prepare(undefined)).rejects.toThrow("Hãy nhập");
    await expect(prepare({ fields: { date: "2026-02-30" }, relatedRequestIds: [] })).rejects.toThrow("không hợp lệ");
    const result = await prepare({ fields: { date: "2026-12-04" }, relatedRequestIds: [] }, {
      id: "draft", payload: { formExtras: { fields: [{ key: "previous", label: "Trường cũ", value: "Đã lưu" }], relatedRequestIds: [] } }
    });
    expect(result?.fields.map(({ key }) => key)).toEqual(["date", "previous"]);
  });
});
