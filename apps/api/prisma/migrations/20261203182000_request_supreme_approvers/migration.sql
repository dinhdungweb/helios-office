ALTER TABLE "ApprovalWorkflowDefinition"
  ADD COLUMN "supremeApprovers" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "Request"
  ADD COLUMN "supremeApproverIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE INDEX "Request_supremeApproverIds_idx" ON "Request" USING GIN ("supremeApproverIds");
