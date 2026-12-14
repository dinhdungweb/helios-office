import {attendanceBankDirectory as entries} from "./attendance-bank-directory";

const normalized=(text:string)=>text.trim().normalize("NFC").toLocaleLowerCase("vi");
const banks=entries.map(([id,short,label,stored,international])=>({
  id,label,short,stored,international,
  // Trial 577 keeps Habubank selectable but both formula names are empty.
  formulaName:id==="76"?"":label
}));
const byName=new Map(banks.flatMap(bank=>[bank.short,bank.label,bank.stored].map(name=>[normalized(name),bank] as const)));
const byId=new Map(banks.map(bank=>[bank.id,bank]));
export function attendanceBankById(id:string){
  return byId.get(id);
}
export function attendanceBank(name?:string|null){
  return name?byName.get(normalized(name)):undefined;
}
export function attendanceBankOptions(names:string[],encode:(name:string)=>string){
  const options=banks.map(bank=>({label:bank.label,value:encode(bank.stored)}));
  for(const name of names)if(!attendanceBank(name))options.push({label:name,value:encode(name)});
  return options;
}
