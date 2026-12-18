-- WF-01..WF-06: work process templates and runs (additive only).
CREATE TABLE "WorkflowTemplate" (
  "id" TEXT NOT NULL,
  "code" TEXT,
  "name" TEXT NOT NULL,
  "groupName" TEXT NOT NULL DEFAULT '',
  "status" TEXT NOT NULL DEFAULT 'active',
  "description" TEXT NOT NULL DEFAULT '',
  "definition" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "deletedAt" TIMESTAMP(3),
  "createdById" TEXT,
  "updatedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkflowTemplate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WorkflowTemplate_code_key" ON "WorkflowTemplate"("code");
CREATE INDEX "WorkflowTemplate_deletedAt_status_idx" ON "WorkflowTemplate"("deletedAt", "status");

CREATE TABLE "WorkflowRun" (
  "id" TEXT NOT NULL,
  "codeNumber" SERIAL NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "templateId" TEXT NOT NULL,
  "templateVersion" INTEGER NOT NULL,
  "definition" JSONB NOT NULL,
  "formValues" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'running',
  "managerId" TEXT NOT NULL,
  "followerIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "startAt" TIMESTAMP(3) NOT NULL,
  "endAt" TIMESTAMP(3),
  "finishedAt" TIMESTAMP(3),
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkflowRun_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WorkflowRun_codeNumber_key" ON "WorkflowRun"("codeNumber");
CREATE UNIQUE INDEX "WorkflowRun_code_key" ON "WorkflowRun"("code");
CREATE INDEX "WorkflowRun_templateId_status_idx" ON "WorkflowRun"("templateId", "status");
CREATE INDEX "WorkflowRun_createdById_idx" ON "WorkflowRun"("createdById");
CREATE INDEX "WorkflowRun_managerId_idx" ON "WorkflowRun"("managerId");
CREATE INDEX "WorkflowRun_status_createdAt_idx" ON "WorkflowRun"("status", "createdAt");
ALTER TABLE "WorkflowRun" ADD CONSTRAINT "WorkflowRun_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "WorkflowTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "WorkflowRunTask" (
  "id" TEXT NOT NULL,
  "runId" TEXT NOT NULL,
  "nodeId" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "assigneeIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "status" TEXT NOT NULL DEFAULT 'waiting',
  "startedAt" TIMESTAMP(3),
  "dueAt" TIMESTAMP(3),
  "finishedAt" TIMESTAMP(3),
  "finishedById" TEXT,
  "note" TEXT NOT NULL DEFAULT '',
  CONSTRAINT "WorkflowRunTask_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WorkflowRunTask_runId_nodeId_key" ON "WorkflowRunTask"("runId", "nodeId");
CREATE INDEX "WorkflowRunTask_status_idx" ON "WorkflowRunTask"("status");
ALTER TABLE "WorkflowRunTask" ADD CONSTRAINT "WorkflowRunTask_runId_fkey" FOREIGN KEY ("runId") REFERENCES "WorkflowRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "WorkflowRunEvent" (
  "id" TEXT NOT NULL,
  "runId" TEXT NOT NULL,
  "taskId" TEXT,
  "actorId" TEXT,
  "action" TEXT NOT NULL,
  "note" TEXT NOT NULL DEFAULT '',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkflowRunEvent_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "WorkflowRunEvent_runId_createdAt_idx" ON "WorkflowRunEvent"("runId", "createdAt");
ALTER TABLE "WorkflowRunEvent" ADD CONSTRAINT "WorkflowRunEvent_runId_fkey" FOREIGN KEY ("runId") REFERENCES "WorkflowRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
