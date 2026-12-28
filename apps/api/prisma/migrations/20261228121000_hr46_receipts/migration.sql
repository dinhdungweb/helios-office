CREATE TABLE "EmployeeReceipt" (
  "id" TEXT PRIMARY KEY, "code" SERIAL NOT NULL, "name" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT TRUE, "attachment" BOOLEAN NOT NULL DEFAULT FALSE,
  "version" INTEGER NOT NULL DEFAULT 1, "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "EmployeeReceipt_code_key" ON "EmployeeReceipt" ("code");
CREATE UNIQUE INDEX "EmployeeReceipt_name_key" ON "EmployeeReceipt" ("name");
CREATE TABLE "EmployeeReceiptPolicy" (
  "id" TEXT PRIMARY KEY, "autoComplete" BOOLEAN NOT NULL DEFAULT TRUE, "version" INTEGER NOT NULL DEFAULT 1
);
INSERT INTO "EmployeeReceiptPolicy" ("id") VALUES ('default');
-- Preserve historical keys. Reserve the other legacy slots, including codes 13 and 21.
INSERT INTO "EmployeeReceipt" ("id","code","name","active","attachment","updatedAt")
SELECT 'receipt-' || code, code, label, enabled, files, CURRENT_TIMESTAMP FROM (VALUES
 (20,'Tạo tài khoản email',true,false), (19,'Sơ yếu lý lịch',true,true),
 (14,'Giấy khám sức khỏe',true,false), (4,'Bằng cấp, trình độ chuyên môn',true,false),
 (10,'CMT/Căn cước/HC',true,false), (1,'Ảnh cá nhân',true,false),
 (2,'Bản sao giấy khai sinh',true,false), (3,'Bản sao sổ hộ khẩu',false,false),
 (5,'Bảo hiểm xã hội',true,false), (6,'Cam kết chính thức',false,false),
 (18,'Quyết định chấm dứt HĐLĐ',false,false), (22,'Ảnh 3x4',true,true)
) AS seed(code,label,enabled,files);
ALTER SEQUENCE "EmployeeReceipt_code_seq" RESTART WITH 100;
