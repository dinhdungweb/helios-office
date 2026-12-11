import {BadRequestException} from "@nestjs/common";
import {Prisma} from "@prisma/client";

// Called inside the qualification write transaction. The FK is kept separate
// from legacy name/number fields; no classification is guessed for old records.
export async function setCertificateType(tx:Prisma.TransactionClient,qualificationId:string,kind:string,typeId:string|null|undefined){
 if(kind!=="certificate"){
  if(typeId)throw new BadRequestException("Loại chứng chỉ chỉ áp dụng cho bản ghi chứng chỉ.");
  await tx.employeeQualificationCertificateType.deleteMany({where:{qualificationId}});return null;
 }
 if(typeId===undefined)return undefined;
 if(typeId===null){await tx.employeeQualificationCertificateType.deleteMany({where:{qualificationId}});return null;}
 await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "EmployeeCertificateType" WHERE "id"=${typeId} FOR SHARE`);
 const type=await tx.employeeCertificateType.findUnique({where:{id:typeId},select:{id:true,active:true}});
 const current=await tx.employeeQualificationCertificateType.findUnique({where:{qualificationId},select:{typeId:true}});
 if(!type||!type.active&&current?.typeId!==type.id)throw new BadRequestException("Loại chứng chỉ không tồn tại hoặc đã ngừng sử dụng.");
 await tx.employeeQualificationCertificateType.upsert({where:{qualificationId},create:{qualificationId,typeId},update:{typeId}});return typeId;
}
