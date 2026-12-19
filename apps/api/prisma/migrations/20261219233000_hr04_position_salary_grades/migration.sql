-- AlterTable
ALTER TABLE "SalaryProfileLine" ADD COLUMN     "gradeCode" TEXT,
ADD COLUMN     "gradeId" TEXT,
ADD COLUMN     "gradeLevel" INTEGER,
ADD COLUMN     "gradeName" TEXT,
ADD COLUMN     "gradePositionId" TEXT;

-- CreateTable
CREATE TABLE "SalaryGrade" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "codeKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "JobCatalogStatus" NOT NULL DEFAULT 'active',
    "kind" TEXT NOT NULL,
    "editable" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalaryGrade_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryGradePosition" (
    "gradeId" TEXT NOT NULL,
    "positionId" TEXT NOT NULL,

    CONSTRAINT "SalaryGradePosition_pkey" PRIMARY KEY ("gradeId","positionId")
);

-- CreateTable
CREATE TABLE "SalaryGradeLevel" (
    "id" TEXT NOT NULL,
    "gradeId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "months" INTEGER NOT NULL,
    "amount" TEXT,
    "min" TEXT,
    "max" TEXT,

    CONSTRAINT "SalaryGradeLevel_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SalaryGrade_codeKey_key" ON "SalaryGrade"("codeKey");

-- CreateIndex
CREATE INDEX "SalaryGradePosition_positionId_idx" ON "SalaryGradePosition"("positionId");

-- CreateIndex
CREATE UNIQUE INDEX "SalaryGradeLevel_gradeId_level_key" ON "SalaryGradeLevel"("gradeId", "level");

-- AddForeignKey
ALTER TABLE "SalaryGradePosition" ADD CONSTRAINT "SalaryGradePosition_gradeId_fkey" FOREIGN KEY ("gradeId") REFERENCES "SalaryGrade"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryGradePosition" ADD CONSTRAINT "SalaryGradePosition_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "JobPosition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryGradeLevel" ADD CONSTRAINT "SalaryGradeLevel_gradeId_fkey" FOREIGN KEY ("gradeId") REFERENCES "SalaryGrade"("id") ON DELETE CASCADE ON UPDATE CASCADE;

