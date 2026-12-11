import {Prisma} from "@prisma/client";
import type {PrismaService} from "../../common/prisma/prisma.service";

type Author={entityId:string;actorAccountId:string|null};

// Account identity is recorded by the authenticated HTTP audit context. Never
// infer an old actor from today's manager, linked account, or free-text payload.
export async function employeeProfileAuthors(prisma:PrismaService,ids:string[],creator:boolean,updater:boolean){
 if(!ids.length)return {creators:[] as Author[],updaters:[] as Author[]};
 const [creators,updaters]=await Promise.all([
  creator?prisma.$queryRaw<Author[]>(Prisma.sql`
   SELECT DISTINCT ON ("entityId") "entityId", "actorAccountId" FROM "AuditLog"
   WHERE "entityType"='Employee' AND "source"='domain' AND "action"='employee.create'
     AND "entityId" IN (${Prisma.join(ids)})
   ORDER BY "entityId", "createdAt" ASC, "id" ASC`):[],
  updater?prisma.$queryRaw<Author[]>(Prisma.sql`
   SELECT DISTINCT ON ("entityId") "entityId", "actorAccountId" FROM "AuditLog"
   WHERE "entityType"='Employee' AND "source"='domain' AND "action" IN ('employee.create','employee.update')
     AND "entityId" IN (${Prisma.join(ids)})
   ORDER BY "entityId", "createdAt" DESC, "id" DESC`):[]
 ]);
 return {creators,updaters};
}
