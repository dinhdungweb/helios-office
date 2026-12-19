import { ForbiddenException } from "@nestjs/common";
import { validateSync } from "class-validator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { WorkflowRunsService } from "./workflow-runs.service";
import { WorkflowOptionsQueryDto } from "./workflows.dto";

const user = { account: { adminRole: "user", employeeId: "qa" } } as AuthenticatedUser;
const visible = {
  OR: [
    { createdById: "qa" }, { managerId: "qa" }, { followerIds: { has: "qa" } },
    { tasks: { some: { assigneeIds: { has: "qa" } } } }
  ]
};

function setup() {
  const findMany = jest.fn().mockResolvedValue([{ id: "task1", name: "Duyệt", run: { code: "QT1", title: "Đề xuất" } }]);
  const service = new WorkflowRunsService({ workflowRunTask: { findMany } } as never, {} as never);
  return { service, findMany };
}

describe("HR-04 scoped task options", () => {
  it("filters by visible run on both task name and run name or code searches, returning labels only", async () => {
    const { service, findMany } = setup();
    const dto = Object.assign(new WorkflowOptionsQueryDto(), { type: "task", q: "QT1" });
    expect(validateSync(dto)).toEqual([]);
    expect(await service.options(user, dto)).toEqual([{ id: "task1", name: "Duyệt", code: "QT1", title: "Đề xuất" }]);
    const query = findMany.mock.calls[0][0];
    expect(query.where.run).toEqual(visible);
    expect(query.where.OR).toHaveLength(3);
    expect(query.select).toEqual({ id: true, name: true, run: { select: { code: true, title: true } } });
    expect(query.take).toBe(30);
  });

  it("resolves only linked IDs from visible runs when reopening a profile", async () => {
    const { service, findMany } = setup();
    await service.options(user, { type: "task", ids: "task1,task2" });
    expect(findMany.mock.calls[0][0].where).toEqual({ run: visible, id: { in: ["task1", "task2"] } });
  });

  it("rejects unlinked users but retains company-wide access for administrators", async () => {
    const { service, findMany } = setup();
    await expect(service.options({ account: null } as AuthenticatedUser, { type: "task" })).rejects.toThrow(ForbiddenException);
    expect(findMany).not.toHaveBeenCalled();
    await service.options({ account: { adminRole: "system_admin" } } as AuthenticatedUser, { type: "task" });
    expect(findMany.mock.calls[0][0].where).toEqual({ run: {} });
  });
});
