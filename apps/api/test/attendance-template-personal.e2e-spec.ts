import {ValidationPipe,type ExecutionContext,type INestApplication} from "@nestjs/common";
import {Test} from "@nestjs/testing";
import request from "supertest";
import {JwtAuthGuard} from "../src/modules/auth/jwt-auth.guard";
import {AttendanceTemplatePersonalController} from "../src/modules/attendance/attendance-template-personal.controller";
import {AttendanceTemplatePersonalService} from "../src/modules/attendance/attendance-template-personal.service";
describe("personal template HTTP boundary",()=>{
 let app:INestApplication,authenticated=true;
 const actor={account:{id:"account",employeeId:"self",effectivePermissionKeys:[]}},list=jest.fn(),report=jest.fn(),id="41d8c26b-6c91-4ab8-817d-d8bd7216839e";
 beforeAll(async()=>{
  const module=await Test.createTestingModule({controllers:[AttendanceTemplatePersonalController],providers:[{provide:AttendanceTemplatePersonalService,useValue:{list,report}}]}).overrideGuard(JwtAuthGuard).useValue({canActivate:(ctx:ExecutionContext)=>{ctx.switchToHttp().getRequest().user=actor;return authenticated;}}).compile();
  app=module.createNestApplication();app.useGlobalPipes(new ValidationPipe({whitelist:true,forbidNonWhitelisted:true,transform:true}));await app.init();
 });
 afterAll(()=>app.close());beforeEach(()=>{authenticated=true;jest.clearAllMocks();list.mockResolvedValue({items:[]});report.mockResolvedValue({rows:[]});});
 it("allows own templates with JWT alone, not an HR administration grant",async()=>{
  await request(app.getHttpServer()).get("/attendance-template-personal?month=2026-12").expect(200,{items:[]});expect(list).toHaveBeenCalledWith(actor,"2026-12");
  await request(app.getHttpServer()).get(`/attendance-template-personal/${id}?month=2026-12`).expect(200,{rows:[]});expect(report).toHaveBeenCalledWith(actor,id,"2026-12");
 });
 it("rejects impersonation query fields, malformed UUIDs/months and anonymous requests",async()=>{
  for(const path of [`/attendance-template-personal/${id}?month=2026-12&employeeId=outside`,`/attendance-template-personal/not-uuid?month=2026-12`,`/attendance-template-personal/${id}?month=2026-13`])await request(app.getHttpServer()).get(path).expect(400);
  authenticated=false;await request(app.getHttpServer()).get(`/attendance-template-personal/${id}?month=2026-12`).expect(403);expect(report).not.toHaveBeenCalled();
 });
});
