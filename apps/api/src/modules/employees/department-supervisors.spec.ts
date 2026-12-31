import {BadRequestException, ForbiddenException} from "@nestjs/common";
import {DepartmentsController} from "./departments.controller";
import {EmployeesService} from "./employees.service";

function departmentFixture() {
  const row = {id:"d",code:"TEST",name:"QA",status:"active",headId:"h",supervisorIds:[],supervisorsConfigured:false,_count:{employees:2,children:0}};
  const update = jest.fn(async ({data}:{data:Record<string,unknown>})=>({
    ...row,...Object.fromEntries(Object.entries(data).filter(([,v])=>v!==undefined))
  }));
  const log=jest.fn();
  const db={
    department:{findUnique:async()=>row,update},
    employee:{count:async()=>1,findUnique:async()=>({id:"h",fullName:"Head"})},
    permissionGroup:{count:async()=>1},jobPosition:{count:async()=>1},auditLog:{create:log}
  };
  const service=new EmployeesService(db as never,{} as never,{get:()=>undefined} as never,{} as never,{} as never,{contextFields:()=>({})} as never,{} as never,{} as never,{} as never);
  return {service,update,log};
}

it("AT-26 preserves the head and distinguishes omitted supervision from explicit revocation",async()=>{
  const {service,log}=departmentFixture();
  const unchanged=await service.updateDepartment("d",{name:"QA renamed"});
  expect(unchanged).toMatchObject({headId:"h",supervisorsConfigured:false});
  const ids=["a","@position:job","@permission:role"];
  const assigned=await service.updateDepartment("d",{supervisorIds:ids,code:" NEW "},"admin");
  expect(assigned).toMatchObject({headId:"h",supervisorsConfigured:true,supervisorIds:ids,code:"NEW"});
  expect(log).toHaveBeenCalledWith({data:expect.objectContaining({entityId:"d",action:"department.update",actorId:"admin"})});
  const revoked=await service.updateDepartment("d",{supervisorIds:[]});
  expect(revoked).toMatchObject({headId:"h",supervisorsConfigured:true,supervisorIds:[]});
});

it("AT-26 rejects unknown or repeated principals before writing",async()=>{
  const {service,update,log}=departmentFixture();
  for(const supervisorIds of [["a","a"],["@department:d"],["a","unknown"]]){
    await expect(service.updateDepartment("d",{supervisorIds})).rejects.toThrow(BadRequestException);
  }
  expect(update).not.toHaveBeenCalled();
  expect(log).not.toHaveBeenCalled();
});

it("requires account management to select a permission group as department supervisor",()=>{
  const {service,update}=departmentFixture();
  const controller=new DepartmentsController(service, {} as never, {} as never, {} as never);
  expect(()=>controller.update("d",{supervisorIds:["@permission:role"]},{account:{adminRole:"user",effectivePermissionKeys:["employees.department.manage"]}} as never)).toThrow(ForbiddenException);
  expect(update).not.toHaveBeenCalled();
});

it("validates the underlying position once across multiple supervisor scopes",async()=>{
 const {service}=departmentFixture();
 const supervisorIds=["@position:job",...["department","branch","company","management"].map(s=>"@positionRelative:job:"+s)];
 expect((await service.updateDepartment("d",{supervisorIds})).supervisorIds).toEqual(supervisorIds);
 for(const value of ["@positionRelative:job:all","@positionRelative::department","@positionRelative:job:company:other","@jobTitleRelative:job:branch"]){
   await expect(service.updateDepartment("d",{supervisorIds:[value]})).rejects.toThrow(BadRequestException);
 }
});
