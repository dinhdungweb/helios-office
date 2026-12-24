import {resolveEmploymentTimeline,type EmploymentTimelineEvent} from "./employee-employment-timeline";
const event=(id:string,status:EmploymentTimelineEvent["status"],startsOn:string,endsOn?:string):EmploymentTimelineEvent=>({id,status,startsOn,endsOn,createdAt:"2026-12-01T00:00:00Z"});
const person={startDate:"2026-01-01",status:"active" as const};
it("projects current temporary leave dates, keeps its last day inclusive and returns only on the following day",()=>{
 const input={...person,events:[event("past","LEAVE_UNPAID","2026-12-04","2026-12-06"),event("now","LEAVE_UNPAID","2026-12-10","2026-12-15")]};
 expect(resolveEmploymentTimeline(input,"2026-12-12")).toMatchObject({status:"LEAVE_UNPAID",leaveFrom:"2026-12-10",leaveTo:"2026-12-15",returnedOn:"2026-12-07"});
 expect(resolveEmploymentTimeline(input,"2026-12-15")).toMatchObject({status:"LEAVE_UNPAID",returnedOn:"2026-12-07"});
 expect(resolveEmploymentTimeline(input,"2026-12-16")).toMatchObject({status:"WORKING",leaveFrom:null,leaveTo:null,returnedOn:"2026-12-16"});
});
it("does not treat the first hire, waiting period or a future return as a return to work",()=>{
 expect(resolveEmploymentTimeline({...person,events:[]},"2026-12-12").returnedOn).toBeNull();
 expect(resolveEmploymentTimeline({...person,status:"onboarding",events:[event("join","WORKING","2026-01-01")]},"2026-12-12").returnedOn).toBeNull();
 expect(resolveEmploymentTimeline({...person,events:[event("leave","LEAVING","2026-12-10","2026-12-15")]},"2026-12-12").returnedOn).toBeNull();
});
it("keeps permanent departure separate from temporary-leave dates and exposes only a strictly future planned departure",()=>{
 const input={...person,events:[event("quit","STOP_WORKING","2026-12-12"),event("back","WORKING","2026-12-14"),event("future","STOP_WORKING","2026-12-20")]};
 expect(resolveEmploymentTimeline(input,"2026-12-12")).toMatchObject({status:"STOP_WORKING",leaveFrom:null,leaveTo:null,plannedDepartureOn:"2026-12-20",returnedOn:null});
 expect(resolveEmploymentTimeline(input,"2026-12-14")).toMatchObject({status:"WORKING",returnedOn:"2026-12-14"});
 expect(resolveEmploymentTimeline(input,"2026-12-20").plannedDepartureOn).toBeNull();
});
it("does not automatically return after another explicit change supersedes a temporary leave",()=>{
 const input={...person,events:[event("leave","LEAVE_SICK","2026-12-01","2026-12-20"),event("quit","STOP_WORKING","2026-12-10")]};
 expect(resolveEmploymentTimeline(input,"2026-12-21")).toMatchObject({status:"STOP_WORKING",returnedOn:null});
});
it("ignores cancelled events and supports open-ended leave",()=>{
 const input={...person,events:[event("leave","LEAVE_STUDY","2026-12-01"),{...event("cancelled","WORKING","2026-12-02"),cancelledAt:"2026-12-03"}]};
 expect(resolveEmploymentTimeline(input,"2026-12-12")).toMatchObject({status:"LEAVE_STUDY",leaveTo:null,returnedOn:null});
});
it("adapts formal termination's final working day to a first day away without shifting civil dates",()=>{
 const input={...person,events:[],terminations:[{id:"t",lastWorkingDate:"2026-12-12",createdAt:"2026-12-01"}]};
 expect(resolveEmploymentTimeline(input,"2026-12-12")).toMatchObject({status:"WORKING",plannedDepartureOn:"2026-12-13"});
 expect(resolveEmploymentTimeline(input,"2026-12-13")).toMatchObject({status:"STOP_WORKING",plannedDepartureOn:null,leaveFrom:null});
});
it("uses declaration order for departure reasons and clears the reason on a later explicit return",()=>{
 const current={...event("current","STOP_WORKING","2026-12-12"),reasonId:"old",createdAt:"2026-12-12T01:00:00Z"};
 const backdated={...event("backdated","STOP_WORKING","2026-12-09"),reasonId:"new",createdAt:"2026-12-12T02:00:00Z"};
 expect(resolveEmploymentTimeline({...person,events:[current,backdated]},"2026-12-12")).toMatchObject({status:"STOP_WORKING",startsOn:"2026-12-12",reasonId:"new"});
 const returned={...event("returned","WORKING","2026-12-12"),createdAt:"2026-12-12T03:00:00Z"};
 expect(resolveEmploymentTimeline({...person,events:[current,backdated,returned]},"2026-12-12")).toMatchObject({status:"WORKING",reasonId:null});
 const future={...event("future","STOP_WORKING","2026-12-20"),reasonId:"future",createdAt:"2026-12-12T04:00:00Z"};
 expect(resolveEmploymentTimeline({...person,events:[current,backdated,returned,future]},"2026-12-12")).toMatchObject({status:"WORKING",reasonId:"future"});
});

it("uses the linked departure once and retains the selected reason when the schedule was created in the same transaction",()=>{
 const linked={...event("termination:abc","STOP_WORKING","2027-01-01"),reasonId:"requested"};
 const schedule={id:"abc",createdAt:"2026-12-02",lastWorkingDate:"2026-12-31"};
 const input={...person,events:[linked],terminations:[schedule]};
 expect(resolveEmploymentTimeline(input,"2026-12-31")).toMatchObject({status:"WORKING",plannedDepartureOn:"2027-01-01",reasonId:"requested"});
 expect(resolveEmploymentTimeline(input,"2027-01-01")).toMatchObject({status:"STOP_WORKING",reasonId:"requested"});
 expect(resolveEmploymentTimeline({...input,events:[]},"2027-01-01")).toMatchObject({status:"STOP_WORKING",reasonId:null});
});
