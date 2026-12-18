import {PersonnelSettingsWorkspaceShell} from "@/components/admin/personnel-settings-workspace-shell";
import {PersonnelCategoryBoard} from "@/components/admin/personnel-category-board";
export default function EducationLevelsPage(){return <PersonnelSettingsWorkspaceShell activeItem="education-levels" searchAction="/admin/settings/education-levels"><PersonnelCategoryBoard kind="degree"/></PersonnelSettingsWorkspaceShell>;}
