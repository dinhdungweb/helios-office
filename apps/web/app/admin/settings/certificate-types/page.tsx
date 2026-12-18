import {PersonnelSettingsWorkspaceShell} from "@/components/admin/personnel-settings-workspace-shell";
import {PersonnelCategoryBoard} from "@/components/admin/personnel-category-board";
export default function CertificateTypesPage(){return <PersonnelSettingsWorkspaceShell activeItem="certificate-types" searchAction="/admin/settings/certificate-types"><PersonnelCategoryBoard kind="certificate"/></PersonnelSettingsWorkspaceShell>;}
