import { LeavePolicySettingsService } from "./leave-policy-settings.service";
import { defaultLeavePolicy } from "./leave-policy.types";

it("keeps legacy single-month rows readable but rejects that interval on save", async () => {
  const row = {
    monthlyStartDay: 1,
    revision: 3,
    policies: [
      defaultLeavePolicy("qa", "2023-12"),
      { ...defaultLeavePolicy("qaCopy", "2026-12"), to: "2026-12" },
    ],
  };
  const database = {
    leavePolicySettings: { findUnique: jest.fn().mockResolvedValue(row) },
    $transaction: jest.fn(),
  };
  const service = new LeavePolicySettingsService(
    database as never,
    {} as never,
    { resolve: async () => ({ level: "company" }) } as never,
  );
  expect(await service.configuration()).toEqual(row);
  await expect(service.save({} as never, row)).rejects.toThrow(
    /Cài đặt 2.*nhỏ hơn/,
  );
  expect(database.$transaction).not.toHaveBeenCalled();
});
