import { BadRequestException, ConflictException } from "@nestjs/common";
import { applyReceipts, receiptMappings, type ReceiptConfig } from "./receipt-config";
import { parseCells } from "./profile-import-cells";
import { projectEditableProfileData, parseEmployeeProfileChanges } from "./employee-profile-changes";

const items = [
  { name: "Đơn vào làm", code: 100, version: 1, attachment: false },
  { name: "Ảnh", code: 22, version: 1, attachment: true },
];
const config: ReceiptConfig = { items, autoComplete: true };
function db(autoComplete = true) {
  return {
    $queryRaw: jest.fn(),
    employeeReceipt: { findMany: async () => items },
    employeeReceiptPolicy: { findUniqueOrThrow: async () => ({ autoComplete }) },
  } as unknown as Parameters<typeof applyReceipts>[0];
}
it("fills only active procedures on completion, preserving manual exceptions and retired values", async () => {
  const data = { onboardingStatus: "complete", onboardingItem22: false, onboardingItem2: true };
  await applyReceipts(db(), data, { onboardingStatus: "complete", onboardingItem22: false });
  expect(data).toMatchObject({ onboardingItem100: true, onboardingItem22: false, onboardingItem2: true });
  await applyReceipts(db(), data, { onboardingStatus: "incomplete" });
  expect(data).toMatchObject({ onboardingItem100: true });
});
it("does not backfill when disabled or saving unrelated fields", async () => {
  const data = { onboardingStatus: "complete" };
  await applyReceipts(db(false), data, data);
  await applyReceipts(db(), data, { phone: "" });
  expect(data).toEqual({ onboardingStatus: "complete" });
});
it("accepts dates on dynamic fields, rejects impossible dates, inactive procedures and arbitrary file IDs", async () => {
  const patch = { onboardingItem100: true, onboardingDate100: "2026-12-28" };
  expect(projectEditableProfileData(patch)).toEqual(patch);
  expect(parseEmployeeProfileChanges(patch)).toEqual(patch);
  await applyReceipts(db(), patch, patch);
  await expect(applyReceipts(db(), patch, { onboardingDate100: "2026-02-29" })).rejects.toThrow(
    BadRequestException,
  );
  await expect(applyReceipts(db(), patch, { onboardingItem1: true })).rejects.toThrow(ConflictException);
  await expect(applyReceipts(db(), patch, { onboardingFile22: "x" })).rejects.toThrow(BadRequestException);
  await applyReceipts(db(), patch, { onboardingItem100: false });
  expect(patch).not.toHaveProperty("onboardingDate100");
});
it("maps only the active catalog and attachment-enabled fields and honors policy on import", () => {
  expect(receiptMappings(config).map((field) => field.key)).toEqual([
    "onboardingItem100",
    "onboardingDate100",
    "onboardingItem22",
    "onboardingDate22",
    "onboardingFile22",
  ]);
  expect(parseCells({ onboardingStatus: "Đã nộp đủ" }, config)).toEqual({
    onboardingStatus: "complete",
    onboardingItem100: "Có",
    onboardingItem22: "Có",
  });
  expect(parseCells({ onboardingStatus: "Đã nộp đủ" }, { ...config, autoComplete: false })).toEqual({
    onboardingStatus: "complete",
  });
  expect(parseCells({ onboardingDate100: "28/12/2026" }, config)).toEqual({
    onboardingDate100: "2026-12-28",
    onboardingItem100: "Có",
  });
  expect(() => parseCells({ onboardingItem1: "Có" }, config)).toThrow();
  expect(() => parseCells({ onboardingFile100: "x" }, config)).toThrow();
  expect(() => parseCells({ onboardingDate100: "28/12/2026", onboardingItem100: "Không" }, config)).toThrow();
});
