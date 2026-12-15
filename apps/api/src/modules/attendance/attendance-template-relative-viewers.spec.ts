import type { AuthenticatedUser } from "../auth/auth.types";
import { sharedMembership } from "./attendance-template-relative-viewers";
import { sharedBoardScope } from "./attendance-template-share-scope";
import { currentViewerGroups,positionAtDepartment,viewerGroupCatalog } from "./attendance-template-viewer-groups";

const user={account:{id:"a",accountStatus:"active",employeeId:"e",adminRole:"user"}} as AuthenticatedUser;
const units=[
  {id:"c",name:"C",permissionStructure:"company",parentId:null},
  {id:"b",name:"B",permissionStructure:"branch",parentId:"c"},
  {id:"d",name:"D",permissionStructure:"department",parentId:"b",isManagementUnit:true},
  {id:"team",name:"T",permissionStructure:"department",parentId:"d"},
  {id:"other",name:"O",permissionStructure:"branch",parentId:"c"},
  {id:"outside",name:"X",permissionStructure:"company",parentId:null}
];
const person={id:"e",departmentId:"d",positionId:"p",jobTitleId:"j",status:"active",
  department:{status:"active",archivedAt:null,isManagementUnit:true},position:{status:"active"},jobTitle:{status:"active"},
  userAccount:{id:"a",accountStatus:"active",permissionGroup:null}};
function fixture(){
  const findMany=jest.fn().mockResolvedValue([{id:"team"}]);
  const findUnique=jest.fn().mockResolvedValue(person);
  const db={employee:{findUnique},department:{findMany}} as never;
  const read=(id:string,mode="all")=>sharedBoardScope(db,user,{active:true,viewerIds:[id],viewerRules:[{employeeId:id,mode}]},units);
  return {db,read,findMany,findUnique};
}
it("Trial 560 resolves relative names against authorized catalogs and rejects forged references",()=>{
  const catalog=viewerGroupCatalog({departments:units,positions:[{id:"p",name:"P"}],jobTitles:[{id:"j",name:"J"}]},[]);
  expect(positionAtDepartment("@departmentPosition:d:p",catalog)?.name).toBe("D - P");
  expect(positionAtDepartment("@supervisor:team",catalog)?.name).toBe("Giám sát T");
  expect(positionAtDepartment("@jobTitleRelative:j:management",catalog)?.name).toBe("J của đơn vị quản lý");
  expect(positionAtDepartment("@positionRelative:p:branch",catalog)?.name).toBe("P cùng chi nhánh");
  for(const id of ["@supervisor:bad","@supervisor:team:extra","@positionRelative:p:all","@positionRelative:p:constructor","@jobTitleRelative:p:branch","@departmentPosition:d:bad"])
    expect(positionAtDepartment(id,catalog)).toBeNull();
});
it.each(["positionRelative:p","jobTitleRelative:j"])("intersects %s with scope and never grants management access",async key=>{
  const {read,findUnique,db}=fixture();
  const id="@"+key+":";
  for(const [scope,allowed] of [["department",["d"]],["branch",["b","d","team"]],["company",["c","b","d","team","other"]],["management",["d","team"]]] as const)
    expect(await read(id+scope)).toEqual({departmentId:{in:allowed}});
  expect(await read(id+"company","department")).toEqual({departmentId:{in:["d"]}});
  expect(await currentViewerGroups(db,user)).not.toContain(id+"branch");
  findUnique.mockResolvedValueOnce({...person,departmentId:"outside"});
  expect(await read(id+"branch")).toEqual({departmentId:{in:[]}});
  findUnique.mockResolvedValueOnce({...person,position:null,jobTitle:null});
  expect(await read(id+"department")).toEqual({id:{in:[]}});
});
it("rechecks active supervisors and department-position pairs on each read",async()=>{
  const {read,findMany,findUnique}=fixture();
  expect(await read("@supervisor:team")).toEqual({});
  expect(findMany).toHaveBeenCalledWith({where:{archivedAt:null,status:"active",OR:[{supervisorsConfigured:false,headId:"e"},{supervisorsConfigured:true,supervisorIds:{hasSome:["e","@position:p","@positionRelative:p:department","@positionRelative:p:branch","@positionRelative:p:company","@positionRelative:p:management"]}}]},select:{id:true,supervisorsConfigured:true,supervisorIds:true}});
  findMany.mockResolvedValueOnce([]);
  expect(await read("@supervisor:team")).toEqual({id:{in:[]}});
  expect(await read("@departmentPosition:d:p","department")).toEqual({departmentId:{in:["d"]}});
  findUnique.mockResolvedValueOnce({...person,departmentId:"other"});
  expect(await read("@departmentPosition:d:p")).toEqual({id:{in:[]}});
});

it("replays Trial 562: supervisor without a scope has no records until a scope is selected", async () => {
  const {read} = fixture();
  const key = "@supervisor:team";
  expect(await read(key, "")).toEqual({departmentId:{in:[]}});
  expect(await read(key, "all")).toEqual({});
  expect(await read(key, "department")).toEqual({departmentId:{in:["d"]}});
  expect(await read(key, "invalid")).toEqual({id:{in:[]}});
});

it("matches only active job positions and permission groups when resolving supervisors",async()=>{
  const {findUnique,findMany,read}=fixture();
  findUnique.mockResolvedValueOnce({...person,position:{status:"archived"},userAccount:{...person.userAccount,permissionGroup:{id:"g",status:"active"}}});
  await read("@supervisor:team");
  expect(findMany.mock.calls[0][0].where.OR[1].supervisorIds.hasSome).toEqual(["e","@permission:g"]);
  findUnique.mockResolvedValueOnce({...person,position:null,userAccount:{...person.userAccount,permissionGroup:{id:"g",status:"archived"}}});
  await read("@supervisor:team");
  expect(findMany.mock.calls[1][0].where.OR[1].supervisorIds.hasSome).toEqual(["e"]);
});

it.each([
  ["department","d",false],["department","team",false],
  ["branch","team",true],["branch","other",false],
  ["company","other",true],["company","outside",false],
  ["management","team",true],["management","other",false]
] as const)("Trial 563 supervisor position %s is scoped to %s",async(scope,target,ok)=>{
  const {read,findMany}=fixture();
  const supervisorIds=["@positionRelative:p:"+scope];
  findMany.mockResolvedValueOnce([{id:target,supervisorsConfigured:true,supervisorIds}]).mockResolvedValueOnce(units);
  expect(await read("@supervisor:"+target)).toEqual(ok?{}:{id:{in:[]}});
});
it("does not infer supervision from missing boundaries, cyclic parents or a nested management unit",async()=>{
  for(const [scope,parents] of [
    ["company",units.filter(u=>u.id!=="c")],
    ["branch",units.map(u=>u.id==="d"?{...u,parentId:"team"}:u)],
    ["management",units.map(u=>u.id==="team"?{...u,isManagementUnit:true}:u)],
    ["branch",units.map(u=>u.id==="team"?{...u,permissionStructure:"company"}:u)]
  ] as const){
    const {read,findMany}=fixture();
    findMany.mockResolvedValueOnce([{id:"team",supervisorsConfigured:true,supervisorIds:["@positionRelative:p:"+scope]}])
      .mockResolvedValueOnce(parents);
    expect(await read("@supervisor:team")).toEqual({id:{in:[]}});
  }
});

it("does not carry relative or explicit scope into a subsidiary under the same branch",async()=>{
  const nested=units.map(u=>u.id==="team"?{...u,permissionStructure:"company"}:u);
  const {db}=fixture();
  for(const [id,mode] of [["@positionRelative:p:branch","all"],["@jobTitleRelative:j:management","all"],
    ["@position:p","company"],["@position:p","branch"]]){
    const where=await sharedBoardScope(db,user,{active:true,viewerIds:[id],viewerRules:[{employeeId:id,mode}]},nested);
    expect(where).toMatchObject({departmentId:{in:expect.arrayContaining(["d"])}});
    expect(where).not.toMatchObject({departmentId:{in:expect.arrayContaining(["team"])}});
  }
});

it("revokes group and relative grants immediately when a catalog entry is archived",async()=>{
  const {read,findUnique}=fixture();
  findUnique.mockResolvedValue({...person,position:{status:"active",archivedAt:new Date()},jobTitle:{status:"archived"},
    userAccount:{...person.userAccount,permissionGroup:{id:"g",status:"active",archivedAt:new Date()}}});
  for(const id of ["@permission:g","@position:p","@jobTitle:j","@positionAt:p:d","@departmentPosition:d:p",
    "@positionRelative:p:department","@jobTitleRelative:j:branch"])
    expect(await read(id)).toEqual({id:{in:[]}});
  expect(await read("@department:d")).toEqual({});
});

it("Trial 578 lists the same-department supervisor but checks independent grants for rows",async()=>{
  const {db,read,findMany}=fixture();
  const role="@supervisor:d", relative="@positionRelative:p:department";
  const configure=(supervisorIds:string[])=>{
    findMany.mockResolvedValueOnce([{id:"d",supervisorsConfigured:true,supervisorIds}]);
    if(supervisorIds.includes(relative))findMany.mockResolvedValueOnce(units);
  };
  configure([relative]);
  expect((await sharedMembership(db,user))?.keys).toContain(role);
  for(const mode of ["all","department"]){
    configure([relative]);
    expect(await read(role,mode)).toEqual({id:{in:[]}});
  }
  for(const id of ["e","@position:p"]){
    configure([relative,id]);
    expect(await read(role)).toEqual({});
  }
  configure([relative]);
  expect(await sharedBoardScope(db,user,{active:true,viewerIds:[role,"@position:p"],
    viewerRules:[{employeeId:role,mode:"all"},{employeeId:"@position:p",mode:"department"}]},units))
    .toEqual({departmentId:{in:["d"]}});
  configure([]);
  expect((await sharedMembership(db,user))?.keys).not.toContain(role);
});
