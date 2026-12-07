"use server";
import { revalidatePath } from "next/cache";
import { leavePolicyRequest } from "./leave-policy-api";
import type { LeavePolicyView } from "./leave-policy-format";
export async function saveLeavePolicyAction(settings: LeavePolicyView) {
  const result = await leavePolicyRequest<LeavePolicyView>("", "PUT", settings);
  if (result.ok) {
    revalidatePath("/user/attendance/settings/leave");
    revalidatePath("/user/attendance/leave-balances");
    revalidatePath("/user/requests/balances");
  }
  return result;
}
