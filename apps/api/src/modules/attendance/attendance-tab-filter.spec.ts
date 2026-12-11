import { BadRequestException } from "@nestjs/common";
import { AUTOMATIC_TAB_FIELDS, attendanceTabFilterWhere, automaticTabFilterWhere, departmentsWithChildren, parseAttendanceTabFilter } from "./attendance-tab-filter";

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
    expect(groups).toEqual([{ departmentIds: ["sales"], positionIds: ["p1"] }, { jobTitleIds: ["t1"] }]);
    expect(attendanceTabFilterWhere(groups, departments)).toEqual({
      OR: [
        { AND: [{ departmentId: { in: ["sales", "sales-hn"] } }, { positionId: { in: ["p1"] } }] },
        { AND: [{ jobTitleId: { in: ["t1"] } }] }
      ]
    });
  });

  it("trang Tự động: Nhân sự, Bắt đầu bằng, Chức danh chứa cụm từ", () => {
    const groups = parseAttendanceTabFilter(JSON.stringify([{ employeeIds: ["e1"], startDate: "2026-12-01", jobTitleName: " Chuyên viên ", endDate: "" }]), AUTOMATIC_TAB_FIELDS);
    expect(groups).toEqual([{ employeeIds: ["e1"], startDate: "2026-12-01", jobTitleName: "Chuyên viên" }]);
    expect(automaticTabFilterWhere(groups, departments)).toEqual({
      OR: [{ AND: [
        { employee: { AND: [{ id: { in: ["e1"] } }, { jobTitle: { name: { contains: "Chuyên viên", mode: "insensitive" } } }] } },
        { startDate: new Date("2026-12-01T00:00:00.000Z") }
      ] }]
    });
  });

  it("trường không thuộc trang thì bị từ chối", () => {
    expect(() => parseAttendanceTabFilter(JSON.stringify([{ startDate: "2026-12-01" }]))).toThrow(BadRequestException);
    expect(() => parseAttendanceTabFilter(JSON.stringify([{ startDate: "01/12/2026" }]), AUTOMATIC_TAB_FIELDS)).toThrow(BadRequestException);
  });

  it("từ chối bộ lọc sai dạng", () => {
    expect(() => parseAttendanceTabFilter("{")).toThrow(BadRequestException);
    expect(() => parseAttendanceTabFilter(JSON.stringify({ departmentIds: ["a"] }))).toThrow(BadRequestException);
    expect(() => parseAttendanceTabFilter(JSON.stringify([{ positionIds: [1] }]))).toThrow(BadRequestException);
    expect(() => parseAttendanceTabFilter(JSON.stringify(Array.from({ length: 11 }, () => ({ positionIds: ["a"] }))))).toThrow(BadRequestException);
  });
});
