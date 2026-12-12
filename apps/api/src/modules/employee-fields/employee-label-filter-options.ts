import type {PrismaService} from "../../common/prisma/prisma.service";
// Keep inactive identities available for saved attendance predicates.
export async function employeeLabelFilterOptions(prisma:PrismaService,includeDeleted=false){
 const rows=await prisma.employeeLabel.findMany({where:includeDeleted?{}:{deletedAt:null},select:{id:true,name:true},orderBy:[{sortOrder:"asc"},{id:"asc"}]});
 return rows.map(row=>({value:row.id,label:row.name,description:""}));
}
