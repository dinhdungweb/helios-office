import {PersonnelCategoryImportPage} from "@/components/admin/personnel-category-import-page";
export default function CertificateTypeImportPage({searchParams}:{searchParams:Promise<{history?:string;job?:string}>}){return <PersonnelCategoryImportPage kind="certificate" activeItem="certificate-types" searchParams={searchParams}/>;}
