-- AU-08: "Nhóm mặc định" of the group list; offered first when an account is activated.
ALTER TABLE "PermissionGroup" ADD COLUMN "isDefault" BOOLEAN NOT NULL DEFAULT false;
