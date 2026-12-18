import {PersonnelCategoryImportPage} from "@/components/admin/personnel-category-import-page";
export default function EducationLevelImportPage({searchParams}:{searchParams:Promise<{history?:string;job?:string}>}){return <PersonnelCategoryImportPage kind="degree" activeItem="education-levels" searchParams={searchParams}/>;}
