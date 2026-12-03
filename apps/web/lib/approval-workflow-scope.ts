import { REQUEST_TYPE_OPTIONS } from "@/lib/request-format";

export const REQUEST_WORKFLOW_OBJECT = "requests";
export const REQUEST_WORKFLOW_LIST = "/admin/settings/approval-workflows?scope=requests";
export const REQUEST_WORKFLOW_TYPES = REQUEST_TYPE_OPTIONS.filter(
  ({ type }) => type !== "personnel_decision" && type !== "profile_change"
);

export function isRequestWorkflowObject(objectType: string) {
  return objectType === REQUEST_WORKFLOW_OBJECT || REQUEST_WORKFLOW_TYPES.some(({ type }) => type === objectType);
}
