-- Before Trial parity, Helios interpreted every constant/custom standard as an
-- expression. Make that interpretation explicit before enabling literal cells.
-- This leaves stored, closed-period results untouched and remains readable by
-- the previous application version if application rollback is needed.
UPDATE "AttendanceTemplate" AS t SET "formulaRows" = (
  SELECT COALESCE(jsonb_agg(CASE
    WHEN entry->>'kind' = 'constant'
      AND jsonb_typeof(entry->'expression') = 'string'
      AND entry->>'expression' !~ '^[[:space:]]*='
    THEN jsonb_set(entry, '{expression}', to_jsonb('=' || (entry->>'expression')))
    ELSE entry END ORDER BY ord), '[]'::jsonb)
  FROM jsonb_array_elements(t."formulaRows") WITH ORDINALITY AS rows(entry, ord)
) WHERE jsonb_typeof(t."formulaRows") = 'array';

UPDATE "AttendanceTemplate" AS t SET "standardRules" = (
  SELECT COALESCE(jsonb_agg(CASE
    WHEN entry->>'mode' = 'custom'
      AND jsonb_typeof(entry->'expression') = 'string'
      AND entry->>'expression' !~ '^[[:space:]]*='
    THEN jsonb_set(entry, '{expression}', to_jsonb('=' || (entry->>'expression')))
    ELSE entry END ORDER BY ord), '[]'::jsonb)
  FROM jsonb_array_elements(t."standardRules") WITH ORDINALITY AS rows(entry, ord)
) WHERE jsonb_typeof(t."standardRules") = 'array';
