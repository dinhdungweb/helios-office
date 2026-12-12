import {employmentReasonHistoryWhere,employmentReasonChangedFields} from "./employment-reason-history";
it("uses inclusive company days and limits actions and entities to reason history",()=>{
 const where=employmentReasonHistoryWhere("reason",{from:"2026-12-12",to:"2026-12-12",action:"update"});
 expect(where).toEqual({entityType:"EmployeeEmploymentReason",entityId:"reason",action:{in:["employee_employment.reason_update"]},createdAt:{gte:new Date("2026-12-11T17:00:00Z"),lt:new Date("2026-12-12T17:00:00Z")}});
});
it.each([{from:"2026-02-30"},{from:"2026-12-13",to:"2026-12-12"},{page:0},{page:10001},{action:"effective" as never}])("rejects invalid or unsupported history filters %p",query=>{expect(()=>employmentReasonHistoryWhere("reason",query)).toThrow();});
it("returns only recognized change labels and never raw audit content",()=>{
 expect(employmentReasonChangedFields({changedFields:["Trạng thái","<script>secret</script>","Mô tả"],description:"sensitive"})).toEqual(["Trạng thái","Mô tả"]);
 expect(employmentReasonChangedFields(null)).toEqual([]);expect(employmentReasonChangedFields({descriptionChanged:true})).toEqual([]);
});
