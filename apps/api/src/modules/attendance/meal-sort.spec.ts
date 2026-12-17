import { lockedMealOrder, mealOrderBy } from "./meal-sort";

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
