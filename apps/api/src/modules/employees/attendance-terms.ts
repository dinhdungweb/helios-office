import type {Prisma} from "@prisma/client";

export function attendanceTerms(person:{standardWorkdays?:number|null;profileData?:unknown}){
  const mode=(person.profileData as {workMode?:unknown}|null)?.workMode;
  return {standardWorkdays:person.standardWorkdays??null,workMode:typeof mode==="string"?mode.trim():""};
}

// Save only the changed attendance fields. Profile data can include unrelated personal details.
export function attendanceTermsEvent(before:Parameters<typeof attendanceTerms>[0],after:Parameters<typeof attendanceTerms>[0]){
  const old=attendanceTerms(before),current=attendanceTerms(after);
  const previous:Prisma.InputJsonObject={...old};
  return old.standardWorkdays===current.standardWorkdays&&old.workMode===current.workMode?null:
    {before:previous,after:current,title:"Thay đổi công chuẩn hoặc hình thức làm việc",sourceType:"profile",kind:"manual"};
}
