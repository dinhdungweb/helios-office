"use server";
import { getRequestAccess } from "./request-api";
export async function mayImportLeave(){return !!(await getRequestAccess()).canManageLeave;}
