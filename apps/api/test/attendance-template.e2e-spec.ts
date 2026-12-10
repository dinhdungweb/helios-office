import {ValidationPipe,type ExecutionContext,type INestApplication} from "@nestjs/common";
import {Test} from "@nestjs/testing";
import request from "supertest";
import {PrismaService} from "../src/common/prisma/prisma.service";
import {JwtAuthGuard} from "../src/modules/auth/jwt-auth.guard";
import {AttendanceTemplateController} from "../src/modules/attendance/attendance-template.controller";
import {AttendanceTemplateService} from "../src/modules/attendance/attendance-template.service";
import type {AuthenticatedUser} from "../src/modules/auth/auth.types";
describe("attendance template HTTP guards and DTO",()=>{
 let app:INestApplication,permissions:string[];
 const actor={sub:"viewer",roles:[],claims:{},account:{id:"viewer",employeeId:"e",adminRole:"user",accountStatus:"active"}} as unknown as AuthenticatedUser;
 const list=jest.fn(),detail=jest.fn(),setStatus=jest.fn(),create=jest.fn();
 const id="41d8c26b-6c91-4ab8-817d-d8bd7216839e";
 const body={name:"QA",active:true,fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:"2026-12-01",effectiveTo:null,subjectMode:"list",matchMode:"and",employeeIds:["e"],departmentIds:[],positionIds:[],jobTitleIds:[],viewerIds:[],mealShiftFormula:"0",mealOvertimeFormula:"0",description:"",formulaRows:[{scope:"MONTH",kind:"column",key:"TOTAL",label:"Tổng",expression:"SUM(DATES!WORKMINUTE)",result:"number",company:true,personal:false,description:""}]};
 beforeAll(async()=>{
  const module=await Test.createTestingModule({controllers:[AttendanceTemplateController],providers:[{provide:AttendanceTemplateService,useValue:{list,detail,setStatus,create}},{provide:PrismaService,useValue:{userAccount:{findUnique:async()=>({adminRole:"user",accountStatus:"active",customPermissionsEnabled:false,permissionGroup:{status:"active",permissions}})},permissionDefinition:{findMany:async()=>["permission.attendance-timesheets.view","permission.attendance-timesheets.manage"].map(key=>({key}))}}}]}).overrideGuard(JwtAuthGuard).useValue({canActivate:(ctx:ExecutionContext)=>{ctx.switchToHttp().getRequest().user=actor;return true;}}).compile();
  app=module.createNestApplication();app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));await app.init();
 });
 afterAll(async()=>{await app.close();});
 beforeEach(()=>{permissions=["permission.attendance-timesheets.view"];jest.clearAllMocks();list.mockResolvedValue({items:[]});detail.mockResolvedValue({id});setStatus.mockResolvedValue([]);create.mockResolvedValue({id});});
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
