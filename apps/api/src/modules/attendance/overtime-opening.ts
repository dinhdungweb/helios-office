import {BadRequestException, ConflictException} from "@nestjs/common";
import {IsIn, IsOptional, IsUUID, Matches} from "class-validator";
import PizZip from "pizzip";
import * as ExcelJS from "exceljs";
import {Prisma} from "@prisma/client";
import type {PrismaService} from "../../common/prisma/prisma.service";

export class OpeningQuery {
  @Matches(/^20\d\d-(0[1-9]|1[0-2])$/) month!:string;
  @Matches(/^20\d\d$/) year!:string;
  @IsOptional() @IsUUID() templateId?:string;
}
export class OpeningInput extends OpeningQuery {
  @IsIn(["replace","remove","clear"]) action!:"replace"|"remove"|"clear";
  @Matches(/^(0[1-9]|1[0-2])$/) cutoffMonth!:string;
  @IsOptional() @Matches(/^\d+$/) confirmCount?:string;
}

export function openingCutoff(input:OpeningInput,cycle:{endNextMonth:boolean;toDay:number}|null,today:string){
  const month=Number(input.cutoffMonth),year=Number(input.year);
  const endMonth=month+Number(cycle?.endNextMonth??false);
  const last=new Date(Date.UTC(year,endMonth,0)).getUTCDate();
  const cutoff=new Date(Date.UTC(year,endMonth-1,Math.min(last,cycle?.toDay??last)));
  if(cutoff.getUTCFullYear()!==year)throw new BadRequestException("Ngày chốt phải thuộc năm số dư.");
  if(cutoff.toISOString().slice(0,10)>=today)throw new BadRequestException("Chỉ chọn tháng công đã kết thúc.");
  return cutoff;
}

// ExcelJS expects the default SpreadsheetML namespace. Open XML SDK also
// writes a valid prefixed form. Only retry that specific representation.
async function readOpeningBook(buffer:Buffer){
  const workbook=new ExcelJS.Workbook();
  try{return await workbook.xlsx.load(buffer as unknown as ArrayBuffer);}
  catch{
    const zip=new PizZip(buffer);
    const namespace='xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
    if(!zip.file("xl/workbook.xml")?.asText().includes(namespace))throw new Error("Invalid workbook");
    for(const name of Object.keys(zip.files).filter(name=>/^xl\/(workbook|sharedStrings|styles|worksheets\/sheet\d+)\.xml$/.test(name))){
      const xml=zip.file(name)!.asText();
      if(xml.includes(namespace))zip.file(name,xml.replace(/<(\/?)x:/g,"<$1").replaceAll(namespace,namespace.replace("xmlns:x","xmlns")));
    }
    return new ExcelJS.Workbook().xlsx.load(zip.generate({type:"nodebuffer"}) as unknown as ArrayBuffer);
  }
}

type Person={id:string;code:string;attendanceCode:string|null};
export async function openingRows(file:Express.Multer.File|undefined,people:Person[],remove:boolean){
  if(!file?.buffer?.length||!file.originalname.toLowerCase().endsWith(".xlsx"))
    throw new BadRequestException("Đính kèm file excel .xlsx.");
  let workbook:ExcelJS.Workbook;
  try{workbook=await readOpeningBook(file.buffer);}
  catch{throw new BadRequestException("Không đọc được file Excel.");}
  const sheet=workbook.worksheets[0];
  if(!sheet||sheet.rowCount>10002)throw new BadRequestException("File phải có một trang dữ liệu tối đa 10.000 dòng.");
  const codes=new Map<string,Set<string>>();
  for(const person of people)for(const key of [person.code,person.attendanceCode]){
    if(!key)continue;
    const code=key.toLowerCase();
    const ids=codes.get(code)??new Set<string>();
    ids.add(person.id); codes.set(code,ids);
  }
  const rows=new Map<string,number[]>();
  sheet.eachRow((row,index)=>{
    if(index<3)return;
    const cells=Array.from({length:16},(_,i)=>row.getCell(i+1));
    if(cells.every(c=>c.value==null||c.text.trim()===""))return;
    const code=cells[1].text.trim().toLowerCase();
    const ids=codes.get(code);
    if(ids?.size!==1||cells[1].formula)throw new BadRequestException("Dòng "+index+" cần mã nhân sự hoặc mã chấm công duy nhất trong phạm vi được sửa.");
    const [id]=ids;
    if(rows.has(id))throw new BadRequestException("Dòng "+index+" trùng nhân sự trong file.");
    const hours=remove?[]:cells.slice(4).map(cell=>{
      if(cell.value==null||typeof cell.value==="string"&&!cell.value.trim())return 0;
      const raw=cell.text.trim().replace(",",".");
      if(!["string","number"].includes(typeof cell.value)||!/^\d+(\.\d+)?$/.test(raw)||Number(raw)>8784)
        throw new BadRequestException("Ô "+cell.address+" phải là số giờ không âm trong năm.");
      return Number(raw);
    });
    if(hours.reduce((a,b)=>a+b,0)>8784)throw new BadRequestException("Dòng "+index+" vượt tổng số giờ trong năm.");
    rows.set(id,hours);
  });
  if(!rows.size)throw new BadRequestException("Không có dữ liệu từ dòng 3.");
  return rows;
}

export async function saveOpening(prisma:PrismaService,input:OpeningInput,ids:string[],rows:Map<string,number[]>,cutoff:Date|null,
  audit:Prisma.AuditLogUncheckedCreateInput,version?:Date){
  const year=Number(input.year);
  return prisma.$transaction(async tx=>{
    if(input.templateId){
      const where={id:input.templateId,active:true,updatedAt:version};
      if((await tx.attendanceTemplate.updateMany({where,data:{updatedAt:version}})).count!==1)
        throw new ConflictException("Cấu hình mẫu đã thay đổi. Hãy tải lại.");
      const period=await tx.attendanceTemplatePeriod.findUnique({where:{templateId_month:{templateId:input.templateId,month:input.month}}});
      if(period?.lockedAt)throw new ConflictException("Bảng công đã chốt.");
    }else if((await tx.attendancePeriod.findUnique({where:{month:input.month}}))?.status==="locked")
      throw new ConflictException("Bảng công đã chốt.");
    const where={year,employeeId:{in:input.action==="clear"?ids:[...rows.keys()]}};
    const previous=await tx.overtimeOpening.count({where});
    if(input.action==="clear"&&Number(input.confirmCount)!==previous)
      throw new ConflictException("Số nhân sự đã thay đổi. Kiểm tra lại trước khi xoá.");
    await tx.overtimeOpening.deleteMany({where});
    if(cutoff)await tx.overtimeOpening.createMany({data:Array.from(rows,([employeeId,hours])=>({employeeId,year,hours,cutoff}))});
    const changed=cutoff?rows.size:previous;
    await tx.auditLog.create({data:{...audit,beforeValue:{year,people:previous},afterValue:{
      year,month:input.month,cutoff:cutoff?.toISOString().slice(0,10)??null,people:changed,action:input.action
    }}});
    return {changed,count:await tx.overtimeOpening.count({where:{year,employeeId:{in:ids}}})};
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
}

export async function openingTemplate(){
  const book=new ExcelJS.Workbook();
  const sheet=book.addWorksheet("Số dư giờ làm thêm");
  const headers=["STT","Mã nhân sự/Mã chấm công","Họ và tên","Phòng ban"];
  const types=["Ngày thường","Ngày nghỉ","Ngày lễ"].flatMap(day=>[day+" - ca ngày",day+" - ca đêm"]);
  sheet.addRow([...headers,"Giờ làm thêm trong ngưỡng (miễn thuế)",null,null,null,null,null,"Giờ làm thêm vượt ngưỡng (chịu thuế)"]);
  sheet.addRow([null,null,null,null,...types,...types]);
  for(const range of ["A1:A2","B1:B2","C1:C2","D1:D2","E1:J1","K1:P1"])sheet.mergeCells(range);
  sheet.columns.forEach((col,i)=>{col.width=[7,26,25,22][i]??16;});
  sheet.getColumn(2).numFmt="@";
  for(const i of [1,2]){
    const row=sheet.getRow(i);
    row.height=36;
    row.eachCell(cell=>{
      cell.font={bold:true};
      cell.alignment={wrapText:true,horizontal:"center",vertical:"middle"};
      cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFE1EBF5"}};
    });
  }
  return {base64:Buffer.from(await book.xlsx.writeBuffer()).toString("base64")};
}
