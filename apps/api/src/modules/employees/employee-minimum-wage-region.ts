import {BadRequestException} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import type {PrismaService} from "../../common/prisma/prisma.service";

type Reader=Pick<PrismaService,"employeeMinimumWageRegion">;
export async function validateEmployeeMinimumWageRegion(prisma:Reader,id:string|null|undefined,previous?:string|null){
 if(id==null)return;
 const row=await prisma.employeeMinimumWageRegion.findUnique({where:{id},select:{id:true,active:true}});
 if(!row||!row.active&&id!==previous)throw new BadRequestException("Vùng lương không tồn tại hoặc không còn hoạt động.");
}
export async function lockEmployeeMinimumWageRegion(tx:Prisma.TransactionClient,id:string|null|undefined,previous?:string|null,employeeId?:string){
 if(id==null)return;
 // An editor's earlier read may be stale. Retaining an inactive region is allowed
 // only when it is still assigned to this employee at the time of the write.
 if(employeeId){
  await tx.$queryRaw`SELECT "id" FROM "Employee" WHERE "id"=${employeeId} FOR UPDATE`;
  const rows=await tx.$queryRaw<{minimumWageRegionId:string}[]>`SELECT "regionId" AS "minimumWageRegionId" FROM "EmployeeWageAssignment" WHERE "employeeId"=${employeeId}`;
  previous=rows[0]?.minimumWageRegionId;
 }
 await tx.$queryRaw`SELECT "id" FROM "EmployeeMinimumWageRegion" WHERE "id"=${id} FOR SHARE`;
 await validateEmployeeMinimumWageRegion(tx,id,previous);
}
