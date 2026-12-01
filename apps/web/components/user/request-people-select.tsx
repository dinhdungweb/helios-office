"use client";

import { useEffect, useId, useState } from "react";
import { Button, FormField, FormInput } from "@/components/ui/primitives";
import { requestParticipantsAction } from "@/lib/request-actions";

type Option = { id: string; fullName: string; code?: string };
type Common = { label: string; exclude?: string[]; existing?: Option[]; disabled?: boolean };
type Props = Common & (
  | { multiple: true; value: string[]; onChange: (value: string[]) => void }
  | { multiple?: false; value: string; onChange: (value: string) => void }
);

function searchText(value: string) {
  return value.toLocaleLowerCase("vi").normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
}

export function RequestPeopleSelect(props: Props) {
  const labelId = useId();
  const [query, setQuery] = useState("");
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

  const selected = props.multiple ? props.value : props.value ? [props.value] : [];
  const options = new Map([...(props.existing ?? []), ...people].map((person) => [person.id, person]));
  const text = searchText(query.trim());
  const results = [...options.values()].filter((person) =>
    !selected.includes(person.id) && !props.exclude?.includes(person.id)
    && searchText(`${person.fullName} ${person.code ?? ""}`).includes(text)
  ).slice(0, 12);
  const atLimit = props.multiple && selected.length >= 50;

  return (
    <div className="request-people-picker" role="group" aria-labelledby={labelId}>
      <span id={labelId} className="request-field-label">{props.label}</span>
      {selected.length ? (
        <ul className="request-picked-people">
          {selected.map((id) => {
            const name = options.get(id)?.fullName ?? (loading ? "Đang tải…" : id);
            return (
              <li key={id}>
                <span>{name}</span>
                <Button variant="text" type="button" aria-label={`Bỏ chọn ${name}`} disabled={props.disabled} onClick={() => {
                  if (props.multiple) props.onChange(props.value.filter((value) => value !== id));
                  else props.onChange("");
                }}>Bỏ chọn</Button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {props.multiple || !selected.length ? (
        <FormField label={<span className="sr-only">Tìm {props.label.toLocaleLowerCase("vi")}</span>}
          helpText={atLimit ? "Đã chọn tối đa 50 người." : undefined}>
          <FormInput type="search" value={query} placeholder="Tìm theo tên hoặc mã nhân sự"
            onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
            disabled={props.disabled || loading || atLimit}
            onChange={(event) => setQuery(event.target.value)} />
        </FormField>
      ) : null}
      {loading ? <small role="status">Đang tải danh sách nhân sự…</small> : null}
      {error ? <small role="alert">{error}</small> : null}
      {text && !loading && !error && !atLimit && (props.multiple || !selected.length) ? (
        results.length ? (
          <ul className="request-people-results" aria-label="Kết quả tìm nhân sự">
            {results.map((person) => (
              <li key={person.id}>
                <Button variant="text" disabled={props.disabled} onClick={() => {
                  setQuery("");
                  if (props.multiple) props.onChange([...props.value, person.id]);
                  else props.onChange(person.id);
                }}>
                  {person.fullName}{person.code ? <small>{person.code}</small> : null}
                </Button>
              </li>
            ))}
          </ul>
        ) : <small role="status">Không tìm thấy nhân sự phù hợp.</small>
      ) : null}
    </div>
  );
}
