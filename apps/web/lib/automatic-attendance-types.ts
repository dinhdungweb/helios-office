export type AutomaticPerson = { id: string; code: string; fullName: string; department: { id: string; name: string }; position: { id: string; name: string } | null; jobTitle: { id: string; name: string } | null };
export type AutomaticRule = { id: string; employeeId: string; employee: AutomaticPerson; startDate: string | null; endDate: string | null; updatedAt: string };
export type AutomaticInput = { employeeId: string; startDate: string | null; endDate: string | null };
export type AutomaticQuery = { ruleId?:string; criteria?:string; q?: string; departmentId?:string; jobTitleId?:string; match?:"and"|"or"; from?: string; to?: string; page?: number; initialCreate?:boolean; sort?:string; order?:"asc"|"desc"; ctab?:string; filter?:string };
export type AutomaticList = { items: AutomaticRule[]; total: number; page: number; pageCount: number; limit: number };
