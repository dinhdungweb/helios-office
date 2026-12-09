import { Injectable, ParseUUIDPipe, type ArgumentMetadata } from "@nestjs/common";

// The initial payroll seed used monthly IDs before new cycles switched to UUIDs.
// Preserve these existing records without accepting arbitrary non-UUID identifiers.
@Injectable()
export class PayrollCycleIdPipe extends ParseUUIDPipe {
  constructor() { super(); }

  override async transform(value: string, metadata: ArgumentMetadata): Promise<string> {
    if (typeof value === "string" && /^pay-\d{4}-(0[1-9]|1[0-2])$/.test(value)) return value;
    return super.transform(value, metadata);
  }
}
