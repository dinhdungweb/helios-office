import {ConflictException} from "@nestjs/common";
import type {TransferContext} from "../../common/import-export/import-export.types";
export function attendanceImportRange(context:TransferContext,from:string,to:string){
 const range=context.attendanceRange;
 const bounds=range?{from:from>range.from?from:range.from,to:to<range.to?to:range.to}:{from,to};
 if(bounds.from>bounds.to)throw new ConflictException("Dữ liệu import không thuộc chu kỳ của mẫu.");
 return bounds;
}
