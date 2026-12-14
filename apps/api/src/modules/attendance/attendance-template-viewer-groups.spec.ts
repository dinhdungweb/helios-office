import {attendanceTemplateViewerWhere, visibleAttendanceTemplates} from "./attendance-template-access";
import {currentViewerGroups,membershipKeys,positionAtDepartment,viewerGroupCatalog} from "./attendance-template-viewer-groups";
import type {AuthenticatedUser} from "../auth/auth.types";

const member={department:{status:"active"},position:{status:"active"},jobTitle:{status:"active"},departmentId:"d",jobTitleId:"j",positionId:"p",status:"active",userAccount:{id:"a",accountStatus:"active",permissionGroup:{id:"r",status:"active"}}};
const user={account:{id:"a",adminRole:"user",accountStatus:"active",employeeId:"e"}} as AuthenticatedUser;
const departments=[{id:"d",name:"D",parentId:null,permissionStructure:"company"},{id:"d2",name:"D2",parentId:"d",permissionStructure:"department"}];
const shared={createdById:"owner",viewerRules:[{employeeId:"@position:p",mode:"department"}]};
it("resolves the four current memberships without expanding saved viewers",async()=>{
  const prisma={employee:{findUnique:jest.fn().mockResolvedValue(member)}};
  const keys=await currentViewerGroups(prisma as never,user);
  expect(keys.filter(key=>!key.startsWith("@positionAt:"))).toEqual(viewerGroupCatalog({departments:[departments[0]],positions:[{id:"p",name:"P"}],jobTitles:[{id:"j",name:"J"}]},[{id:"r",name:"Role"}]).map(row=>row.id));
  const filter=visibleAttendanceTemplates(user,false,false,false,keys);
  expect(filter).toMatchObject({AND:[{OR:[{createdById:"a"},{viewerIds:{has:"e"}},{viewerIds:{hasSome:keys}}]},{hrFilters:false},{customFilters:false},{accessRestrictions:{none:{kind:"salary"}}}]});
});
it("rechecks after transfer and never widens a direct department rule",async()=>{
  const findUnique=jest.fn().mockResolvedValue(member);
  const prisma={employee:{findUnique}} as never;
  expect(await attendanceTemplateViewerWhere(prisma,user,shared,departments)).toEqual({departmentId:{in:["d"]}});
  findUnique.mockResolvedValueOnce({...member,positionId:"other"});
  expect(await attendanceTemplateViewerWhere(prisma,user,shared,departments)).toEqual({id:{in:[]}});
  expect(await attendanceTemplateViewerWhere(prisma,user,{...shared,viewerRules:[{employeeId:"e",mode:"department"},{employeeId:"@position:p",mode:"all"}]},departments)).toEqual({departmentId:{in:["d"]}});
});
it("rejects inactive, unrelated and resigned members and ignores archived groups",()=>{
  expect(membershipKeys(member,"b")).toEqual([]);
  expect(membershipKeys({...member,status:"resigned"},"a")).toEqual([]);
  expect(membershipKeys({...member,userAccount:{...member.userAccount,accountStatus:"inactive"}},"a")).toEqual([]);
  expect(membershipKeys({...member,userAccount:{...member.userAccount,permissionGroup:{id:"r",status:"archived"}}},"a")).not.toContain("@permission:r");
});

it("requires both current IDs for a position at a department, including after a transfer",async()=>{
  const key="@positionAt:p:d";
  const groups=viewerGroupCatalog({positions:[{id:"p",name:"P"}],departments,jobTitles:[]},[]);
  expect(positionAtDepartment(key,groups)).toEqual({id:key,name:"P - D",category:"Vị trí tại phòng ban"});
  for(const invalid of [key+":extra","@positionAt:p:bad","@positionAt:bad:d","@positionAt:d:p","@position:p"])
    expect(positionAtDepartment(invalid,groups)).toBeNull();
  expect(positionAtDepartment(key,[])).toBeNull();
  const template={createdById:"owner",viewerRules:[{employeeId:key,mode:"department"}]};
  const findUnique=jest.fn().mockResolvedValue(member);
  const prisma={employee:{findUnique}} as never;
  expect(await currentViewerGroups(prisma,user)).toContain(key);
  expect(await attendanceTemplateViewerWhere(prisma,user,template,departments)).toEqual({departmentId:{in:["d"]}});
  for(const changed of [{departmentId:"d2"},{positionId:"other"},{positionId:null},{status:"resigned"}]){
    findUnique.mockResolvedValue({...member,...changed});
    expect(await currentViewerGroups(prisma,user)).not.toContain(key);
    expect(await attendanceTemplateViewerWhere(prisma,user,template,departments)).toEqual({id:{in:[]}});
  }
});
