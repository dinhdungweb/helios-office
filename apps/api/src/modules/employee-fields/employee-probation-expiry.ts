import type {PrismaService} from "../../common/prisma/prisma.service";

// Trial retains the most recently declared probation end, including future,
// expired and terminated records. A later ordinary contract does not replace it.
// Read dates and type flags only; contract money, notes and files stay unselected.
export async function employeeProbationExpiries(prisma:PrismaService,employeeIds:string[]){
 if(!employeeIds.length)return [];
 const rows=await prisma.contract.findMany({where:{employeeId:{in:employeeIds},contractType:{isProbation:true}},select:{employeeId:true,endDate:true},orderBy:[{createdAt:"desc"},{id:"desc"}]});
 const seen=new Set<string>();
 return rows.filter(row=>{if(seen.has(row.employeeId))return false;seen.add(row.employeeId);return true;});
}
