import {normalizedDateOffset} from "./attendance-condition-options";
import type {TemplateConditionGroup,TemplatePerson} from "./attendance-template-types";
import {filterNeedsValue,matchTemplateFilter,templateFilterToday,filterDefinition,filterNumberValid,filterRelativeDateValid,compareTemplateFilterNumbers} from "./attendance-template-filters";

export function activeRosterConditions(groups:TemplateConditionGroup[]):TemplateConditionGroup[]{
  return groups.map(group=>({conditions:group.conditions.filter(c=>c.operator!=="unsupported"&&c.operator!=="any").map(normalizedDateOffset).filter(c=>c.field==="customField"?!filterNeedsValue(c.operator)||c.ids.slice(1).some(v=>v.trim()):filterDefinition(c.field)?.kind==="relativeDate"?Boolean(c.ids[0]?.trim()):!filterNeedsValue(c.operator)||c.ids.some(v=>v.trim()))})).filter(group=>group.conditions.length);
}

// A blank filter never selects everyone. Each complete change replaces the draft roster;
// after that, staff may remove or add rows manually until the next actual filter change.
export function rosterFilterResult(people:TemplatePerson[],groups:TemplateConditionGroup[],today=templateFilterToday()){
  const active=activeRosterConditions(groups);
  const signature=JSON.stringify(active);
  const ready=!active.some(group=>group.conditions.some(c=>filterDefinition(c.field)?.kind==="relativeDate"?!filterRelativeDateValid(c):filterDefinition(c.field)?.kind==="number"&&filterNeedsValue(c.operator)?c.ids.length!==(c.operator==="between"?2:1)||!c.ids.every(filterNumberValid)||c.operator==="between"&&compareTemplateFilterNumbers(c.ids[0],c.ids[1])>0:c.operator==="between"&&(!c.ids[0]||!c.ids[1]||c.ids[0]>c.ids[1])));
  const ids=ready&&active.length?people.filter(person=>active.some(group=>group.conditions.every(c=>matchTemplateFilter(person,c,today)))).map(person=>person.id):[];
  return {signature,active:active.length>0,ready,ids};
}

export function replaceRosterOnFilter(previousSignature:string,result:ReturnType<typeof rosterFilterResult>){
  return result.ready&&previousSignature!==result.signature?result.ids:null;
}
