import { EmailProcessor } from "../../../worker/email.processor";
import { sanitizeFlow } from "./flow";
import { WorkflowEmailService } from "./workflow-email.service";

// AP-26: email nodes send real emails with To / CC / BCC and the workflow's files.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely typed test double
type Row = Record<string, any>;

function setup(files: Row[] = []) {
  const employees = [
    { id: "head", userAccount: { email: "head@helios.vn", accountStatus: "active" } },
    { id: "hr", userAccount: { email: "hr@helios.vn", accountStatus: "active" } },
    { id: "ceo", userAccount: { email: "ceo@helios.vn", accountStatus: "active" } },
    { id: "gone", userAccount: { email: "gone@helios.vn", accountStatus: "closed" } },
    { id: "noaccount", userAccount: null }
  ];
  const prisma = {
    employee: { findMany: async ({ where }: Row) => employees.filter((row) => where.id.in.includes(row.id)) },
    approvalWorkflowVersion: { findUnique: async () => ({ workflowId: "wf" }) },
    storedFile: {
      findMany: async ({ where }: Row) =>
        files.filter((file) => where.id.in.includes(file.id) && file.purpose === where.purpose && file.status === where.status && (!where.ownerId || file.ownerId === where.ownerId))
    }
  };
  const queue = { add: jest.fn().mockResolvedValue({}) };
  const service = new WorkflowEmailService(prisma as never, queue as never, { get: (key: string) => (key === "WEB_ORIGIN" ? "https://office.helios.vn/" : undefined) } as never);
  const send = (overrides: Row = {}) =>
    service.send({ workflowVersionId: "v1", toIds: ["head"], ccIds: ["hr", "head"], bccIds: ["ceo"], subject: "Đơn mới", contentHtml: "<p>Nội dung</p>", contentText: "Nội dung", link: "/user/requests/detail?id=r1", attachments: [], ...overrides });
  return { service, queue, send, prisma };
}

describe("WorkflowEmailService (AP-26)", () => {
  it("queues one email with To / CC / BCC, no one twice, and a link to the request", async () => {
    const { queue, send } = setup();
    expect(await send()).toEqual({ queued: true });
    expect(queue.add).toHaveBeenCalledWith(
      "email",
      "approval.workflow_email",
      expect.objectContaining({ to: ["head@helios.vn"], cc: ["hr@helios.vn"], bcc: ["ceo@helios.vn"], subject: "Đơn mới", text: expect.stringContaining("https://office.helios.vn/user/requests/detail?id=r1") })
    );
  });

  it("leaves out people without an active account and skips an email with nobody to send to", async () => {
    const { queue, send } = setup();
    expect(await send({ toIds: ["gone", "noaccount"], ccIds: [], bccIds: [] })).toEqual({ queued: false, reason: "no_recipient_email" });
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("attaches only ready files of this workflow", async () => {
    const files = [
      { id: "f1", purpose: "workflow_attachment", status: "ready", ownerId: "wf", fileName: "quy-dinh.pdf", size: 1000 },
      { id: "f2", purpose: "workflow_attachment", status: "pending", ownerId: "wf", fileName: "chua-xong.pdf", size: 1000 },
      { id: "f3", purpose: "workflow_attachment", status: "ready", ownerId: "other", fileName: "cua-quy-trinh-khac.pdf", size: 1000 }
    ];
    const { queue, send } = setup(files);
    await send({ attachments: files.map((file) => ({ fileId: file.id, fileName: file.fileName })) });
    expect(queue.add.mock.calls[0][2].attachments).toEqual([{ fileId: "f1", fileName: "quy-dinh.pdf" }]);
  });

  it("keeps well-formed attachment references only, five at most", () => {
    const attachments = [{ fileId: "a", fileName: "a.pdf" }, { fileId: "a", fileName: "dup.pdf" }, { fileName: "no-id.pdf" }, "junk", ...["b", "c", "d", "e", "f", "g"].map((id) => ({ fileId: id, fileName: `${id}.pdf` }))];
    const flow = sanitizeFlow({ nodes: [{ id: "mail", type: "email", emailConfig: { title: "", subject: "", recipientId: "", content: "<p>x</p><script>x</script>", attachments: attachments as never } }], edges: [] });
    expect(flow.nodes[0].emailConfig!.attachments!.map((item) => item.fileId)).toEqual(["a", "b", "c", "d", "e"]);
    expect(flow.nodes[0].emailConfig!.content).not.toContain("script");
  });
});

describe("EmailProcessor with workflow attachments (AP-26)", () => {
  it("reads the files from storage and passes them with CC / BCC", async () => {
    const adminSettings = { sendEmail: jest.fn().mockResolvedValue({ sent: true }) };
    const prisma = { storedFile: { findMany: async () => [{ id: "f1", objectKey: "k1", fileName: "quy-dinh.pdf", mimeType: "application/pdf", size: 3 }] } };
    const storage = { get: jest.fn().mockResolvedValue(Buffer.from("pdf")) };
    const processor = new EmailProcessor({} as never, adminSettings as never, prisma as never, storage as never);

    await processor.send({ accountId: "", event: "approval.workflow_email", to: ["a@x.vn"], cc: ["b@x.vn"], bcc: [], subject: "S", text: "T", html: "H", attachments: [{ fileId: "f1", fileName: "quy-dinh.pdf" }] });
    expect(storage.get).toHaveBeenCalledWith("k1");
    expect(adminSettings.sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: ["a@x.vn"], cc: ["b@x.vn"], attachments: [{ filename: "quy-dinh.pdf", content: Buffer.from("pdf"), contentType: "application/pdf" }] }));
  });

  it("sends notification emails as before", async () => {
    const adminSettings = { sendEmail: jest.fn().mockResolvedValue({ sent: true }) };
    const processor = new EmailProcessor({} as never, adminSettings as never, {} as never, {} as never);
    await processor.send({ accountId: "acc", event: "approval.assigned", to: "a@x.vn", subject: "S", text: "T", html: "H" });
    expect(adminSettings.sendEmail).toHaveBeenCalledWith({ to: "a@x.vn", subject: "S", text: "T", html: "H" });
  });
});
