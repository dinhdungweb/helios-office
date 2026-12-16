import { validate } from "class-validator";
import { ExportsService } from "./exports.service";
import { RemoveExportsDto } from "./import-export.dto";

const owner = { account: { id: "qa" } } as never;
const id = "7c816764-bdf0-4bfa-957e-e1efc111c097";
const job = { id, fileId: "object", type: "attendance-devices" };

function fixture() {
  const tx = {
    exportJob: {
      findMany: jest.fn().mockResolvedValue([job]),
      count: jest.fn().mockResolvedValue(1),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      findFirst: jest.fn().mockResolvedValue(job)
    },
    storedFile: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    auditLog: { createMany: jest.fn() }
  };
  const prisma = {
    ...tx, $transaction: jest.fn(callback => Array.isArray(callback) ? Promise.all(callback) : callback(tx))
  };
  const registry = {
    available: () => ({ exports: [{ type: job.type, title: "Máy chấm công" }] }),
    exportHandler: jest.fn(), assertAllowed: jest.fn()
  };
  const service = new ExportsService(prisma as never, registry as never, {} as never, {} as never,
    {} as never, {} as never, { contextFields: () => ({}) } as never);
  return { service, tx, registry };
}

describe("AT-32 recent exports", () => {
  it("only narrows the current user's permitted history when a type is requested", async () => {
    const { service, tx } = fixture();
    await expect(service.recent(owner, 1, "automatic-attendance")).rejects.toMatchObject({ status: 400 });
    expect(tx.exportJob.findMany).not.toHaveBeenCalled();
    await service.recent(owner, 1, job.type);
    expect(tx.exportJob.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ type: job.type, createdById: "qa", createdAt: expect.anything() })
    }));
  });
  it("AT-32/38 limits a progress link to its owner, job, permitted type and retention window", async () => {
    const { service, tx } = fixture();
    await service.recent(owner, 1, job.type, id);
    const where = { id, createdById: "qa", type: job.type, createdAt: { gte: expect.any(Date) } };
    expect(tx.exportJob.findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
    expect(tx.exportJob.count).toHaveBeenCalledWith({ where });
    await expect(service.recent(owner, 1, job.type, "bad")).rejects.toMatchObject({ status: 400 });
    await expect(service.recent(owner, 1, "automatic-attendance", id)).rejects.toMatchObject({ status: 400 });
    expect(tx.exportJob.findMany).toHaveBeenCalledTimes(1);
  });
  it("pages the permitted jobs of this account only and does not select file keys or scope", async () => {
    const { service, tx } = fixture();
    const response = await service.recent(owner, 1);
    expect(response.items[0].title).toBe("Máy chấm công");
    const { where, select } = tx.exportJob.findMany.mock.calls[0][0];
    expect(where).toEqual({ createdById: "qa", type: { in: [job.type] }, createdAt: { gte: expect.any(Date) } });
    expect(Date.now() - where.createdAt.gte.getTime()).toBeCloseTo(604800000, -3);
    expect(select).not.toHaveProperty("file");
    expect(select).not.toHaveProperty("scope");
    await expect(service.recent(owner, 0)).rejects.toMatchObject({ status: 400 });
  });

  it("rechecks current permissions before issuing a new link", async () => {
    const { service, registry } = fixture();
    registry.assertAllowed.mockImplementation(() => { throw new Error("revoked"); });
    await expect(service.get(owner, id)).rejects.toThrow("revoked");
  });

  it("rejects a mixed batch without deleting anything and excludes running jobs", async () => {
    const { service, tx } = fixture();
    await expect(service.remove(owner, [id,"another"])).rejects.toMatchObject({ status: 404 });
    expect(tx.exportJob.findMany.mock.calls[0][0].where).toMatchObject({
      createdById: "qa", type: { in: [job.type] }, status: { in: ["ready","failed"] }, createdAt: { gte: expect.any(Date) }
    });
    expect(tx.exportJob.deleteMany).not.toHaveBeenCalled();
    expect(tx.storedFile.updateMany).not.toHaveBeenCalled();
  });

  it("audits removal, revokes the owned file and rejects concurrent changes", async () => {
    const { service, tx } = fixture();
    expect(await service.remove(owner, [id])).toEqual({ removed: 1 });
    expect(tx.exportJob.deleteMany.mock.calls[0][0].where).toEqual(tx.exportJob.findMany.mock.calls[0][0].where);
    expect(tx.storedFile.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: { in: ["object"] }, purpose: "export_file", ownerId: "qa" }, data: { status: "deleted" }
    });
    expect(tx.auditLog.createMany.mock.calls[0][0].data[0]).toMatchObject({ action: "export.remove", entityId: id, actorAccountId: "qa" });
    tx.exportJob.deleteMany.mockResolvedValue({ count: 0 });
    await expect(service.remove(owner,[id])).rejects.toMatchObject({ status: 404 });
    expect(tx.auditLog.createMany).toHaveBeenCalledTimes(1);
  });

  it("accepts only unique, non-empty batches of up to 100 UUIDs", async () => {
    for (const ids of [[], [id,id], ["bad"], Array.from({length:101},(_,i)=>id.slice(0,-3)+String(i).padStart(3,"0"))]) {
      expect((await validate(Object.assign(new RemoveExportsDto(), {ids}))).length).toBeGreaterThan(0);
    }
    expect(await validate(Object.assign(new RemoveExportsDto(),{ids:[id]}))).toEqual([]);
  });
});
