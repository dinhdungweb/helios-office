// Keep filter payloads as decimal strings. Formatting never passes through a JS number.
export function salaryFilterInput(input:string){
  const value=input.trim();
  return /^-?\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(value)?value.replaceAll(",",""):value;
}
export function salaryFilterDisplay(raw:string){
  return raw.replace(/^(-?\d+)(\.\d*)?$/,(_,integer:string,fraction:string|undefined)=>
    integer.replace(/\B(?=(\d{3})+(?!\d))/g,",")+(fraction??""));
}
