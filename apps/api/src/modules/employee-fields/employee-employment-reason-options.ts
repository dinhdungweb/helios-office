import type {PrismaService} from "../../common/prisma/prisma.service";
export async function employeeEmploymentReasonOptions(prisma:PrismaService){const rows=await prisma.employeeEmploymentReason.findMany({select:{id:true,name:true},orderBy:[{name:"asc"},{id:"asc"}]});return rows.map(row=>({value:row.id,label:row.name,description:""}));}
