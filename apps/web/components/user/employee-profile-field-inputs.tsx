"use client";

import { useRef, useState } from "react";
import type { EmployeeField, EmployeeFieldDefinition, EmployeeFieldValue } from "@/lib/employee-fields";
import { isBlankProfileRow, isTypedField, newProfileRow } from "@/lib/employee-profile-custom";
import { Plus, X } from "@/lib/icons";
import { EmployeeCustomValueInput } from "./employee-custom-value-input";
import { EmployeeProfileUserInput } from "./employee-profile-user-input";
import css from "./employee-custom-create-fields.module.css";

type InputProps = {
  field: EmployeeFieldDefinition;
  value: unknown;
  onChange: (value:unknown) => void;
  disabled: boolean;
  labels: Record<string,string>;
};

function ProfileControl({inRow = false, ...props}: InputProps & {inRow?:boolean}) {
  const {field, value, onChange, disabled} = props;
  if (field.type === "users" || field.type === "user") return <EmployeeProfileUserInput {...props} inRow={inRow}/>;
  if (field.type === "tableplus") return <ProfileTable {...props}/>;
  return <EmployeeCustomValueInput field={field} value={value} onChange={onChange} disabled={disabled}/>;
}

function ProfileTable({field, value, onChange, ...rest}: InputProps) {
  // Key rows independently from array positions to keep the correct user picker after deletion.
  const initial = Array.isArray(value) ? value as Record<string,unknown>[] : [];
  const [rows, setRows] = useState(() => (initial.length ? initial : [newProfileRow(field)]).map((cells,key) => ({key,cells})));
  const nextKey = useRef(rows.length);
  function update(next: typeof rows) {
    setRows(next);
    onChange(next.map(row => row.cells));
  }
  return <div className={css.table} role="group" aria-label={field.name}>
    <div className={css.rows}>
      {rows.map(({key,cells},index) => <div key={key} className={css.row} aria-label={field.name+" "+(index+1)} role="group">
        {field.children.map(child => <div key={child.id} className={css.cell} data-type={child.type}>
          <span>{child.name}{child.required && " *"}</span>
          <ProfileControl field={child.required && !field.required && isBlankProfileRow(cells) ? {...child, required:false} : child}
            value={cells[child.id!]} inRow {...rest}
            onChange={next => update(rows.map(row => row.key !== key ? row : {key,cells:{...cells,[child.id!]:next}}))}/>
        </div>)}
        <button className={css.remove} type="button" aria-label={"Xóa dòng "+(index+1)+" "+field.name}
          disabled={rest.disabled} onClick={() => update(rows.filter(row => row.key !== key))}><X size={16}/></button>
      </div>)}
    </div>
    {rows.length < 200 && <button type="button" className={css.add} aria-label={"Thêm dòng "+field.name}
      disabled={rest.disabled} onClick={() => update([...rows,{key:nextKey.current++,cells:newProfileRow(field)}])}>
      <Plus size={16}/>
    </button>}
  </div>;
}

export function EmployeeProfileFieldInputs({fields, values, onChange, disabled, labels = {}}: {
  fields: EmployeeField[];
  values: EmployeeFieldValue[];
  onChange:(values:EmployeeFieldValue[])=>void;
  disabled:boolean;
  labels?: Record<string,string>;
}) {
  return <div className={css.fields} onKeyDown={event => {
    if (event.key === "Enter" && event.target instanceof HTMLInputElement && event.target.type === "search") event.preventDefault();
  }}>
    {fields.filter(isTypedField).map(field => <div key={field.id} className={css.field} data-type={field.type} data-required={field.required}>
      {!["monthyear","tableplus","user","users"].includes(field.type) &&
        <span className={css.label}>{field.name}{field.required && " *"}</span>}
      <ProfileControl field={field} value={values.find(row => row.fieldId === field.id)?.value}
        onChange={value => onChange(values.map(row => row.fieldId === field.id ? {...row,value} : row))}
        disabled={disabled} labels={labels}/>
      {field.hint && <small>{field.hint}</small>}
    </div>)}
  </div>;
}
