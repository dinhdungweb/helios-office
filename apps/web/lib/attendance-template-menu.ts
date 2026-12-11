export const TEMPLATE_MENU_ACTIONS = ["keywords", "report", "status", "edit", "copy", "detail"] as const;
export type TemplateMenuAction = typeof TEMPLATE_MENU_ACTIONS[number];
export const DEFAULT_TEMPLATE_MENU: TemplateMenuAction[][] = [["keywords", "report", "status"], ["edit", "copy", "detail"]];
export function validTemplateMenu(value: unknown): value is TemplateMenuAction[][] {
  return Array.isArray(value) && value.length <= 8 && value.every(group => Array.isArray(group) && group.length <= TEMPLATE_MENU_ACTIONS.length && group.every(action => TEMPLATE_MENU_ACTIONS.includes(action))) && new Set(value.flat()).size === value.flat().length;
}
