import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { appendixPeriodIds, availableAppendixCode, checkAppendixDates } from "./appendix-rules";
import { CreateContractAppendixDto, UpdateContractAppendixDto } from "./contracts.dto";
import { ContractsService } from "./contracts.service";
import type { AuthenticatedUser } from "../auth/auth.types";

describe("CT-07 contract appendices", () => {
  const start = "2098-06-01",
    end = "2098-07-31",
    date = "2098-07-01";
  it("avoids reusing an occupied number after deleting a sibling", () => {
    expect(availableAppendixCode("QA", [])).toBe("QA_PL01");
    expect(availableAppendixCode("QA", ["QA_PL02"])).toBe("QA_PL03");
  });

  it("accepts boundary dates and restricts each pay period to the appendix and parent", () => {
    expect(() => checkAppendixDates(start, end, start, end, [start, end])).not.toThrow();
    expect(() => checkAppendixDates(start, null, date, null, [end])).not.toThrow();
    expect(() => checkAppendixDates(start, end, date, null, [start])).toThrow();
    expect(() => checkAppendixDates(start, end, date, null, ["2098-08-01"])).toThrow();
    expect(() => checkAppendixDates(start, end, date, end, [date, date])).toThrow();
    expect(() => checkAppendixDates(start, end, date, start, [])).toThrow();
    expect(() => checkAppendixDates(start, end, start, "2098-08-01", [])).toThrow();
  });

  it("allows legacy rows and only expands a linked primary profile", () => {
    expect(appendixPeriodIds({ salaryProfileId: "a" })).toEqual(["a"]);
    const changes = { additionalPeriods: ["b", 1, false] };
    expect(appendixPeriodIds({ salaryProfileId: "a", changes })).toEqual(["a", "b"]);
    expect(appendixPeriodIds({ salaryProfileId: null, changes })).toEqual([]);
  });

  it("rejects unknown profile links, invalid days and salary edits", () => {
    const rules = { whitelist: true, forbidNonWhitelisted: true };
    const create = (extra: object) =>
      validateSync(plainToInstance(CreateContractAppendixDto, { effectiveFrom: start, ...extra }), rules);
    expect(create({ changes: { signerId: "qa", jobLevelId: "level", workingHours: "36 giờ" } })).toHaveLength(0);
    expect(create({ changes: { additionalPeriods: ["foreign"] } })).not.toHaveLength(0);
    expect(create({ signedDate: "2098-02-30" })).not.toHaveLength(0);
    expect(validateSync(plainToInstance(UpdateContractAppendixDto, { salaryProfiles: [] }), rules)).not.toHaveLength(0);
  });

  it("resolves attached scans through the parent, denying missing and out-of-scope owners", async () => {
    const parent = jest.fn().mockResolvedValue({ employeeId: "e", employee: { id: "e", departmentId: "d" } });
    const db = {
      contract: { findUnique: parent },
      contractAppendix: {
        findUnique: jest.fn().mockResolvedValueOnce(null).mockResolvedValue({ contractId: "parent" })
      }
    };
    const scope = { grantsFor: async () => [] };
    const svc = new ContractsService(db as never, scope as never, {} as never, {} as never, {} as never);
    const restricted = { account: { id: "user", employeeId: "other" } } as AuthenticatedUser;
    expect(await svc.fileAccess(restricted, "appendix:missing")).toEqual({ read: false, manage: false });
    expect(parent).not.toHaveBeenCalled();
    expect(await svc.fileAccess(restricted, "appendix:a")).toEqual({ read: false, manage: false });
    expect(parent).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "parent" } }));
    expect(
      await svc.fileAccess({ account: { id: "owner", employeeId: "e" } } as AuthenticatedUser, "appendix:a")
    ).toEqual({ read: true, manage: false });
    await expect(svc.appendixActivity(restricted, "a")).rejects.toMatchObject({ status: 404 });
  });
});
