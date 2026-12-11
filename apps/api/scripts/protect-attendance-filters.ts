import {resolve} from "node:path";
import {ConfigService} from "@nestjs/config";
import {config as loadEnv} from "dotenv";
import {PiiCipherService} from "../src/common/pii/pii-cipher.service";
import {PrismaService} from "../src/common/prisma/prisma.service";
import {protectAttendanceFilterStorage} from "../src/common/pii/attendance-filter-storage";

async function main(){
 const flags=process.argv.slice(2);
 if(flags.length>1||flags.some(flag=>!["--apply","--dry-run"].includes(flag)))throw new Error("Dùng --dry-run hoặc --apply.");
 for(const path of [resolve(process.cwd(),".env"),resolve(process.cwd(),"../../.env")])loadEnv({path,quiet:true});
 if(!process.env.DATABASE_URL||!process.env.PII_ENCRYPTION_KEY||!process.env.PII_INDEX_KEY)throw new Error("Thiếu cấu hình DB hoặc khóa PII.");
 const pii=new PiiCipherService(new ConfigService());pii.onModuleInit();
 const prisma=new PrismaService();
 try{
  const report=await protectAttendanceFilterStorage(prisma,pii,flags.includes("--apply"));
  console.log(JSON.stringify({apply:flags.includes("--apply"),...report}));
  if(report.concurrent)throw new Error("Có cấu hình vừa thay đổi; chạy lại để hoàn tất bảo vệ dữ liệu.");
 }finally{await prisma.$disconnect();}
}
main().catch(()=>{console.error("Không hoàn tất bảo vệ điều kiện bảng công. Kiểm tra cấu hình khóa và nhật ký vận hành; không ghi giá trị điều kiện ra console.");process.exitCode=1;});
