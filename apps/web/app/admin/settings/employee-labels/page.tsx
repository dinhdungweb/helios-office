import {PersonnelSettingsWorkspaceShell} from "@/components/admin/personnel-settings-workspace-shell";
import {EmployeeLabelSettingsBoard} from "@/components/admin/employee-label-settings-board";
export default function EmployeeLabelsPage(){return <PersonnelSettingsWorkspaceShell activeItem="employee-labels" searchAction="/admin/settings/employee-labels"><EmployeeLabelSettingsBoard/></PersonnelSettingsWorkspaceShell>;}
