import type {DataScopeService} from "../../common/data-scope/data-scope.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import {EMPLOYEE_DIRECTORY_KEYS} from "../employees/employee-permissions";
import {completedProfileMonths,profileAnnualDate,profileCurrentExperience} from "./attendance-profile-calendar";

// Existing profile fields only. Identity numbers, bank details, salary, arbitrary
// tenant JSON and encrypted values are deliberately not members of this registry.
export const TEMPLATE_HR_FILTERS={
 hrProfileCode:{key:"profileCode",kind:"text"},
 hrBirthDate:{key:"birthDate",kind:"date"},
 hrAgeYears:{key:"birthDate",kind:"number",derive:true},
 hrAgeFractionYears:{key:"birthDate",kind:"number",derive:true},
 hrCurrentBirthday:{key:"birthDate",kind:"date",derive:true},
 hrJoiningAnniversary:{key:"startDate",kind:"date",derive:true},
 hrCurrentExperienceYears:{key:"previousExperienceYears",kind:"number",derive:true},
 hrGender:{key:"gender",kind:"catalog"},
 hrBirthPlace:{key:"birthPlace",kind:"catalog"},
 hrHometown:{key:"hometown",kind:"catalog"},
 hrMaritalStatus:{key:"maritalStatus",kind:"catalog"},
 hrMilitaryStatus:{key:"militaryStatus",kind:"catalog"},
 hrNationality:{key:"nationality",kind:"catalog"},
 hrEthnicity:{key:"ethnicity",kind:"catalog"},
 hrReligion:{key:"religion",kind:"catalog"},
 hrPermanentAddress:{key:"permanentAddress",kind:"text"},
 hrPermanentWard:{key:"permanentWard",kind:"catalog"},
 hrCurrentAddress:{key:"currentAddress",kind:"text"},
 hrCurrentWard:{key:"currentWard",kind:"catalog"},
 hrDueDate:{key:"dueDate",kind:"date"},
 hrGeneralEducation:{key:"generalEducation",kind:"catalog"},
 hrHighestEducation:{key:"highestEducation",kind:"catalog"},
 hrMajor:{key:"major",kind:"text"},
 hrPhone:{key:"phone",kind:"text"},
 hrEmail:{key:"email",kind:"text"},
 hrNote:{key:"note",kind:"text"},
 hrSyncCode:{key:"syncCode",kind:"text"},
 hrSkillCoefficient:{key:"skillCoefficient",kind:"number"},
 hrMinimumWageRegion:{key:"minimumWageRegion",kind:"catalog"},
 hrMinimumWageAmount:{key:"minimumWageRegion",kind:"number",derive:true},
 hrDigitalContract:{key:"isDigitalContract",kind:"catalog",derive:true},
 hrGpsLocation:{key:"gpsAttendanceLocation",kind:"catalog"},
 hrBloodPressure:{key:"bloodPressure",kind:"text"},
 hrHeartRate:{key:"heartRate",kind:"text"},
 hrBloodType:{key:"bloodType",kind:"text"},
 hrHeight:{key:"height",kind:"text"},
 hrWeight:{key:"weight",kind:"text"},
} as const;
export type TemplateHrField=keyof typeof TEMPLATE_HR_FILTERS;
export const isTemplateHrField=(field:string):field is TemplateHrField=>Object.hasOwn(TEMPLATE_HR_FILTERS,field);
export function usesTemplateHrFilters(groups:unknown):boolean{
 return Array.isArray(groups)&&groups.some(group=>Array.isArray(group?.conditions)&&group.conditions.some((c:{field?:unknown;ids?:unknown})=>typeof c?.field==="string"&&(isTemplateHrField(c.field)||c.field==="currentDate"&&Array.isArray(c.ids)&&typeof c.ids[0]==="string"&&isTemplateHrField(c.ids[0]))));
}
// A company-wide dynamic HR condition cannot treat out-of-scope profiles as empty.
// Use actual grants rather than DataScope.resolve's no-grant/self fallback.
export async function canReadTemplateHrFilters(scopes:DataScopeService,user:AuthenticatedUser){
 if(user.account?.adminRole==="system_admin")return true;
 if(!user.account?.id)return false;
 return (await scopes.grantsFor(user.account.id,EMPLOYEE_DIRECTORY_KEYS)).some(grant=>grant.scope==="company");
}
export const fixedHrOptions:Record<string,Record<string,string>>={
 hrGender:{female:"Nữ",male:"Nam",other:"Khác"},
 hrMaritalStatus:{single:"Độc thân",married:"Kết hôn",divorced:"Ly hôn"},
 hrMilitaryStatus:{completed:"Đã đi",pending:"Chưa đi",exempted:"Không phải đi"},
 hrGeneralEducation:Object.fromEntries(Array.from({length:12},(_,i)=>[`${i+1}/12`,`${i+1}/12`])),
 hrHighestEducation:{college:"Cao đẳng",intermediate:"Trung cấp",elementary:"Sơ cấp",other:"Khác",university:"Đại học",
  "vocational-intermediate":"Trung cấp nghề","vocational-college":"Cao đẳng nghề","high-school":"Trung học phổ thông",
  professional:"Trung cấp chuyên nghiệp","vocational-elementary":"Sơ cấp nghề","secondary":"Trung học cơ sở",
  certificate:"Chứng chỉ hành nghề",specialist1:"Chuyên Khoa 1",specialist2:"Chuyên khoa 2",master:"Thạc sĩ"}
};
const labels:Record<string,Record<string,string>>={
 ...fixedHrOptions,
 hrGeneralEducation:{...fixedHrOptions.hrGeneralEducation,"high-school":"Phổ thông",college:"Cao đẳng",university:"Đại học",master:"Thạc sĩ"},
 hrEthnicity:{kinh:"Kinh"},hrMinimumWageRegion:{"region-1":"Vùng I","region-2":"Vùng II","region-3":"Vùng III","region-4":"Vùng IV"}
};
export function templateHrFilterValues(profile:unknown,context?:{today:string;startDate:string|null}){
 const data=profile&&typeof profile==="object"&&!Array.isArray(profile)?profile as Record<string,unknown>:{};
 const values:Partial<Record<TemplateHrField,string|string[]|null>>={},fieldLabels:Partial<Record<TemplateHrField,Record<string,string>>>={};
 for(const [field,definition] of Object.entries(TEMPLATE_HR_FILTERS) as [TemplateHrField,typeof TEMPLATE_HR_FILTERS[TemplateHrField]][]){
  if("derive" in definition){values[field]=null;continue;}
  const raw=data[definition.key];
  const parts=(Array.isArray(raw)?raw:[raw]).flatMap(value=>typeof value==="string"?[value.trim()]:typeof value==="number"&&Number.isFinite(value)?[String(value)]:[]).filter(value=>value&&value!=="none"&&!value.startsWith("pii:"));
  const unique=[...new Set(parts)];let value=unique.length===1?unique[0]:null;
  if(definition.kind==="date"&&value){
   if(/^\d{2}\/\d{2}\/\d{4}$/.test(value))value=value.slice(6)+"-"+value.slice(3,5)+"-"+value.slice(0,2);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)value=null;
  }
  if(definition.kind==="number"&&value&&!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value))value=null;
  values[field]=definition.kind==="catalog"?unique:value;
  if(labels[field])fieldLabels[field]=labels[field];
 }
 if(context){
  const birthDate=typeof values.hrBirthDate==="string"?values.hrBirthDate:null;
  const ageMonths=birthDate?completedProfileMonths(birthDate,context.today):null;
  values.hrAgeYears=ageMonths===null?null:String(Math.floor(ageMonths/12));
  values.hrAgeFractionYears=ageMonths===null?null:String(Math.round(ageMonths/12*10)/10);
  values.hrCurrentBirthday=birthDate?profileAnnualDate(birthDate,context.today):null;
  values.hrJoiningAnniversary=context.startDate?profileAnnualDate(context.startDate,context.today):null;
  values.hrCurrentExperienceYears=profileCurrentExperience(data.previousExperienceYears,context.startDate,context.today);
 }
 return {values,labels:fieldLabels};
}
