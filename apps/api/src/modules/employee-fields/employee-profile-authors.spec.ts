import {employeeProfileAuthors} from "./employee-profile-authors";
import {loadEmployeeBuiltinValues} from "./employee-builtin-filter-values";

it("uses bound candidate IDs and first create/latest profile mutation without reading audit payloads",async()=>{
 const $queryRaw=jest.fn().mockResolvedValueOnce([{entityId:"e",actorAccountId:"creator-account"}]).mockResolvedValueOnce([{entityId:"e",actorAccountId:"updater-account"}]);
 const authors=await employeeProfileAuthors({$queryRaw} as never,["e","literal') OR TRUE --"],true,true);
 expect(authors).toEqual({creators:[{entityId:"e",actorAccountId:"creator-account"}],updaters:[{entityId:"e",actorAccountId:"updater-account"}]});
 const [create,update]=$queryRaw.mock.calls.map(call=>call[0]);
 expect(create.values).toEqual(["e","literal') OR TRUE --"]);
 expect(create.sql).toContain('"createdAt" ASC');expect(update.sql).toContain('"createdAt" DESC');
 for(const query of [create,update]){
  expect(query.sql).toContain('"entityType"=\'Employee\'');expect(query.sql).toContain('"source"=\'domain\'');
  expect(query.sql).not.toContain("literal') OR TRUE");expect(query.sql).not.toContain('"afterValue"');expect(query.sql).not.toContain('"beforeValue"');
 }
 expect(update.sql).toContain("'employee.create','employee.update'");
});
it("does not query audits for absent candidates or unrequested authors",async()=>{
 const $queryRaw=jest.fn();
 expect(await employeeProfileAuthors({$queryRaw} as never,[],true,true)).toEqual({creators:[],updaters:[]});
 expect(await employeeProfileAuthors({$queryRaw} as never,["e"],false,false)).toEqual({creators:[],updaters:[]});
 expect($queryRaw).not.toHaveBeenCalled();
});
it("keeps only authenticated account IDs, leaving unknown latest actors empty without a current-account fallback",async()=>{
 const $queryRaw=jest.fn().mockResolvedValueOnce([{entityId:"e",actorAccountId:"creator-account"}]).mockResolvedValueOnce([{entityId:"e",actorAccountId:null}]);
 const employee={findMany:jest.fn().mockResolvedValue([{id:"e",userAccountId:"current-linked-account"}])};
 const result=await loadEmployeeBuiltinValues({employee,$queryRaw} as never,{decrypt:jest.fn()} as never,["profileCreatedBy","profileUpdatedBy"],["e"]);
 expect(result.get("e")).toEqual({profileCreatedBy:["creator-account"]});
 expect(employee.findMany).toHaveBeenCalledWith({where:{id:{in:["e"]}},select:{id:true,taxCode:false,userAccountId:false}});
});
