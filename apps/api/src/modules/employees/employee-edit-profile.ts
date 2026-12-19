import { projectEditableProfileData } from "./employee-profile-changes";
import type { EmployeesService } from "./employees.service";

type Employee = Awaited<ReturnType<EmployeesService["findOneInScope"]>>;

// Do not serialize the nested manager, account or legacy personal records. The
// records and salary endpoints apply their own read, masking and edit permissions.
export function employeeEditProfile(row: Employee) {
  const profile = row.profileData;
  const legacyType = profile && typeof profile === "object" && !Array.isArray(profile) ? profile.laborType : null;
  const employeeType = row.employeeType?.trim() || (typeof legacyType === "string" && legacyType.trim()) || null;
  return {
    id: row.id, code: row.code, fullName: row.fullName, title: row.title,
    status: row.status, startDate: row.startDate, officialStartDate: row.officialStartDate,
    endDate: row.endDate, employeeType, avatarUrl: row.avatarUrl,
    workEmail: row.workEmail, workPhone: row.workPhone, attendanceCode: row.attendanceCode,
    attendanceMode: row.attendanceMode, payrollTemplate: row.payrollTemplate,
    standardWorkdays: row.standardWorkdays, minimumWageRegionId: row.minimumWageRegionId,
    minimumWageRegion: row.minimumWageRegion, departmentId: row.departmentId,
    department: row.department, departmentCode: row.departmentCode,
    positionId: row.positionId, positionName: row.positionName, jobTitleId: row.jobTitleId,
    jobTitleName: row.jobTitleName, managerId: row.managerId, managerName: row.managerName,
    managerCode: row.managerCode, accountId: row.accountId, accountDisplayName: row.accountDisplayName,
    accountEmail: row.accountEmail, accountStatus: row.accountStatus,
    legalEntity: row.legalEntity, isDigitalContract: row.isDigitalContract,
    signatureState: row.signatureState, signatureIssuedOn: row.signatureIssuedOn,
    documents: row.documents, contracts: row.contracts, profileData: projectEditableProfileData(profile),
    createdAt: row.createdAt, updatedAt: row.updatedAt
  };
}
