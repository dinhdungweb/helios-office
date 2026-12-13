CREATE TABLE "RequestOvertimeCreditSource" (
    "requestId" TEXT NOT NULL PRIMARY KEY,
    "minutesByDate" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RequestOvertimeCreditSource_requestId_fkey" FOREIGN KEY ("requestId")
        REFERENCES "Request"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
