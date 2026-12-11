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
