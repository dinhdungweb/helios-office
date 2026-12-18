import { employeeListDetails, employeeListProfile } from "./employee-list-profile";

describe("HR-01 personnel table projection", () => {
  const row = { id: "qa", departmentId: "hr", employeeType: null };
  const profile = { gender: "female", laborType: "parttime", bank: "private" };

  it("does not extend HR fields to account-only users or employees outside the HR scope", () => {
    expect(employeeListDetails(row, profile, null)).toEqual({});
    expect(employeeListDetails(row, profile, {
      level: "department", employeeIds: ["other"], departmentIds: ["other"]
    })).toEqual({});
  });

  it("preserves legacy employment types unless explicitly changed", () => {
    const expected = { employeeType: "parttime", profileData: { gender: "female" } };
    expect(employeeListDetails(row, profile, { level: "company" })).toEqual(expected);
    expect(employeeListDetails(row, profile, { level: "self", employeeIds: ["qa"], departmentIds: [] })).toEqual(expected);
    expect(employeeListDetails({ ...row, employeeType: "official" }, profile, {
      level: "department", departmentIds: ["hr"], employeeIds: []
    })).toEqual({ ...expected, employeeType: "official" });
  });

  it("exposes only the three table fields from the profile", () => {
    expect(employeeListProfile({
      birthDate: "2000-02-29", gender: "female", contractRankId: " level-a ",
      email: "private@example.invalid", phone: "private", bank: { account: "private" },
      records: ["private"], taxCode: "private"
    })).toEqual({ birthDate: "2000-02-29", gender: "female", contractRankId: "level-a" });
  });

  it("does not forward arbitrary objects, arrays or blanks in place of labels", () => {
    for (const value of [null, undefined, "invalid", [], { gender: { private: true }, birthDate: ["private"], contractRankId: "  " }]) {
      expect(employeeListProfile(value)).toEqual({});
    }
  });
});
