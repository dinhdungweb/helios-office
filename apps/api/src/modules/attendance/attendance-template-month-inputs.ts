import {BadRequestException} from "@nestjs/common";
import type {Prisma} from "@prisma/client";
import type {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {definitionKey,employeeCustomValueKey} from "../employee-fields/employee-field-keys";
import {normalizeEmployeeField,normalizeEmployeeFieldValue} from "../employee-fields/employee-field-values";
import type {TemplateValues} from "./attendance-template-formulas";

export const monthInputLabels = {
  LABOR_GROUP: "Nhóm lao động",
  QUANTUM_TITLE: "Ngạch bậc lương",
  PREMIUM_CARD: "Số thẻ BHYT",
  BRANCH_ADDRESS: "Địa chỉ Chi nhánh",
  COMPANY_ADDRESS: "Địa chỉ công ty",
  BANK_INTERNATIONAL_NAME: "Tên quốc tế của ngân hàng",
  BANK_ID: "ID ngân hàng",
  BANK_CODE: "Mã ngân hàng",
  SALARY_COEFFICIENT: "Hệ số lương (ngạch bậc)",
  WORK_HOUR_DAY: "Giờ làm việc/ngày theo vị trí",
  WORK_HOUR_WEEK: "Giờ làm việc/tuần theo vị trí",
  CRM_MONEY_LAST: "Doanh số kinh doanh tháng trước",
  INCOME_MONEY_LAST: "Doanh số thực tế kinh doanh tháng trước",
  CRM_MONEY: "Doanh số kinh doanh",
  INCOME_MONEY: "Doanh số thực tế kinh doanh",
  INCOME_BEFORE_VAT_MONEY: "Doanh số trước thuế thực tế kinh doanh",
  CRM_COMMISSION: "Hoa hồng kinh doanh",
  CRM_CONTRACT: "Số hợp đồng kinh doanh",
  CRM_PURCHASE: "Số đơn hàng kinh doanh",
  ADVANCE_PERIOD_MONEY: "Công nợ tài chính trong kỳ",
  FINANCE_ADVANCE_MONEY: "Số tiền tạm ứng trong kỳ",
  ADVANCE_CLEAR_MONEY: "Số tiền hoàn ứng trong kỳ",
};

export const monthlyFieldName = "Dữ liệu chấm công theo tháng";
export const advanceInputs = new Set(["ADVANCE_PERIOD_MONEY","FINANCE_ADVANCE_MONEY","ADVANCE_CLEAR_MONEY"]);
const profileText = new Set(["LABOR_GROUP","QUANTUM_TITLE","PREMIUM_CARD","BRANCH_ADDRESS","COMPANY_ADDRESS",
  "BANK_INTERNATIONAL_NAME","BANK_ID","BANK_CODE"]);
const prior = new Map([["CRM_MONEY_LAST","CRM_MONEY"],["INCOME_MONEY_LAST","INCOME_MONEY"]]);
type Db = Pick<Prisma.TransactionClient,"employeeField">;

function readInput(key:string, raw:unknown, linked:boolean) {
  if (raw == null || raw === "") {
    if (key === "BANK_CODE") return "0";
    if (key === "BRANCH_ADDRESS" || key === "COMPANY_ADDRESS") return 0;
    if (profileText.has(key)) return "";
    if (key.startsWith("CRM_") || key.startsWith("INCOME_") || (advanceInputs.has(key) && !linked)) return "";
    return 0;
  }
  const value = String(raw).trim();
  if (key === "PREMIUM_CARD") return value ? "•••• " + value.slice(-4) : "";
  if (profileText.has(key)) return value;
  const n = Number(value);
  if (!Number.isFinite(n) || Math.abs(n)>1e12 || (["CRM_CONTRACT","CRM_PURCHASE"].includes(key) && (!Number.isInteger(n)||n<0))
    || (key==="WORK_HOUR_DAY" && (n<0||n>24)) || (key==="WORK_HOUR_WEEK" && (n<0||n>168))) {
    throw new BadRequestException("Giá trị không hợp lệ trong dữ liệu tháng của " + key);
  }
  return n;
}

// HR-35 stores each employee's table under a separate authenticated key.
// An explicit row for the board month is required. Do not copy another
// month's amounts, infer advances from requests, or expose an entire row.
export async function monthInputReader(db:Db, ids:string[], requested:ReadonlySet<string>, month:string, pii:PiiCipherService) {
  const keys = [...requested].filter(key=>Object.hasOwn(monthInputLabels,key)).sort();
  if (!keys.length || !ids.length) return () => ({});
  const fields = await db.employeeField.findMany({
    where:{active:true,type:"tableplus",name:monthlyFieldName},take:2,
    select:{id:true,definition:true,values:{where:{employeeId:{in:ids}},select:{employeeId:true,value:true}}}
  });
  if (fields.length>1) throw new BadRequestException("Có nhiều bảng " + monthlyFieldName);
  const previous = new Date(month+"-01T00:00:00Z");
  previous.setUTCMonth(previous.getUTCMonth()-1);
  const last = previous.toISOString().slice(0,7);
  const byPerson = new Map<string,Map<string,Record<string,unknown>>>();
  const columns = new Map<string,string>();
  const field = fields[0];
  if (field) {
    const def = normalizeEmployeeField(JSON.parse(pii.decrypt(field.definition,definitionKey)));
    if (def.type!=="tableplus" || def.name!==monthlyFieldName) throw new BadRequestException("Sai cấu hình bảng dữ liệu tháng.");
    const needed = new Set(["MONTH",...keys.map(k=>prior.get(k)??k)]);
    for (const child of def.children) {
      const key = child.english?.name.trim() || child.name;
      if (!needed.has(key)) continue;
      const types = key==="MONTH" ? ["monthyear"] : profileText.has(key) ? ["char","text"] : ["money","integer","real"];
      if (columns.has(key) || !types.includes(child.type)) throw new BadRequestException("Trùng cột hoặc sai kiểu dữ liệu tháng của " + key);
      columns.set(key,child.id!);
    }
    const monthColumn = columns.get("MONTH");
    if (!monthColumn) throw new BadRequestException("Bảng dữ liệu tháng cần cột MONTH kiểu Tháng năm.");
    const months = new Set(keys.map(k=>prior.has(k)?last:month));
    for (const item of field.values) {
      const decoded = JSON.parse(pii.decrypt(item.value,employeeCustomValueKey(item.employeeId,field.id)));
      const rows = normalizeEmployeeFieldValue(def,decoded) as Record<string,unknown>[]|null;
      const periods = new Map<string,Record<string,unknown>>();
      for (const row of rows??[]) {
        const period = String(row[monthColumn]);
        if (!months.has(period)) continue;
        if (periods.has(period)) throw new BadRequestException("Trùng dữ liệu chấm công theo tháng " + period);
        periods.set(period,row);
      }
      byPerson.set(item.employeeId,periods);
    }
  }
  return (id:string,linked:boolean):TemplateValues => {
    const result:TemplateValues = {};
    for (const key of keys) {
      const source = prior.get(key);
      const column = columns.get(source??key);
      const row = byPerson.get(id)?.get(source?last:month);
      result[key]=readInput(key,column&&row?.[column],linked);
    }
    return result;
  };
}
