import {PersonnelSettingsWorkspaceShell,type PersonnelSettingsItem} from "@/components/admin/personnel-settings-workspace-shell";
import {PersonnelCategoryImport} from "@/components/admin/personnel-category-import";
import {getCategoryImportHistoryAction} from "@/lib/personnel-category-actions";
import type {CategoryKind} from "@/lib/personnel-category-types";
import {CATEGORIES} from "./personnel-category-config";

// HR-24/HR-40: Import / lịch sử import of a Cài đặt hồ sơ catalog; the API allows company HR managers only.
export async function PersonnelCategoryImportPage({kind,activeItem,searchParams}:{kind:CategoryKind;activeItem:PersonnelSettingsItem;searchParams:Promise<{history?:string;job?:string}>}){
 const {history,job}=await searchParams;
 const result=await getCategoryImportHistoryAction(kind,job);
 return <PersonnelSettingsWorkspaceShell activeItem={activeItem} searchAction={CATEGORIES[kind].href}>
  {result.ok?<PersonnelCategoryImport kind={kind} labels={result.data.labels} batches={result.data.batches} history={history==="1"} job={job}/>:<p role="alert">{result.error}</p>}
 </PersonnelSettingsWorkspaceShell>;
}
