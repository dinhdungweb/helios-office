export const TEMPLATE_MENU_ACTIONS = ["keywords", "report", "status", "edit", "copy", "detail"] as const;
export type TemplateMenuAction = typeof TEMPLATE_MENU_ACTIONS[number];
export const DEFAULT_TEMPLATE_MENU: TemplateMenuAction[][] = [["keywords", "report", "status"], ["edit", "copy", "detail"]];
export function validTemplateMenu(value: unknown): value is TemplateMenuAction[][] {
  return Array.isArray(value) && value.length <= 8 && value.every(group => Array.isArray(group) && group.length <= TEMPLATE_MENU_ACTIONS.length && group.every(action => TEMPLATE_MENU_ACTIONS.includes(action))) && new Set(value.flat()).size === value.flat().length;
}

// The built-in company view and a saved board can have the same name but different formulas.
export function companyViewLabel(choices: readonly { name: string }[]) {
  const label = "Bảng công toàn bộ công ty";
  const duplicate = choices.some(({ name }) =>
    name.trim().replace(/\s+/g, " ").normalize("NFC").toLocaleLowerCase("vi") === label.toLocaleLowerCase("vi")
  );
  return duplicate ? label + " (mặc định)" : label;
}
