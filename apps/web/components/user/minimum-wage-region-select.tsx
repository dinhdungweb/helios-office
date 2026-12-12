"use client";
import {useEffect,useState} from "react";
import {X} from "@/lib/icons";
import css from "./minimum-wage-region-select.module.css";
import {FormSelect} from "@/components/ui/form-controls";
import {getMinimumWageRegionsAction,type MinimumWageRegion} from "@/lib/minimum-wage-region-actions";
import {formatMinimumWageAmount} from "@/lib/minimum-wage-format";
export function MinimumWageRegionSelect({name,defaultValue="",selectedName,floating=true}:{name:string;defaultValue?:string;selectedName?:string;floating?:boolean}){
 const [value,setValue]=useState(defaultValue),[catalog,setCatalog]=useState<{loading:boolean;items:MinimumWageRegion[];error:string|null}>({loading:true,items:[],error:null});
 const load=()=>{setCatalog(current=>({...current,loading:true}));void getMinimumWageRegionsAction().then(result=>setCatalog(result.ok?{loading:false,items:result.data.items,error:null}:{loading:false,items:[],error:result.error}));};
 useEffect(()=>{let active=true;void getMinimumWageRegionsAction().then(result=>{if(active)setCatalog(result.ok?{loading:false,items:result.data.items,error:null}:{loading:false,items:[],error:result.error});});return()=>{active=false;};},[]);
 const options=catalog.items.filter(item=>item.active||item.id===defaultValue).map(item=>({value:item.id,label:`${item.name} - ${formatMinimumWageAmount(item.amount)}`}));
 if(defaultValue&&selectedName&&!options.some(option=>option.value===defaultValue))options.push({value:defaultValue,label:selectedName});
 const disabled=catalog.loading||Boolean(catalog.error);
 return <><div className={css.field}><input type="hidden" name={name} value={value} disabled={disabled}/><FormSelect floating={floating} registeredOnly ariaLabel="Vùng áp dụng lương tối thiểu" menuLabel="Vùng áp dụng lương tối thiểu" placeholder={catalog.loading?"Đang tải…":catalog.error?"Không tải được vùng lương":"Vùng áp dụng lương tối thiểu"} value={value} disabled={disabled} options={options} onValueChange={setValue}/>{value&&!disabled&&<button type="button" className={css.clear} aria-label="Bỏ chọn vùng lương" onClick={()=>setValue("")}><X size={14}/></button>}</div>{catalog.error&&<p role="alert" className="account-dialog-error">{catalog.error}<button type="button" className="text-button" onClick={load}>Thử lại</button></p>}</>;
}
