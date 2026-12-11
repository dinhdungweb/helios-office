import {loadTemplateCatalogs} from "./attendance-template-catalogs";
describe("template configuration catalogs",()=>{
  it("lets company managers select empty historical groups without creating fake people",async()=>{
    const department={id:"empty-dept",name:"Phòng ban chưa có nhân sự"};
    const prisma={department:{findMany:jest.fn().mockResolvedValue([department])},jobPosition:{findMany:jest.fn().mockResolvedValue([{id:"p",name:"Vị trí"}])},jobTitle:{findMany:jest.fn().mockResolvedValue([])}};
    expect(await loadTemplateCatalogs(prisma as never,true,[])).toEqual({departments:[department],positions:[{id:"p",name:"Vị trí"}],jobTitles:[]});
    expect(prisma.department.findMany).toHaveBeenCalledWith({select:{id:true,name:true},orderBy:{name:"asc"}});
  });
  it("never queries company catalogs for restricted staff scopes",async()=>{
    const prisma={department:{findMany:jest.fn()},jobPosition:{findMany:jest.fn()},jobTitle:{findMany:jest.fn()}};
    const person={department:{id:"own",name:"Own"},position:null,jobTitle:null};
    expect(await loadTemplateCatalogs(prisma as never,false,[person,person])).toEqual({departments:[person.department],positions:[],jobTitles:[]});
    expect(prisma.department.findMany).not.toHaveBeenCalled();expect(prisma.jobPosition.findMany).not.toHaveBeenCalled();
  });
});
