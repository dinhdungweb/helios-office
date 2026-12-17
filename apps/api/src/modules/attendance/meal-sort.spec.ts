import { lockedMealOrder, mealOrderBy, visibleMealRows, mealOrganizationScope } from "./meal-sort";

describe("AT-37 employee order before paging", () => {
  it("only sorts from meal headers, with stable ties", () => {
    expect(mealOrderBy({ sort: "name" })).toBeUndefined();
    expect(mealOrderBy({})).toBeUndefined();
    expect(mealOrderBy({ sort: "mealName" })).toEqual([{ fullName: "asc" }, { code: "asc" }, { id: "asc" }]);
    expect(mealOrderBy({ sort: "mealCode", order: "desc" })).toEqual([{ code: "desc" }, { id: "asc" }]);
    expect(mealOrderBy({ sort: "mealDepartment" })?.[0]).toEqual({ department: { name: "asc" } });
    expect(mealOrderBy({ sort: "mealPosition", order: "desc" })?.[0]).toEqual({ position: { name: "desc" } });
  });
  it("orders scoped frozen employees by first saved segment without adding anyone or mutating the snapshot", () => {
    const row = (id: string, name?: string) => ({ employee: { id, code: id, fullName: id, department: null, position: name ? { name } : null } });
    const rows = [row("a","Đào"), row("a","An"), row("b","Bình"), row("c"), row("d","Bình"), row("outside","A")];
    const ids = ["a", "b", "d", "c"];
    expect(lockedMealOrder(ids,rows,{ sort:"mealPosition" })).toEqual(["b","d","a","c"]);
    expect(lockedMealOrder(ids,rows,{ sort:"mealPosition", order:"desc" })).toEqual(["c","a","b","d"]);
    expect(lockedMealOrder(ids,rows,{})).toEqual(["a","b","d","c"]);
  });
});

it("filters closed segments by the displayed organization without reintroducing a hidden person", () => {
  const row = (id: string, department: string, position?: string) => ({
    employee: {id, department: {id: department}, position: position ? {id: position} : null}
  });
  const rows = [row("a","old","lead"),row("a","new","staff"),row("b","old","lead"),row("c","old")];
  const visible = new Set(["a","c"]);
  expect(visibleMealRows(rows,visible,{})).toEqual([rows[0],rows[1],rows[3]]);
  expect(visibleMealRows(rows,visible,{departmentId:"old"})).toEqual([rows[0],rows[3]]);
  expect(visibleMealRows(rows,visible,{positionId:"lead"})).toEqual([rows[0]]);
  expect(visibleMealRows(rows,visible,{departmentId:"new",positionId:"lead"})).toEqual([]);
});

it("intersects existing scope and recalculates only transferred people before paging", async () => {
  const findMany = jest.fn().mockResolvedValue([
    {id:"transfer",workHistory:[]}, {id:"other",workHistory:[]}
  ]);
  const db = {employee:{findMany}} as unknown as Parameters<typeof mealOrganizationScope>[0];
  const base = {id:{in:["transfer","other"]}};
  const query = {departmentId:"old",positionId:"lead"};
  expect(await mealOrganizationScope(db,base,{},"2026-12-01")).toBe(base);
  expect(await mealOrganizationScope(db,base,query,"2026-12-01")).toEqual({AND:[base,query]});
  expect(findMany).not.toHaveBeenCalled();
  const states = jest.fn()
    .mockReturnValueOnce([{department:{id:"old"},position:{id:"lead"}}])
    .mockReturnValueOnce([{department:{id:"old"},position:null},{department:{id:"new"},position:{id:"lead"}}]);
  const result = await mealOrganizationScope(db,base,query,"2026-12-01",states);
  expect(findMany.mock.calls[0][0].where.AND[0]).toEqual(base);
  expect(result).toEqual({AND:[base,{OR:[
    {...query,id:{notIn:["transfer","other"]}},{id:{in:["transfer"]}}
  ]}]});
});
