// Calendar-only calculations: no elapsed milliseconds, browser timezone or
// fractional 365-day years. Trial's fractional age uses completed months / 12.
export function completedProfileMonths(from:string,today:string):number|null{
 if(!profileCalendarDate(from)||!profileCalendarDate(today)||from>today)return null;
 const [year,month,day]=from.split("-").map(Number),[nowYear,nowMonth,nowDay]=today.split("-").map(Number);
 return (nowYear-year)*12+nowMonth-month-(nowDay<day?1:0);
}
export function profileCalendarDate(value:string):boolean{
 return /^\d{4}-\d{2}-\d{2}$/.test(value)&&value>="1900-01-01"&&value<="2199-12-31"&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
}
export function profileAnnualDate(value:string,today:string):string|null{
 if(!profileCalendarDate(value)||!profileCalendarDate(today))return null;
 const year=today.slice(0,4),month=value.slice(5,7),lastDay=new Date(Date.UTC(Number(year),Number(month),0)).getUTCDate();
 // A February 29 birthday is February 28 in a non-leap current year.
 return `${year}-${month}-${String(Math.min(Number(value.slice(8,10)),lastDay)).padStart(2,"0")}`;
}

export function profileCurrentExperience(previous:unknown,startDate:string|null,today:string):string|null{
 if(!startDate||!profileCalendarDate(startDate)||!profileCalendarDate(today))return null;
 const raw=previous==null?"":typeof previous==="number"?String(previous):typeof previous==="string"?previous.trim():null;
 if(raw===null||raw!==""&&!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw))return null;
 const prior=raw===""?0:Number(raw);
 const months=completedProfileMonths(startDate,today);
 const tenure=Math.round(Math.max(0,months??0)/12*10)/10;
 const total=prior+tenure;
 // Controlled Trial: tenure 0.9 + prior 1.25/1.26/1.35 => 2.1/2.2/2.3.
 // It adds the already rounded tenure and formats the sum to one decimal.
 return Number.isFinite(total)?String(Number(total.toFixed(1))):null;
}
