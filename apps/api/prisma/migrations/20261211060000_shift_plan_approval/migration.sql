ALTER TABLE "ShiftAssignmentPlan" ADD COLUMN "approvalRequestId" TEXT, ADD COLUMN "supersedesId" TEXT;
CREATE UNIQUE INDEX "ShiftAssignmentPlan_approvalRequestId_key" ON "ShiftAssignmentPlan"("approvalRequestId");
CREATE INDEX "ShiftAssignmentPlan_supersedesId_idx" ON "ShiftAssignmentPlan"("supersedesId");
ALTER TABLE "ShiftAssignmentPlan" ADD CONSTRAINT "ShiftAssignmentPlan_approvalRequestId_fkey"
  FOREIGN KEY ("approvalRequestId") REFERENCES "Request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
