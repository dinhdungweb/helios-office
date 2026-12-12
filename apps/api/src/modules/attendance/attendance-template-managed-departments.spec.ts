import {loadTemplateManagedDepartments} from "./attendance-template-managed-departments";
const root={id:"root",name:"Công ty",parentId:null};
const branch={id:"branch",name:"Chi nhánh",parentId:"root"};
const leaf={id:"leaf",name:"Kế toán",parentId:"branch"};
function setup(rows:Array<{id:string;name:string;parentId:string|null}>){
 const findMany=jest.fn(async({where}:{where:{id:{in:string[]}}})=>rows.filter(row=>where.id.in.includes(row.id)));
 return {prisma:{department:{findMany}},findMany};
}
it("does not query without candidate departments",async()=>{
 const {prisma,findMany}=setup([root]);expect((await loadTemplateManagedDepartments(prisma as never,[])).size).toBe(0);expect(findMany).not.toHaveBeenCalled();
});
it("matches the employee's department and its ancestors without account or head data",async()=>{
 const {prisma}=setup([root,branch,leaf]);expect((await loadTemplateManagedDepartments(prisma as never,["leaf"])).get("leaf")).toEqual({ids:["leaf","branch","root"],labels:{leaf:"Kế toán",branch:"Chi nhánh",root:"Công ty"}});
});
it("does not read siblings or unrelated organizational units",async()=>{
 const {prisma,findMany}=setup([root,branch,leaf,{id:"other",name:"Khác",parentId:"root"}]);await loadTemplateManagedDepartments(prisma as never,["leaf"]);
 expect(findMany.mock.calls.map(([input])=>input.where.id.in)).toEqual([["leaf"],["branch"],["root"]]);
 expect(findMany.mock.calls.every(([input])=>Object.keys(input).length===2)).toBe(true);
});
it("deduplicates shared ancestors across candidate departments",async()=>{
 const {prisma,findMany}=setup([root,branch,leaf]);const paths=await loadTemplateManagedDepartments(prisma as never,["leaf","branch","leaf"]);
 expect(paths.size).toBe(2);expect(paths.get("branch")?.ids).toEqual(["branch","root"]);expect(findMany).toHaveBeenCalledTimes(2);
});
it("terminates safely for a cyclic hierarchy",async()=>{
 const {prisma,findMany}=setup([{...branch,parentId:"leaf"},leaf]);const paths=await loadTemplateManagedDepartments(prisma as never,["leaf"]);
 expect(paths.get("leaf")?.ids).toEqual(["leaf","branch"]);expect(findMany).toHaveBeenCalledTimes(2);
});
it("does not invent missing departments or parent IDs",async()=>{
 const {prisma}=setup([{...leaf,parentId:"missing"}]);const paths=await loadTemplateManagedDepartments(prisma as never,["leaf","unknown"]);
 expect(paths.get("leaf")?.ids).toEqual(["leaf"]);expect(paths.get("unknown")?.ids).toEqual([]);
});
