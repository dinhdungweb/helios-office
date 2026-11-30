-- Phase 3b task 11 (AU-21, AP-21, AP-22): delegation lifecycle and overdue handling of approval steps.
ALTER TABLE "ApprovalDelegation" ADD COLUMN "note" TEXT;
ALTER TABLE "ApprovalDelegation" ADD COLUMN "endedAt" TIMESTAMP(3);
ALTER TABLE "ApprovalDelegation" ADD COLUMN "endedById" TEXT;
CREATE INDEX "ApprovalDelegation_delegateId_idx" ON "ApprovalDelegation"("delegateId");

ALTER TABLE "ApprovalStep" ADD COLUMN "preDueRemindedAt" TIMESTAMP(3);
ALTER TABLE "ApprovalStep" ADD COLUMN "overdueRemindedAt" TIMESTAMP(3);
ALTER TABLE "ApprovalStep" ADD COLUMN "overdueHandledAt" TIMESTAMP(3);

-- Notification events of AU-21 / AP-21 (keep in sync with src/modules/notifications/notification-events.ts).
INSERT INTO "NotificationEventType" ("key", "module", "label", "defaultEmail", "mandatory") VALUES
  ('approval.delegated', 'approvals', 'Được uỷ quyền duyệt đơn', true, false),
  ('approval.due_soon', 'approvals', 'Đơn sắp hết hạn duyệt', false, false),
  ('approval.overdue', 'approvals', 'Đơn đã quá hạn duyệt', true, false)
ON CONFLICT ("key") DO NOTHING;
