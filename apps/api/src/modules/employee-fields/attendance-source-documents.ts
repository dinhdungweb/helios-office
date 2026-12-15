import {BadRequestException} from "@nestjs/common";
import {Type} from "class-transformer";
import {ArrayMaxSize,ArrayMinSize,IsArray,IsIn,IsInt,IsString,IsUUID,Matches,Max,Min,ValidateIf,ValidateNested} from "class-validator";
import {settlementId} from "./attendance-settlements";
import type {Posting} from "./attendance-postings";

const types = ["contract","order","revenue","receipt","commission","advance","clearance","opening"] as const;
type DocumentKind = typeof types[number];

export class AttendanceSourceDocument {
  @IsString() @Matches(/^[\w.:-]{1,75}$/) sourceId!:string;
  @ValidateIf((_,v)=>v!==undefined) @IsString() @Matches(/^[\w.-]{1,75}$/) advanceSourceId?:string;
  @IsIn(types) kind!:DocumentKind;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) date!:string;
  @IsIn(["posted","void"]) status!:"posted"|"void";
  @IsInt() @Min(-1e12) @Max(1e12) amount!:number;
  @ValidateIf((_,v)=>v!==undefined) @IsInt() @Min(-1e12) @Max(1e12) beforeVat?:number;
}

export class AttendanceDocumentBatch {
  @IsUUID("4") fieldId!:string;
  @IsInt() @Min(1) fieldVersion!:number;
  @IsInt() @Min(0) @Max(2147483646) version!:number;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @ValidateNested({each:true})
  @Type(()=>AttendanceSourceDocument) documents!:AttendanceSourceDocument[];
}

// The source supplies the share credited to this employee, including a zero
// amount for a count-only order. Never infer commission, VAT or payment.
export function documentPostings(documents:AttendanceSourceDocument[]):Posting[]{
  const entries:Posting[]=[];
  for(const {kind,sourceId,date,status,amount,beforeVat,advanceSourceId} of documents){
    const post=(metric:string,value:number)=>entries.push({
      sourceId:"doc:"+kind+":"+sourceId,date,status,metric,amount:value
    });
    if(kind!=="receipt"&&beforeVat!==undefined)
      throw new BadRequestException("Chỉ phiếu thu có số tiền trước thuế.");
    if(advanceSourceId!==undefined){
      if(kind!=="clearance")throw new BadRequestException("Chỉ phiếu hoàn ứng được tham chiếu phiếu chi.");
      entries.push({sourceId:settlementId(advanceSourceId,sourceId),date,status,metric:"ADVANCE_CLEAR_MONEY",amount});
      continue;
    }
    switch(kind){
      case "order":
      case "contract":
        post(kind==="order"?"CRM_PURCHASE":"CRM_CONTRACT",1);
        post("CRM_MONEY",amount);
        break;
      // Trial 578, DS1423: the standalone CRM "Doanh số" form has
      // one amount. Both income cells change, CRM_MONEY stays empty.
      case "revenue":
        post("INCOME_MONEY",amount);
        post("INCOME_BEFORE_VAT_MONEY",amount);
        break;
      case "receipt":
        if(beforeVat===undefined)throw new BadRequestException("Thiếu số tiền trước thuế của phiếu thu.");
        post("INCOME_MONEY",amount);
        post("INCOME_BEFORE_VAT_MONEY",beforeVat);
        break;
      case "commission":post("CRM_COMMISSION",amount);break;
      case "advance":post("FINANCE_ADVANCE_MONEY",amount);break;
      case "clearance":post("ADVANCE_CLEAR_MONEY",amount);break;
      case "opening":post("ADVANCE_PERIOD_MONEY",amount);break;
      default:throw new BadRequestException("Loại chứng từ không hợp lệ.");
    }
  }
  return entries;
}
