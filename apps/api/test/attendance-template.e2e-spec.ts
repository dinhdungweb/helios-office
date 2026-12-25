import {ValidationPipe,type ExecutionContext,type INestApplication} from "@nestjs/common";
import {Test} from "@nestjs/testing";
import request from "supertest";
import {PrismaService} from "../src/common/prisma/prisma.service";
import {JwtAuthGuard} from "../src/modules/auth/jwt-auth.guard";
import {AttendanceTemplateController} from "../src/modules/attendance/attendance-template.controller";
import {AttendanceTemplateService} from "../src/modules/attendance/attendance-template.service";
import {AttendanceTemplatePeriodService} from "../src/modules/attendance/attendance-template-period.service";
import type {AuthenticatedUser} from "../src/modules/auth/auth.types";
describe("attendance template HTTP guards and DTO",()=>{
 let app:INestApplication,permissions:string[];
 const actor={sub:"viewer",roles:[],claims:{},account:{id:"viewer",employeeId:"e",adminRole:"user",accountStatus:"active"}} as unknown as AuthenticatedUser;
 const reportVersion=jest.fn().mockResolvedValue({version:"v"});
 const changePeriod=jest.fn(),report=jest.fn(),calculationFile=jest.fn();
 const people=jest.fn(),list=jest.fn(),detail=jest.fn(),setStatus=jest.fn(),create=jest.fn(),keywords=jest.fn(),recalculate=jest.fn(),history=jest.fn();
 const id="41d8c26b-6c91-4ab8-817d-d8bd7216839e";
 const body={name:"QA",active:true,fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:"2026-12-01",effectiveTo:null,subjectMode:"list",matchMode:"and",employeeIds:["e"],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:[],mealShiftFormula:"0",mealOvertimeFormula:"0",description:"",formulaRows:[{scope:"MONTH",kind:"column",key:"TOTAL",label:"Tổng",expression:"SUM(DATES!WORKMINUTE)",result:"number",company:true,personal:false,description:""}]};
 beforeAll(async()=>{
  const module=await Test.createTestingModule({controllers:[AttendanceTemplateController],providers:[{provide:AttendanceTemplatePeriodService,useValue:{change:changePeriod,report}},{provide:AttendanceTemplateService,useValue:{reportVersion,calculationFile,people,list,detail,setStatus,create,keywords,recalculate,history}},{provide:PrismaService,useValue:{userAccount:{findUnique:async()=>({adminRole:"user",accountStatus:"active",customPermissionsEnabled:false,permissionGroup:{status:"active",permissions}})},permissionDefinition:{findMany:async()=>["permission.attendance-timesheets.view","permission.attendance-timesheets.manage","permission.attendance-period.lock"].map(key=>({key}))}}}]}).overrideGuard(JwtAuthGuard).useValue({canActivate:(ctx:ExecutionContext)=>{ctx.switchToHttp().getRequest().user=actor;return true;}}).compile();
  app=module.createNestApplication();app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));await app.init();
 });
 afterAll(async()=>{await app.close();});
 beforeEach(()=>{permissions=["permission.attendance-timesheets.view"];jest.clearAllMocks();list.mockResolvedValue({items:[]});detail.mockResolvedValue({id});setStatus.mockResolvedValue([]);create.mockResolvedValue({id});keywords.mockResolvedValue({formulaKeywords:[]});recalculate.mockResolvedValue({count:0,job:null});history.mockResolvedValue({items:[]});});
 it("guards the private report version and rejects arbitrary employee scopes",async()=>{
  const path="/attendance-templates/"+id+"/report-version";
  const query={month:"2026-12",page:2,q:"QA"};
  await request(app.getHttpServer()).get(path).query(query).expect(200)
    .expect("Cache-Control","private, no-store").expect({version:"v"});
  expect(reportVersion).toHaveBeenCalledWith(actor,id,expect.objectContaining(query));
  await request(app.getHttpServer()).get(path).query({...query,month:"2026-13"}).expect(400);
  await request(app.getHttpServer()).get(path).query({...query,employeeId:id}).expect(400);
  permissions=[];
  await request(app.getHttpServer()).get(path).query(query).expect(403);
  expect(reportVersion).toHaveBeenCalledTimes(1);
 });
 it("downloads only a valid one-person request and disables shared caching",async()=>{
  const path="/attendance-templates/calculation-file";
  const query={month:"2026-12",employeeId:id};
  calculationFile.mockResolvedValueOnce({filename:"[E]Test.xlsx",body:Buffer.from("PK")});
  await request(app.getHttpServer()).get(path).query(query).expect(200)
   .expect("Cache-Control","private, no-store").expect("Content-Disposition",'attachment; filename="[E]Test.xlsx"')
   .expect("Content-Type",/spreadsheetml.sheet/);
  expect(calculationFile).toHaveBeenCalledWith(actor,expect.objectContaining(query));
  calculationFile.mockClear();
  for(const invalid of [{employeeId:"all"},{month:"2026-13"},{templateId:"bad"},{salary:"1"}]){
   await request(app.getHttpServer()).get(path).query({...query,...invalid}).expect(400);
  }
  permissions=[];
  await request(app.getHttpServer()).get(path).query(query).expect(403);
  expect(calculationFile).not.toHaveBeenCalled();
 });
 it("accepts an exact seeded employee ID but no wildcard, list or malformed slug",async()=>{
  const path="/attendance-templates/calculation-file";
  const query={month:"2026-12",employeeId:"emp-003"};
  calculationFile.mockResolvedValueOnce({filename:"[HL-003]Test.xlsx",body:Buffer.from("PK")});
  await request(app.getHttpServer()).get(path).query(query).expect(200);
  expect(calculationFile).toHaveBeenCalledWith(actor,expect.objectContaining(query));
  calculationFile.mockClear();
  for(const employeeId of ["emp-*","emp-003/","emp-3",["emp-001","emp-002"]]){
   await request(app.getHttpServer()).get(path).query({...query,employeeId}).expect(400);
  }
  permissions=[];
  await request(app.getHttpServer()).get(path).query(query).expect(403);
  expect(calculationFile).not.toHaveBeenCalled();
 });
 it("routes the dictionary before UUID routes and applies the attendance read guard",async()=>{
  await request(app.getHttpServer()).get("/attendance-templates/keywords").expect(200,{formulaKeywords:[]});
  expect(keywords).toHaveBeenCalledTimes(1);
  permissions=[];await request(app.getHttpServer()).get("/attendance-templates/keywords").expect(403);
  expect(keywords).toHaveBeenCalledTimes(1);
 });
 it("guards template recalculation and validates the whole operation body",async()=>{
  await request(app.getHttpServer()).post(`/attendance-templates/${id}/recalculate`).send({month:"2026-12",mode:"all"}).expect(403);
  permissions=["permission.attendance-timesheets.manage"];
  await request(app.getHttpServer()).post(`/attendance-templates/${id}/recalculate`).send({month:"2026-12",mode:"all"}).expect(201,{count:0,job:null});
  expect(recalculate).toHaveBeenCalledWith(actor,id,"2026-12","all");
  recalculate.mockClear();
  await request(app.getHttpServer()).post(`/attendance-templates/${id}/recalculate`).send({month:"2026-13",mode:"all"}).expect(400);
  await request(app.getHttpServer()).post(`/attendance-templates/${id}/recalculate`).send({month:"2026-12",mode:"all",employeeIds:["outside"]}).expect(400);
  expect(recalculate).not.toHaveBeenCalled();
 });
 it("requires the lock permission for a scoped close and rejects arbitrary members",async()=>{
  await request(app.getHttpServer()).post(`/attendance-templates/${id}/period`).send({month:"2026-12",action:"lock"}).expect(403);
  permissions=["permission.attendance-timesheets.view","permission.attendance-period.lock"];
  changePeriod.mockResolvedValue({lockedAt:null,requestsLockedAt:null});
  await request(app.getHttpServer()).post(`/attendance-templates/${id}/period`).send({month:"2026-12",action:"requests_lock"}).expect(201);
  expect(changePeriod).toHaveBeenCalledWith(actor,id,{month:"2026-12",action:"requests_lock"});
  changePeriod.mockClear();
  await request(app.getHttpServer()).post(`/attendance-templates/${id}/period`).send({month:"2026-12",action:"approve_all"}).expect(400);
  await request(app.getHttpServer()).post(`/attendance-templates/${id}/period`).send({month:"2026-12",action:"lock",employeeIds:["outside"]}).expect(400);
  expect(changePeriod).not.toHaveBeenCalled();
 });
 it("requires a period and attendance read permission for template history",async()=>{
  await request(app.getHttpServer()).get(`/attendance-templates/${id}/history?month=2026-12`).expect(200,{items:[]});
  await request(app.getHttpServer()).get(`/attendance-templates/${id}/history`).expect(400);
  permissions=[];await request(app.getHttpServer()).get(`/attendance-templates/${id}/history?month=2026-12`).expect(403);
 });
 it("guards and validates configuration membership independently of reporting",async()=>{
  people.mockResolvedValue({items:[],total:0});
  await request(app.getHttpServer()).get(`/attendance-templates/${id}/people?month=2026-12&page=2&limit=10`).expect(200,{items:[],total:0});
  expect(people).toHaveBeenCalledWith(actor,id,{month:"2026-12",page:2,limit:10});
  people.mockClear();
  await request(app.getHttpServer()).get(`/attendance-templates/${id}/people?month=2026-13`).expect(400);
  await request(app.getHttpServer()).get(`/attendance-templates/${id}/people?month=2026-12&employeeIds=outside`).expect(400);
  permissions=[];await request(app.getHttpServer()).get(`/attendance-templates/${id}/people?month=2026-12`).expect(403);
  expect(people).not.toHaveBeenCalled();
 });
 it("lets a viewer load details, but does not let them change status",async()=>{
  await request(app.getHttpServer()).get(`/attendance-templates/${id}`).expect(200,{id});
  await request(app.getHttpServer()).post("/attendance-templates/status").send({ids:[id],active:false}).expect(403);
  expect(setStatus).not.toHaveBeenCalled();
 });
 it("denies all reads without an attendance permission",async()=>{permissions=[];await request(app.getHttpServer()).get("/attendance-templates").expect(403);expect(list).not.toHaveBeenCalled();});
 it("routes authorized bulk status to its own handler, not the id route",async()=>{
  permissions=["permission.attendance-timesheets.manage"];
  await request(app.getHttpServer()).post("/attendance-templates/status").send({ids:[id],active:false}).expect(201,[]);
  expect(setStatus).toHaveBeenCalledWith(actor,[id],false);
 });
 it.each([{ids:[],active:false},{ids:[id],active:"false"},{ids:["invalid"],active:false}])("rejects malformed bulk status %#",async input=>{
  permissions=["permission.attendance-timesheets.manage"];await request(app.getHttpServer()).post("/attendance-templates/status").send(input).expect(400);expect(setStatus).not.toHaveBeenCalled();
 });
 it("accepts nested formulas and rejects unsupported fields inside them",async()=>{
  permissions=["permission.attendance-timesheets.manage"];
  await request(app.getHttpServer()).post("/attendance-templates").send(body).expect(201,{id});
  create.mockClear();await request(app.getHttpServer()).post("/attendance-templates").send({...body,formulaRows:[{...body.formulaRows[0],execute:"javascript"}]}).expect(400);expect(create).not.toHaveBeenCalled();
 });
 it("accepts expanded text and no-value relative date conditions for authorized editors",async()=>{
  const input={...body,subjectMode:"criteria",employeeIds:[],criteriaGroups:[{conditions:[{field:"code",operator:"contains",ids:["HL-"]},{field:"startDate",operator:"current_month",ids:[]}]}]};
  await request(app.getHttpServer()).post("/attendance-templates").send(input).expect(403);
  permissions=["permission.attendance-timesheets.manage"];
  await request(app.getHttpServer()).post("/attendance-templates").send(input).expect(201,{id});
  expect(create).toHaveBeenCalledWith(actor,expect.objectContaining({criteriaGroups:input.criteriaGroups}));
  create.mockClear();
  await request(app.getHttpServer()).post("/attendance-templates").send({...input,criteriaGroups:[{conditions:[{field:"taxCode",operator:"contains",ids:["test"]}]}]}).expect(400);
  expect(create).not.toHaveBeenCalled();
 });

});
