-- LV-40: labels on requests (ids from the AdminSetting list requests.catalog.label).
ALTER TABLE "Request" ADD COLUMN "labelIds" TEXT[] DEFAULT ARRAY[]::TEXT[];
