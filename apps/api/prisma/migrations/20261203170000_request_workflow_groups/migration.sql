ALTER TABLE "ApprovalWorkflowDefinition"
ADD COLUMN "requestTypes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
