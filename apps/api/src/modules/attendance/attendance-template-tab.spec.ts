import { BadRequestException } from "@nestjs/common";
import { templateTabWhere } from "./attendance-template-tab";

describe("AT-36 saved template tab predicates", () => {
  it("combines fields in a group and accepts alternative groups", () => {
    expect(templateTabWhere(JSON.stringify([
      { subjectMode: ["criteria"], name: " QA_100% ", active: ["active"] },
      { subjectMode: ["list"], active: ["inactive"] }
    ]))).toEqual({ OR: [
      { subjectMode: { in: ["criteria"] }, name: { contains: "QA\\_100\\%", mode: "insensitive" }, active: true },
      { subjectMode: { in: ["list"] }, active: false }
    ] });
  });
  it("ignores empty conditions and retains a group matching either status", () => {
    expect(templateTabWhere('[{"active":[],"name":"  "}]')).toEqual({});
    expect(templateTabWhere('[{"active":["active","inactive"]},{"name":"other"}]')).toEqual({ OR: [
      { OR: [{ active: true }, { active: false }] }, { name: { contains: "other", mode: "insensitive" } }
    ] });
  });
  it.each(["{","null","[null]",'[{"subjectMode":["all"]}]','[{"active":[true]}]','[{"OR":[]}]',JSON.stringify(Array(11).fill({}))])("rejects invalid filters %s", raw => {
    expect(() => templateTabWhere(raw)).toThrow(BadRequestException);
  });
});
