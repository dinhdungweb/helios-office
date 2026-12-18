import {EducationLevelsService,educationLevelInput} from "./education-levels.service";

describe("HR-24 education levels",()=>{
 const admin={account:{id:"admin",adminRole:"system_admin",employeeId:null}} as never;
 const make=()=>{
  const rows:{id:string;name:string;sortOrder:number;active:boolean;version:number}[]=[{id:"a",name:"Đại học",sortOrder:10,active:true,version:1}];
  const audits:{action:string}[]=[];
  const tx={$queryRaw:jest.fn(),auditLog:{create:jest.fn(async({data})=>{audits.push(data);return data;})},
   employeeEducationLevel:{findMany:jest.fn(async()=>rows),findFirst:jest.fn(async({where})=>rows.find(row=>row.name===where.name&&row.id!==where.id?.not||where.name?.in?.includes(row.name))??null),findUnique:jest.fn(async({where})=>rows.find(row=>row.id===where.id)??null),
    create:jest.fn(async({data})=>{const row={id:"n"+rows.length,version:1,active:true,...data};rows.push(row);return row;}),update:jest.fn(async({data})=>({...rows[0],...data,version:2})),delete:jest.fn()}};
  const scopes={grantsFor:jest.fn().mockResolvedValue([])};
  const service=new EducationLevelsService({$transaction:jest.fn(fn=>fn(tx)),employeeEducationLevel:tx.employeeEducationLevel,userAccount:{findMany:jest.fn().mockResolvedValue([])}} as never,scopes as never,{contextFields:()=>({})} as never);
  return {service,tx,audits,rows,scopes};
 };
 it("checks name and Thứ tự",()=>{
  expect(educationLevelInput(" Thạc sĩ ","3")).toEqual({name:"Thạc sĩ",sortOrder:3});
  expect(()=>educationLevelInput("","1")).toThrow("tên trình độ");
  expect(()=>educationLevelInput("A","-1")).toThrow("Thứ tự");
  expect(()=>educationLevelInput("A","1.5")).toThrow("Thứ tự");
 });
 it("imports with Tên and Thứ tự required",async()=>{
  const {service,audits}=make();
  await expect(service.importLevels(admin,{fields:[0,1],columns:["A","B"],rows:[{cells:["X","1"]}]})).rejects.toThrow("Tên trình độ học vấn và Thứ tự");
  const result=await service.importLevels(admin,{fields:[0,2,1],columns:["A","B","C"],rows:[{cells:["Thạc sĩ","11","Hoạt động"]},{cells:["Đại học","12",""]},{cells:["Tiến sĩ","x",""]}]});
  expect(result).toMatchObject({total:3,success:1});
  expect(audits.map(entry=>entry.action)).toEqual(["employee_education_level.create","employee_education_level.import"]);
 });
 it("records a status-only change as status and hides inactive rows from people without the catalog right",async()=>{
  const {service,audits,tx}=make();
  tx.employeeEducationLevel.update.mockResolvedValueOnce({id:"a",name:"Đại học",sortOrder:10,active:false,version:2});
  await service.update(admin,"a",{version:1,active:false});
  expect(audits[0].action).toBe("employee_education_level.status");
  await service.list({account:{id:"u"}} as never,true);
  expect(tx.employeeEducationLevel.findMany).toHaveBeenLastCalledWith(expect.objectContaining({where:{active:true}}));
  await expect(service.create({account:{id:"u"}} as never,[{name:"A",sortOrder:1}])).rejects.toThrow("toàn công ty");
 });
});
