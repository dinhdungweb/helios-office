import type { AuthenticatedUser } from "../auth/auth.types";
import { sharedBoardScope } from "./attendance-template-share-scope";
import { attendanceTemplateViewerWhere } from "./attendance-template-access";

const actor = {account:{id:"a",employeeId:"e",adminRole:"system_admin",accountStatus:"active"}} as AuthenticatedUser;
const person = {department:{status:"active"},position:{status:"active"},jobTitle:{status:"active"},departmentId:"d",positionId:"p",status:"active",userAccount:{id:"a",accountStatus:"active",permissionGroup:null}};
const departments = [
  {id:"c",name:"C",parentId:null,permissionStructure:"company"},
  {id:"b",name:"B",parentId:"c",permissionStructure:"branch"},
  {id:"d",name:"D",parentId:"b",permissionStructure:"department"}
];
function fixture() {
  const findUnique = jest.fn().mockResolvedValue(person);
  const prisma = {employee:{findUnique}} as never;
  const template = {active:true,createdById:"a",viewerIds:["e"],viewerRules:[{employeeId:"e",mode:"department"}]};
  return {prisma,findUnique,template};
}

describe("AT-26 Trial 559 shared board", () => {
  it("narrows the same owner/admin in personal view without narrowing management", async () => {
    const {prisma,template}=fixture();
    expect(await attendanceTemplateViewerWhere(prisma,actor,template,departments)).toEqual({});
    expect(await sharedBoardScope(prisma,actor,template,departments)).toEqual({departmentId:{in:["d"]}});
    template.viewerRules[0].mode="all";
    expect(await sharedBoardScope(prisma,actor,template,departments)).toEqual({});
  });
  it("does not inherit all from a group when the employee has a narrower direct grant", async () => {
    const {prisma,template}=fixture();
    template.viewerIds.push("@position:p");
    template.viewerRules.push({employeeId:"@position:p",mode:"all"});
    expect(await sharedBoardScope(prisma,actor,template,departments)).toEqual({departmentId:{in:["d"]}});
    template.viewerIds=[];
    expect(await sharedBoardScope(prisma,actor,template,departments)).toEqual({id:{in:[]}});
  });
  it("rechecks the department, account binding and active status on every read", async () => {
    const {prisma,findUnique,template}=fixture();
    template.viewerIds=["@positionAt:p:d"];
    template.viewerRules=[{employeeId:"@positionAt:p:d",mode:"branch"}];
    expect(await sharedBoardScope(prisma,actor,template,departments)).toEqual({departmentId:{in:["b","d"]}});
    findUnique.mockResolvedValueOnce({...person,departmentId:"b"}).mockResolvedValueOnce({...person,userAccount:null});
    for(let i=0;i<2;i++) expect(await sharedBoardScope(prisma,actor,template,departments)).toEqual({id:{in:[]}});
    expect(await sharedBoardScope(prisma,actor,{...template,active:false},departments)).toEqual({id:{in:[]}});
  });
  it("supports legacy direct IDs, rejects invalid modes and does not widen a malformed group", async () => {
    const {prisma,template}=fixture();
    expect(await sharedBoardScope(prisma,actor,{...template,viewerRules:[]},departments)).toEqual({});
    template.viewerRules[0].mode="invalid";
    expect(await sharedBoardScope(prisma,actor,template,departments)).toEqual({id:{in:[]}});
    expect(await sharedBoardScope(prisma,actor,{...template,viewerIds:["@department:d"],viewerRules:[]},departments)).toEqual({id:{in:[]}});
  });
});

it("Trial 559 excludes both outside units for each restricted scope", async () => {
  const {prisma,template}=fixture();
  const org=[...departments,{id:"outside",name:"QA",parentId:null,permissionStructure:"company"},
    {id:"other",name:"QA 2",parentId:"outside",permissionStructure:"department"}];
  for(const [mode,allowed] of [["department",["d"]],["branch",["b","d"]],["company",["c","b","d"]]] as const){
    template.viewerRules[0].mode=mode;
    expect(await sharedBoardScope(prisma,actor,template,org)).toEqual({departmentId:{in:allowed}});
  }
});
