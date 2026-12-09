import { BadRequestException, type ArgumentMetadata } from "@nestjs/common";
import { PayrollCycleIdPipe } from "./payroll-cycle-id.pipe";

const metadata: ArgumentMetadata = { type: "param", data: "id" };
const pipe = new PayrollCycleIdPipe();

it.each(["41d8c26b-6c91-4ab8-817d-d8bd7216839e", "pay-2026-06", "pay-2026-12"])("keeps the existing payroll identifier %s", async id => {
  await expect(pipe.transform(id, metadata)).resolves.toBe(id);
});

it.each(["pay-2026-00", "pay-2026-13", "pay-2026-6", "pay-2026-06/attachments", "pay-2026-06\n", "arbitrary", ""])("rejects an invalid identifier %p", async id => {
  await expect(pipe.transform(id, metadata)).rejects.toBeInstanceOf(BadRequestException);
});
