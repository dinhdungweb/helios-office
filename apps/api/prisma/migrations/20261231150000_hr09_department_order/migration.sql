-- HR-09: place of a department among those with the same parent. 0 keeps the order by code until someone uses Up or Down.
ALTER TABLE "Department" ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;
