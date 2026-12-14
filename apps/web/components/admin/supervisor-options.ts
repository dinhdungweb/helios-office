export type SupervisorOption = {value: string; label: string; description?: string; department?: string};
export type SupervisorKind = "Nhân sự" | "Vị trí";
const clean = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/[đĐ]/g,"d").toLocaleLowerCase("vi").trim();

export function supervisorOptions(options: SupervisorOption[], query: string, kinds: SupervisorKind[]) {
  const search = clean(query);
  const users: SupervisorOption[] = [], groups: SupervisorOption[] = [];
  const departments = new Map<string,SupervisorOption[]>();
  for (const option of options) {
    if (option.value === "none") continue;
    if (option.value.startsWith("@permission:")) { groups.push(option); continue; }
    const position = /^@position(?:Relative)?:/.test(option.value);
    if (search) {
      if (kinds.length && !kinds.includes(position ? "Vị trí" : "Nhân sự")) continue;
      if (clean(option.label+" "+(option.description??"")).includes(search)) users.push(option);
    } else if (!position) {
      const key=option.department?.trim() || "Chưa có phòng ban";
      const list=departments.get(key)??[];
      list.push(option);
      departments.set(key,list);
    }
  }
  return {departments, users, groups};
}
