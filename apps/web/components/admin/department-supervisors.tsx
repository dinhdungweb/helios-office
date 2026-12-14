"use client";

import {loadSupervisorGroups} from "@/lib/org-chart-actions";
import {useEffect, useState} from "react";
import {AssignmentMultiSelect} from "@/components/hcns/assignment-multi-select";
import {MagnifyingGlass} from "@/lib/icons";
import type {DepartmentRecord} from "@/lib/org-chart-api";

type Option = {value: string; label: string; description?: string};

// Preserve the head-based policy for existing departments until the picker is edited.
export function DepartmentSupervisors({department, options}: {department?: DepartmentRecord; options: Option[]}) {
  const [groups,setGroups] = useState<Option[]>([]);
  useEffect(() => {
    let active = true;
    void loadSupervisorGroups().then(rows => { if (active) setGroups(rows); }).catch(() => {});
    return () => {active = false;};
  }, []);
  const [edited, setEdited] = useState(false);
  const [ids, setIds] = useState(() => department?.supervisorsConfigured
    ? department.supervisorIds ?? []
    : department?.headId ? [department.headId] : []);
  return <div className="form-field form-field--wide org-supervisor-picker">
    {ids.length > 0 && <span className="org-supervisor-label">Giám sát công việc</span>}
    <MagnifyingGlass size={18} aria-hidden="true" />
    <AssignmentMultiSelect label="Giám sát công việc" options={[...options.filter(o => o.value !== "none"), ...groups]}
      value={ids} onChange={next => { setIds(next); setEdited(true); }} />
    {edited && <>
      <input type="hidden" name="supervisorsConfigured" value="1" />
      {ids.map(id => <input type="hidden" key={id} name="supervisorIds" value={id} />)}
    </>}
  </div>;
}
