ALTER TABLE "ShiftAssignmentPlan" ADD COLUMN "supersedesId" TEXT, ADD COLUMN "withdrawnAt" TIMESTAMP(3);
CREATE INDEX "ShiftAssignmentPlan_supersedesId_idx" ON "ShiftAssignmentPlan"("supersedesId");

CREATE TABLE "ShiftPlanApprovalLink" (
  "planId" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  CONSTRAINT "ShiftPlanApprovalLink_pkey" PRIMARY KEY ("planId"),
  CONSTRAINT "ShiftPlanApprovalLink_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ShiftAssignmentPlan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ShiftPlanApprovalLink_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "Request"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ShiftPlanApprovalLink_requestId_key" ON "ShiftPlanApprovalLink"("requestId");
