import type {PrismaService} from "../../common/prisma/prisma.service";
// Trial retains inactive types in the attendance predicate catalog, so old
// membership conditions remain selectable even after a type stops accepting new certificates.
export async function employeeCertificateFilterOptions(prisma:PrismaService){
 const rows=await prisma.employeeCertificateType.findMany({select:{id:true,name:true},orderBy:[{name:"asc"},{id:"asc"}]});
 return rows.map(row=>({value:row.id,label:row.name,description:""}));
}
