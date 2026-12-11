import { BadRequestException } from "@nestjs/common";
import { attendanceTabFilterWhere, departmentsWithChildren, parseAttendanceTabFilter } from "./attendance-tab-filter";

describe("AT-57 bộ lọc tab tự tạo", () => {
  const departments = [
    { id: "root", parentId: null },
    { id: "sales", parentId: "root" },
    { id: "sales-hn", parentId: "sales" },
    { id: "ops", parentId: "root" }
  ];

  it("Phòng ban thuộc gồm cả phòng ban con", () => {
    expect(departmentsWithChildren(["sales"], departments).sort()).toEqual(["sales", "sales-hn"]);
  });

  it("bỏ nhóm rỗng; không có điều kiện thì không lọc", () => {
    expect(parseAttendanceTabFilter(undefined)).toEqual([]);
    expect(parseAttendanceTabFilter(JSON.stringify([{ departmentIds: [] }, {}]))).toEqual([]);
    expect(attendanceTabFilterWhere([], departments)).toEqual({});
  });

  it("các nhóm nối bằng Hoặc, điều kiện trong nhóm nối bằng Và", () => {
    const groups = parseAttendanceTabFilter(JSON.stringify([{ departmentIds: ["sales"], positionIds: ["p1"] }, { jobTitleIds: ["t1", "t1"] }]));
    expect(groups).toEqual([
      { departmentIds: ["sales"], positionIds: ["p1"], jobTitleIds: [] },
      { departmentIds: [], positionIds: [], jobTitleIds: ["t1"] }
    ]);
    expect(attendanceTabFilterWhere(groups, departments)).toEqual({
      OR: [
        { AND: [{ departmentId: { in: ["sales", "sales-hn"] } }, { positionId: { in: ["p1"] } }, {}] },
        { AND: [{}, {}, { jobTitleId: { in: ["t1"] } }] }
      ]
    });
  });

  it("từ chối bộ lọc sai dạng", () => {
    expect(() => parseAttendanceTabFilter("{")).toThrow(BadRequestException);
    expect(() => parseAttendanceTabFilter(JSON.stringify({ departmentIds: ["a"] }))).toThrow(BadRequestException);
    expect(() => parseAttendanceTabFilter(JSON.stringify([{ positionIds: [1] }]))).toThrow(BadRequestException);
    expect(() => parseAttendanceTabFilter(JSON.stringify(Array.from({ length: 11 }, () => ({ positionIds: ["a"] }))))).toThrow(BadRequestException);
  });
});
