import {PersonnelSettingsWorkspaceShell} from "@/components/admin/personnel-settings-workspace-shell";
import {MinimumWageRegionImport} from "@/components/admin/minimum-wage-region-import";
import {getMinimumWageRegionImportHistoryAction} from "@/lib/minimum-wage-region-actions";

// HR-40: Import / lịch sử import Lương tối thiểu vùng; the API allows company HR managers only.
export default async function MinimumWageRegionImportPage({searchParams}:{searchParams:Promise<{history?:string;job?:string}>}){
 const {history,job}=await searchParams;
 const result=await getMinimumWageRegionImportHistoryAction(job);
 return <PersonnelSettingsWorkspaceShell activeItem="minimum-wage-regions" searchAction="/admin/settings/minimum-wage-regions">
  {result.ok?<MinimumWageRegionImport labels={result.data.labels} batches={result.data.batches} history={history==="1"} job={job}/>:<p role="alert">{result.error}</p>}
 </PersonnelSettingsWorkspaceShell>;
}
