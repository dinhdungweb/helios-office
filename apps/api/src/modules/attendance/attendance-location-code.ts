import {gpsKey} from "./attendance-template-detail";

// AT-64: 1Office names the column of a check-in place after its code, for example GPS_VPHCM.
export type CodedLocation={id:string;code:string|null;number:number};

// Places saved before codes existed use their number, so the name never changes by itself.
export const locationCode=(place:Pick<CodedLocation,"code"|"number">)=>place.code??"DD"+String(place.number).padStart(2,"0");

// A code can hold any text, as in 1Office. The formula name keeps Latin letters and digits only.
export const codeKey=(code:string)=>"GPS_"+code.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[đĐ]/g,"D")
  .replace(/[^A-Za-z0-9]/g,"_").toUpperCase();
export const locationKey=(place:Pick<CodedLocation,"code"|"number">)=>codeKey(locationCode(place));

// Formulas saved before AT-64 address the place by its id. Both names read the same count.
export const locationKeys=(place:CodedLocation)=>[locationKey(place),gpsKey(place.id)];
