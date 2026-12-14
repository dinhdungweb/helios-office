export const definitionKey={table:"EmployeeField",column:"definition"};
export const employeeCustomValueKey=(employeeId:string,fieldId:string)=>({table:"EmployeeCustomFieldValue",column:employeeId+"/"+fieldId});
