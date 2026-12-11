import {EmployeeExportHandler} from "./employee-export.handler";
import {employeeListWhere} from "./employee-list-query";
const a="11111111-1111-4111-8111-111111111111",b="22222222-2222-4222-8222-222222222222";
it("keeps directory and export membership identical for OR and AND labels while preserving the data scope",()=>{
 const scope={departmentId:{in:["allowed"]}},handler=new EmployeeExportHandler({} as never,{} as never,{} as never);
 for(const mode of ["all","any"] as const){
  const filters={labelIds:a+","+b,labelMode:mode},params=handler.parseParams(filters);
  expect(employeeListWhere(scope,params)).toEqual(employeeListWhere(scope,filters));
  expect(employeeListWhere(scope,params)).toEqual({AND:[scope,mode==="all"?{AND:[{labelAssignments:{some:{labelId:a}}},{labelAssignments:{some:{labelId:b}}}]}:{labelAssignments:{some:{labelId:{in:[a,b]}}}}]});
 }
 expect(()=>handler.parseParams({labelIds:","+a})).toThrow();expect(()=>handler.parseParams({labelIds:a,labelMode:"unsupported"})).toThrow();
});
