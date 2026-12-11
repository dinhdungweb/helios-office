import type {AttendanceTemplateInput,TemplateFormulaRow} from "./attendance-template-types";

export type TemplateFormulaDraft=Partial<TemplateFormulaRow>;
export type AttendanceTemplateDraft=Omit<AttendanceTemplateInput,"subjectMode"|"fromDay"|"toDay"|"formulaRows"> & {
  subjectMode:AttendanceTemplateInput["subjectMode"]|"";
  fromDay:number|"";
  toDay:number|"";
  formulaRows:TemplateFormulaDraft[];
};

// A blank row is an editing affordance, never a fabricated calculation.
export function completeTemplateFormulaRows(rows:TemplateFormulaDraft[]):{ok:true;rows:TemplateFormulaRow[]}|{ok:false;error:string}{
  const completed:TemplateFormulaRow[]=[];
  for(const [index,row] of rows.entries()){
    const used=Object.values(row).some(value=>typeof value==="string"?value.trim()!=="":value!==undefined);
    if(!used)continue;
    if(!row.scope||!row.kind||!row.key?.trim()||!row.label?.trim()||!row.expression?.trim())return {ok:false,error:`Hoàn tất bảng, loại thay đổi, tên cột, từ khóa và công thức ở dòng ${index+1}.`};
    if(row.kind==="constant"&&row.scope!=="MONTH")return {ok:false,error:`Hằng số ở dòng ${index+1} chỉ áp dụng cho bảng Tháng.`};
    completed.push({...row,scope:row.scope,kind:row.kind,key:row.key.trim(),label:row.label.trim(),expression:row.expression.trim(),result:row.result??"number",personal:row.personal??false,company:row.company??false,description:row.description??""});
  }
  return {ok:true,rows:completed};
}
