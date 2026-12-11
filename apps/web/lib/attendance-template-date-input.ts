export function templateDateInputIso(value:string):string|null{
 const text=value.trim(),iso=/^\d{2}\/\d{2}\/\d{4}$/.test(text)?`${text.slice(6)}-${text.slice(3,5)}-${text.slice(0,2)}`:text;
 return /^\d{4}-\d{2}-\d{2}$/.test(iso)&&iso>="1900-01-01"&&iso<="2199-12-31"&&Number.isFinite(Date.parse(iso))&&new Date(iso).toISOString().slice(0,10)===iso?iso:null;
}
export function templateDateInputLabel(value:string):string{
 const iso=templateDateInputIso(value);return iso?`${iso.slice(8,10)}/${iso.slice(5,7)}/${iso.slice(0,4)}`:value;
}
