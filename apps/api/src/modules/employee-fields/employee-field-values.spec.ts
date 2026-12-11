import {normalizeEmployeeField as field,normalizeEmployeeFieldValue as value,employeeFieldStorageShape as shape} from "./employee-field-values";
import {canReadEmployeeCustomFields} from "./employee-field-access";

describe("registered employee field values",()=>{
 it("keeps decimal money and large integers exact",()=>{
  expect(value(field({name:"Tiền",type:"money"}),"9007199254740993.50")).toBe("9007199254740993.50");
  expect(value(field({name:"Số",type:"integer"}),"9007199254740993")).toBe("9007199254740993");
  expect(()=>value(field({name:"Số",type:"integer"}),"1.5")).toThrow("nhập số");
  expect(()=>value(field({name:"Số",type:"integer"}),Number.MAX_SAFE_INTEGER+1)).toThrow("dưới dạng chuỗi");
 });
 it.each(["2026-02-30","2026-13-01","1800-01-01","2026-2-01"])("rejects impossible/non-calendar dates %s",input=>{
  expect(()=>value(field({name:"Ngày",type:"date"}),input)).toThrow("ngày không hợp lệ");
 });
 it("validates time, month and monthyear independently",()=>{
  expect(value(field({name:"Giờ",type:"time"}),"23:59")).toBe("23:59");
  expect(()=>value(field({name:"Giờ",type:"time"}),"24:00")).toThrow();
  expect(value(field({name:"Tháng",type:"month"}),"12")).toBe("12");
  expect(()=>value(field({name:"Tháng",type:"month"}),"13")).toThrow();
  expect(value(field({name:"Kỳ",type:"monthyear"}),"2026-12")).toBe("2026-12");
  expect(()=>value(field({name:"Kỳ",type:"monthyear"}),"2026-00")).toThrow();
 });
 it("matches option IDs, preserves order, deduplicates and rejects forged labels",()=>{
  const select=field({name:"Phân loại",type:"options",multiple:true,options:[{value:"a",label:"Giỏi"},{value:"b",label:"Khá"}]});
  expect(value(select,["b","a","b"])).toEqual(["b","a"]);
  expect(()=>value(select,["Giỏi"])).toThrow("lựa chọn không tồn tại");
  expect(()=>field({...select,options:[{value:"a",label:"X"},{value:"a",label:"Y"}]})).toThrow("trùng nhau");
 });
 it("validates mandatory rows and stable child IDs without nested tables",()=>{
  const table=field({name:"Theo dõi",type:"tableplus",children:[{name:"Ngày",type:"date",required:true},{name:"Ghi chú",type:"char"}]});
  const [date,note]=table.children.map(child=>child.id!);
  expect(value(table,[{[date]:"2026-12-11",[note]:"ổn"}])).toEqual([{[date]:"2026-12-11",[note]:"ổn"}]);
  expect(()=>value(table,[{[note]:"thiếu ngày"}])).toThrow("Nhập Ngày");
  expect(()=>value(table,[{[date]:"2026-12-11",forged:"x"}])).toThrow("trường con không tồn tại");
  expect(()=>field({name:"Bảng",type:"tableplus",children:[{name:"Lồng",type:"tableplus",children:[]}]})).toThrow("không được lồng");
  expect(field(table).children.map(child=>child.id)).toEqual([date,note]);
 });
 it("sanitizes rich text while retaining ordinary plain text",()=>{
  const input='<p>Ghi chú <strong>đậm</strong><img src=x onerror=alert(1)></p><script>secret()</script>';
  expect(value(field({name:"Nội dung",type:"editor"}),input)).toBe('<p>Ghi chú <strong>đậm</strong></p>');
  expect(value(field({name:"Chuỗi",type:"char"}),"<b>literal</b>")).toBe("<b>literal</b>");
 });
 it("does not reinterpret used data when only names and option labels change",()=>{
  const original=field({name:"Loại",type:"options",options:[{value:"a",label:"A"}]});
  expect(shape(field({...original,name:"Tên mới",options:[{value:"a",label:"Tên A mới"}]}))).toEqual(shape(original));
  expect(shape(field({...original,options:[{value:"b",label:"B"}]}))).not.toEqual(shape(original));
 });
 it("validates defaults using the same constraints and rejects arbitrary object references",()=>{
  expect(()=>field({name:"Ngày",type:"date",defaultValue:"2026-02-30"})).toThrow();
  expect(()=>field({name:"Đối tượng",type:"objects",objectType:"payment"})).toThrow("đối tượng được liên kết");
  expect(value(field({name:"Người",type:"user"}),"account-admin")).toBe("account-admin");
  expect(()=>value(field({name:"Người",type:"user"}),"<script>")).toThrow("đối tượng không hợp lệ");
 });
 it("needs both database grants at company scope; claims and self fallback do not qualify",async()=>{
  const user={account:{id:"u",adminRole:"member",effectivePermissionKeys:["employees.department.manage","permission.employees-sensitive.view"]}};
  const scopes={grantsFor:jest.fn().mockResolvedValueOnce([{scope:"company"}]).mockResolvedValueOnce([{scope:"department"}])};
  expect(await canReadEmployeeCustomFields(scopes as never,user as never)).toBe(false);
  scopes.grantsFor.mockResolvedValue([{scope:"company"}]);expect(await canReadEmployeeCustomFields(scopes as never,user as never)).toBe(true);
  scopes.grantsFor.mockResolvedValue([]);expect(await canReadEmployeeCustomFields(scopes as never,user as never)).toBe(false);
 });
});
