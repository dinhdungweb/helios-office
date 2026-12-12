// Preserve decimal precision for configured amounts, including values above
// Number.MAX_SAFE_INTEGER. These are catalog values, not statutory defaults.
export function formatMinimumWageAmount(value:string){
 if(!/^\d+(?:\.\d{1,2})?$/.test(value))return "--";
 const [whole,fraction]=value.split(".");
 return "₫"+whole.replace(/\B(?=(\d{3})+(?!\d))/g,",")+(fraction&&Number(fraction)!==0?"."+fraction:"");
}
