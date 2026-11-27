"use client";

import { useEffect, useState } from "react";
import { requestParticipantsAction } from "@/lib/request-actions";

type Option = { id: string; fullName: string; code?: string };
type Common = { label: string; exclude?: string[]; existing?: Option[]; disabled?: boolean };
type Props = Common & (
  | { multiple: true; value: string[]; onChange: (value: string[]) => void }
  | { multiple?: false; value: string; onChange: (value: string) => void }
);

export function RequestPeopleSelect(props: Props) {
  const [people, setPeople] = useState<Option[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    void requestParticipantsAction().then((result) => {
      if (!active) return;
      if (result.ok) setPeople(result.data);
      else setError(result.error);
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setError("Không tải được danh sách nhân sự.");
      setLoading(false);
    });
    return () => { active = false; };
  }, []);
  const options = new Map([...(props.existing ?? []), ...people].map((person) => [person.id, person]));
  return (
    <label className="leave-field">
      <span>{props.label}</span>
      <select
        multiple={props.multiple}
        value={props.value}
        disabled={props.disabled || loading || Boolean(error)}
        onChange={(event) => {
          if (props.multiple) props.onChange(Array.from(event.currentTarget.selectedOptions, (option) => option.value));
          else props.onChange(event.currentTarget.value);
        }}
      >
        {!props.multiple ? <option value="">{loading ? "Đang tải…" : "Chọn nhân sự"}</option> : null}
        {[...options.values()].filter((person) => !props.exclude?.includes(person.id)).map((person) => (
          <option key={person.id} value={person.id}>{person.fullName}{person.code ? ` · ${person.code}` : ""}</option>
        ))}
      </select>
      {error ? <span role="alert">{error}</span> : null}
    </label>
  );
}
