import type {AttendanceTemplateInput,TemplateFormulaRow,TemplateViewerRule} from "./attendance-template-types";

export type TemplateFormulaDraft=Partial<TemplateFormulaRow>;
export type TemplateViewerDraft={employeeId:string;mode:TemplateViewerRule["mode"]|""};
export function completeTemplateViewers(rows:TemplateViewerDraft[]) {
  const rules:TemplateViewerRule[]=[];
  for(const [index,row] of rows.entries()){
    if(!row.employeeId&&!row.mode)continue;
    if(!row.employeeId||(!row.mode&&!/^@supervisor:[^:]+$/.test(row.employeeId)))return {ok:false as const,error:"Chọn người xem và phạm vi Xem theo ở dòng "+(index+1)+"."};
    if(rules.some(item=>item.employeeId===row.employeeId))return {ok:false as const,error:"Đối tượng xem đã được chọn ở dòng khác."};
    rules.push({employeeId:row.employeeId,mode:row.mode});
  }
  return {ok:true as const,rules};
}
export type AttendanceTemplateDraft=Omit<AttendanceTemplateInput,"subjectMode"|"fromDay"|"toDay"|"formulaRows"|"viewerRules"> & {
  viewerRules?:TemplateViewerDraft[];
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
