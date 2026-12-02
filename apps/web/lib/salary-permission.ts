import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";

// Whether the signed-in account may set salaries (permission.salary.manage, any scope). Forms use
// it to leave out salary fields the API would refuse; the API still checks the scope.
export async function canManageSalary() {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  return account?.adminRole === "system_admin" || Boolean(account?.effectivePermissionKeys?.includes("permission.salary.manage"));
}
