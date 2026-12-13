import {canReadSalaryFieldFilters,usesSalaryFieldFilters} from "./employee-salary-filter-access";
import {visibleAttendanceTemplates} from "../attendance/attendance-template-access";
it("requires a real company salary grant; self, department, claimed keys and revoked grants are insufficient",async()=>{
 const scopes={grantsFor:jest.fn().mockResolvedValue([])},user={account:{id:"u",adminRole:"user",effectivePermissionKeys:["permission.salary.view"]}};
 expect(await canReadSalaryFieldFilters(scopes as never,user as never)).toBe(false);
 scopes.grantsFor.mockResolvedValue([{scope:"department"}]);expect(await canReadSalaryFieldFilters(scopes as never,user as never)).toBe(false);
 scopes.grantsFor.mockResolvedValue([{scope:"company"}]);expect(await canReadSalaryFieldFilters(scopes as never,user as never)).toBe(true);
 scopes.grantsFor.mockResolvedValue([]);expect(await canReadSalaryFieldFilters(scopes as never,user as never)).toBe(false);
});
it("classifies only registered direct and relative salary conditions",()=>{
 const group=(field:string,ids:string[])=>[{conditions:[{field,operator:"eq",ids}]}];
 expect(usesSalaryFieldFilters(group("customField",["builtin:salaryEffectiveDate","2026-12-01"]))).toBe(true);
 expect(usesSalaryFieldFilters(group("currentDate",["custom:builtin:salaryEffectiveDate","+","1"]))).toBe(true);
 expect(usesSalaryFieldFilters(group("code",["builtin:salaryEffectiveDate"]))).toBe(false);
 expect(usesSalaryFieldFilters(group("customField",["builtin:profileCreatedBy","u"]))).toBe(false);
});
it("excludes restricted templates before pagination while retaining non-salary custom conditions",()=>{
 const user={account:{id:"u",employeeId:"e",adminRole:"user"}};
 expect(visibleAttendanceTemplates(user as never,true,true,false)).toEqual({AND:[{OR:[{createdById:"u"},{viewerIds:{has:"e"}}]},{accessRestrictions:{none:{kind:"salary"}}}]});
 expect(visibleAttendanceTemplates(user as never,true,true,true)).toEqual({AND:[{OR:[{createdById:"u"},{viewerIds:{has:"e"}}]}]});
});

it("requires salary access even for an empty or negated position salary filter",()=>{
 for(const operator of ["empty","neq","eq","between"]){
  expect(usesSalaryFieldFilters([{conditions:[{field:"customField",operator,ids:["builtin:positionSalary"]}]}])).toBe(true);
 }
});
