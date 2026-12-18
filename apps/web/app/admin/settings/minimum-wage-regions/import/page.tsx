import {PersonnelCategoryImportPage} from "@/components/admin/personnel-category-import-page";
export default function MinimumWageRegionImportPage({searchParams}:{searchParams:Promise<{history?:string;job?:string}>}){return <PersonnelCategoryImportPage kind="salary_areas" activeItem="minimum-wage-regions" searchParams={searchParams}/>;}
