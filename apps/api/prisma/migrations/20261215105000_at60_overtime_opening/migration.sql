CREATE TABLE "OvertimeOpening" (
  "employeeId" TEXT NOT NULL REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "year" INTEGER NOT NULL,
  "cutoff" DATE NOT NULL,
  "hours" DOUBLE PRECISION[] NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("employeeId", "year"),
  CHECK (cardinality("hours") = 12 AND 0 <= ALL("hours") AND 8784 >= ALL("hours")),
  CHECK (EXTRACT(YEAR FROM "cutoff") = "year")
);
CREATE INDEX "OvertimeOpening_year_idx" ON "OvertimeOpening"("year");
