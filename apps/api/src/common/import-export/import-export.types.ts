import type { ResolvedScope } from "../data-scope/data-scope.types";
import type {AuthenticatedUser} from "../../modules/auth/auth.types";

export type CellValue = string | number | boolean | Date | null;

export type SheetColumn = {
  key: string;
  // Header text in the template; imports match it case- and accent-insensitively.
  header: string;
  required?: boolean;
  // Other header texts accepted on import (older templates, English headers...).
  aliases?: string[];
  width?: number;
  // Shown in the template's second row as guidance.
  example?: string;
};

// AT-40 "Import thông số công theo ngày" (1Office): instead of fixed headers, the user says which
// rows to read and which spreadsheet column holds each field.
export type MappingField = { key: string; label: string; required?: boolean };
export type MappingOptions = { fromRow: number; toRow: number | null; mapping: Array<{ field: string; column: string }> };

// One data row of an uploaded sheet: `row` is the 1-based Excel row number shown to users.
export type SheetRow = { row: number; values: Record<string, CellValue>; images?: import("./sheet-images").SheetImage[] };

export type RowIssue = { row: number; column?: string; message: string };

// Who runs the job and what they may touch; built when the job is created and reused by the worker.
export type TransferContext = { accountId: string; employeeId: string | null; scope: ResolvedScope;jobId?:string;options?:Record<string,unknown>;attendanceRange?:{from:string;to:string} };

export type RowValidation<T> = { row: number; data?: T; errors?: Array<{ column?: string; message: string }> };

// A spreadsheet import for one kind of record. `validate` sees every row at once so it can preload
// lookups and catch duplicates inside the file; `commit` must write all rows in one transaction.
export interface ImportHandler<T = unknown> {
  readonly type: string;
  readonly title: string;
  // The caller needs at least one; the data scope is the widest among those held.
  readonly permissionKeys: readonly string[];
  // Narrow the catalog for imports with additional domain-specific permission checks.
  visibleFor?(user: AuthenticatedUser): boolean;
  readonly columns: readonly SheetColumn[];
  // Set instead of `columns` to read the file by the user's own field → column mapping. Such a type
  // has no template; `columns` stays empty and row values are keyed by field.
  readonly mappingFields?: readonly MappingField[];
  // Some catalogs (HR-35 custom fields) belong to the tenant and depend on current rights.
  mappingFieldsFor?(user: AuthenticatedUser): Promise<readonly MappingField[]>;
  // Sensitive domain rows may be sealed at rest. Never expose their envelope as the preview.
  previewRows?(rows: Array<{ row: number; data: T }>, context: TransferContext): Promise<Array<{ row: number; data: unknown }>>;
  readonly retainRowsOnCommit?: boolean;
  templateFile?(user: AuthenticatedUser): Promise<{ fileName: string; body: Buffer }>;
  // Optional domain context, normalised/authorised before it is persisted on the job.
  prepareOptions?(raw:unknown,user:AuthenticatedUser,mapping:MappingOptions|null):Promise<Record<string,unknown>|null>;
  validate(rows: SheetRow[], context: TransferContext): Promise<RowValidation<T>[]>;
  commit(rows: Array<{ row: number; data: T }>, context: TransferContext): Promise<Record<string, number>>;
}

// One worksheet of a multi-sheet export; columns may depend on the data (e.g. one per day).
export type ExportSheet = { layout?: "leave-report" | "attendance-list"; title: string; columns: SheetColumn[]; headerGroups?: { title: string; first: number; last: number }[]; rows: Array<Record<string, CellValue>> };

export interface ExportHandler<P = Record<string, unknown>> {
  readonly type: string;
  readonly title: string;
  readonly permissionKeys: readonly string[];
  readonly columns: readonly SheetColumn[];
  // Validates and normalises request params; throw BadRequestException on bad input.
  parseParams(params: unknown): P;
  // Optional row-level restrictions for sensitive fields, in addition to type-level access.
  prepareExport?(params: P, user: AuthenticatedUser): Promise<P>;
  authorizeDownload?(params: P, user: AuthenticatedUser): Promise<void>;
  rows(params: P, context: TransferContext): Promise<Array<Record<string, CellValue>>>;
  // Optional: several sheets instead of `columns` + `rows`; the first sheet's rows are counted.
  sheets?(params: P, context: TransferContext): Promise<ExportSheet[]>;
  fileName(params: P): string;
}
