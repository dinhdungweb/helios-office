import {BadRequestException,Body,ConflictException,Controller,ForbiddenException,Param,Put,UseGuards} from "@nestjs/common";
import {ApiBearerAuth,ApiTags} from "@nestjs/swagger";
import {Prisma} from "@prisma/client";
import {Type} from "class-transformer";
import {ArrayMaxSize,ArrayMinSize,IsArray,IsIn,IsInt,IsString,IsUUID,Matches,Max,Min,ValidateNested} from "class-validator";
import {AuditService} from "../../common/audit/audit.service";
import {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {PrismaService} from "../../common/prisma/prisma.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import {CurrentUser} from "../auth/current-user.decorator";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {EmployeeRecordsService} from "../employee-records/employee-records.service";
import {definitionKey,employeeCustomValueKey} from "./employee-field-keys";
import {AttendanceDocumentBatch,documentPostings} from "./attendance-source-documents";
import {settledAdvances} from "./attendance-settlements";
import {postingKeys,postingsName,postingTable,type Posting} from "./attendance-postings";

class PostingDto implements Posting {
  @IsString() @Matches(/^[\w.:-]{1,100}$/) sourceId!:string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) date!:string;
  @IsIn(postingKeys) metric!:string;
  @IsInt() @Min(-1e12) @Max(1e12) amount!:number;
  @IsIn(["posted","void"]) status!:"posted"|"void";
}
class PostingsDto {
  @IsUUID("4") fieldId!:string;
  @IsInt() @Min(1) fieldVersion!:number;
  @IsInt() @Min(0) @Max(2147483646) version!:number;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @ValidateNested({each:true}) @Type(()=>PostingDto) entries!:PostingDto[];
}

@ApiTags("employees")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("employees/:id/attendance-postings")
export class AttendancePostingsController {
  constructor(private readonly prisma:PrismaService,private readonly records:EmployeeRecordsService,
    private readonly pii:PiiCipherService,private readonly audit:AuditService){}

  @Put("documents")
  writeDocuments(@CurrentUser() user:AuthenticatedUser,@Param("id") employeeId:string,@Body() dto:AttendanceDocumentBatch){
    const {documents,...version}=dto;
    return this.write(user,employeeId,{...version,entries:documentPostings(documents)});
  }

  @Put()
  async write(@CurrentUser() user:AuthenticatedUser,@Param("id") employeeId:string,@Body() dto:PostingsDto){
    if(user.account?.adminRole!=="system_admin"||!(await this.records.access(user,employeeId)).canManageSensitive)
      throw new ForbiddenException("Cần quyền quản trị và sửa hồ sơ nhạy cảm trong phạm vi.");
    const conflict=()=>new ConflictException("Bảng phát sinh đã thay đổi. Tải lại dữ liệu và đối chiếu trước khi ghi.");
    try{
      return await this.prisma.$transaction(async tx=>{
        const {fieldId,fieldVersion,version}=dto;
        await tx.$queryRaw`SELECT "id" FROM "EmployeeField" WHERE "id"=${fieldId} FOR SHARE`;
        const fields=await tx.employeeField.findMany({where:{active:true,name:postingsName,type:"tableplus"},take:2});
        if(fields.length!==1||fields[0].id!==fieldId||fields[0].version!==fieldVersion)throw conflict();
        const table=postingTable(JSON.parse(this.pii.decrypt(fields[0].definition,definitionKey)));
        const row=await tx.employeeCustomFieldValue.findUnique({where:{employeeId_fieldId:{employeeId,fieldId}}});
        const key=employeeCustomValueKey(employeeId,fieldId);
        const before=row?table.decode(JSON.parse(this.pii.decrypt(row.value,key))):[];
        const id=(p:Posting)=>p.sourceId+"/"+p.metric;
        const merged=new Map(before.map(p=>[id(p),p]));
        const batch=table.decode(table.encode(dto.entries));
        for(const entry of batch)merged.set(id(entry),entry);
        const after=[...merged.values()];
        if(JSON.stringify(before)===JSON.stringify(after))return {version:row?.version??0,updated:false};
        if((row?.version??0)!==version)throw conflict();
        settledAdvances(after);
        const openings=new Set<string>();
        for(const p of after){
          if(p.status!=="posted"||p.metric!=="ADVANCE_PERIOD_MONEY"||!p.sourceId.startsWith("doc:opening:"))continue;
          if(openings.has(p.date))throw new BadRequestException("Trùng số dư tạm ứng đầu ngày.");
          openings.add(p.date);
        }
        const value=this.pii.encrypt(JSON.stringify(table.encode(after)),key);
        if(!row)await tx.employeeCustomFieldValue.create({data:{employeeId,fieldId,value}});
        else if(!(await tx.employeeCustomFieldValue.updateMany({where:{employeeId,fieldId,version},data:{value,version:{increment:1}}})).count)throw conflict();
        await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account?.employeeId??undefined,
          action:"employee_custom_fields.update",entityType:"Employee",entityId:employeeId,
          afterValue:{fieldIds:[fieldId],source:"attendance-postings",count:batch.length,version:version+1}}});
        return {version:version+1,updated:true};
      });
    }catch(error){
      if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")throw conflict();
      throw error;
    }
  }
}
