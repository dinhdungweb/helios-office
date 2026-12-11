import {ConflictException} from "@nestjs/common";
import type {Prisma} from "@prisma/client";
import type {TransferContext} from "../../common/import-export/import-export.types";
// Run inside the handler's write transaction. An explicit same-value update
// obtains the template row lock without changing its configuration timestamp.
// Closing uses the same row, so a waiting import observes the newly closed period.
export async function assertTemplateImportWritable(tx:Pick<Prisma.TransactionClient,"attendanceTemplate"|"attendanceTemplatePeriod">,context:TransferContext){
 const target=context.options?.attendanceTemplate as {templateId?:string;month?:string;version?:string}|undefined;
 if(!target)return;
 if(!target.templateId||!target.month||!target.version||!Number.isFinite(Date.parse(target.version)))throw new ConflictException("Ngữ cảnh mẫu của tác vụ import không hợp lệ.");
 const version=new Date(target.version);
 const locked=await tx.attendanceTemplate.updateMany({where:{id:target.templateId,updatedAt:version,active:true},data:{updatedAt:version}});
 if(locked.count!==1)throw new ConflictException("Cấu hình mẫu vừa thay đổi. Kiểm tra lại file trước khi import.");
 const period=await tx.attendanceTemplatePeriod.findUnique({where:{templateId_month:{templateId:target.templateId,month:target.month}},select:{lockedAt:true}});
 if(period?.lockedAt)throw new ConflictException("Bảng công đã chốt, không import được.");
}
