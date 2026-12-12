import {PersonnelSettingsWorkspaceShell} from "@/components/admin/personnel-settings-workspace-shell";
import {MinimumWageRegionsBoard} from "@/components/admin/minimum-wage-regions-board";
export default function MinimumWageRegionsPage(){return <PersonnelSettingsWorkspaceShell activeItem="minimum-wage-regions" searchAction="/admin/settings/minimum-wage-regions"><MinimumWageRegionsBoard/></PersonnelSettingsWorkspaceShell>;}
