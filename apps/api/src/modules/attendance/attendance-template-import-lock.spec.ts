import {assertTemplateImportWritable} from "./attendance-template-import-lock";
const context={accountId:"u",employeeId:"e",scope:{level:"company"},options:{attendanceTemplate:{templateId:"t",month:"2026-12",version:"2026-12-01T00:00:00.000Z"}}} as const;
function fixture(){return {attendanceTemplate:{updateMany:jest.fn().mockResolvedValue({count:1})},attendanceTemplatePeriod:{findUnique:jest.fn().mockResolvedValue(null)}};}
describe("template import transaction boundary",()=>{
 it("serializes with closing and checks the period after acquiring the configuration row",async()=>{
  const tx=fixture();await assertTemplateImportWritable(tx as never,context);
  expect(tx.attendanceTemplate.updateMany).toHaveBeenCalledWith({where:{id:"t",updatedAt:new Date(context.options.attendanceTemplate.version),active:true},data:{updatedAt:new Date(context.options.attendanceTemplate.version)}});
  expect(tx.attendanceTemplate.updateMany.mock.invocationCallOrder[0]).toBeLessThan(tx.attendanceTemplatePeriod.findUnique.mock.invocationCallOrder[0]);
 });
 it("rejects a close which finished while an import was waiting",async()=>{
  const tx=fixture();tx.attendanceTemplatePeriod.findUnique.mockResolvedValue({lockedAt:new Date()} as never);
  await expect(assertTemplateImportWritable(tx as never,context)).rejects.toThrow("đã chốt");
 });
 it("rejects changed configuration and leaves ordinary imports unchanged",async()=>{
  const tx=fixture();tx.attendanceTemplate.updateMany.mockResolvedValue({count:0});
  await expect(assertTemplateImportWritable(tx as never,context)).rejects.toThrow("vừa thay đổi");
  expect(tx.attendanceTemplatePeriod.findUnique).not.toHaveBeenCalled();tx.attendanceTemplate.updateMany.mockClear();
  await assertTemplateImportWritable(tx as never,{accountId:"u",employeeId:"e",scope:{level:"company"}});expect(tx.attendanceTemplate.updateMany).not.toHaveBeenCalled();
 });
});
