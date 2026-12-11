import {canReadEmployeeCustomFields} from "./employee-field-access";

it("requires actual company grants for both directory and sensitive records",async()=>{
 const scopes={grantsFor:jest.fn(),resolve:jest.fn().mockResolvedValue({level:"company"})},user={account:{id:"reader",adminRole:"user",effectivePermissionKeys:["employees.department.manage","permission.employees-sensitive.view"]}};
 scopes.grantsFor.mockResolvedValue([]);
 expect(await canReadEmployeeCustomFields(scopes as never,user as never)).toBe(false);
 scopes.grantsFor.mockResolvedValueOnce([{scope:"company"}]).mockResolvedValueOnce([{scope:"department"}]);
 expect(await canReadEmployeeCustomFields(scopes as never,user as never)).toBe(false);
 scopes.grantsFor.mockResolvedValue([{scope:"company"}]);
 expect(await canReadEmployeeCustomFields(scopes as never,user as never)).toBe(true);
 scopes.grantsFor.mockResolvedValue([]);
 expect(await canReadEmployeeCustomFields(scopes as never,user as never)).toBe(false);
 expect(scopes.resolve).not.toHaveBeenCalled();
});
