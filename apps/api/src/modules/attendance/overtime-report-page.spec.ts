import { overtimeReportPage } from "./overtime-report-page";

it("keeps the Trial code order and department boundaries across page breaks", async () => {
  const codes = ["QA_AT2627_1512_XM", "QA_AT2627_NB_1312B", "QA_AT26_FIXED_1512",
    "QA_AT26_IMPORT_1212_A","QA_AT26_IMPORT_1212_B","QA_AT26_STATUS_1212","QA_AT27_DEPT_560","AAA"];
  const findMany = jest.fn(async () => codes.map((code,i) => ({
    code, id:String(i), departmentId: i===7 ? "next" : "first"
  })));
  const filter = {departmentId:{in:["first","next"]}};
  const pages = await Promise.all([1,2,3,4].map(page =>
    overtimeReportPage({employee:{findMany}} as never, filter, page, 3)));
  expect(pages.flatMap(p=>p.ids)).toEqual(["2","3","4","5","0","1","6","7"]);
  expect(pages.every(p=>p.total===8)).toBe(true);
  expect(pages[3].ids).toEqual([]);
  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({where:filter}));
});
