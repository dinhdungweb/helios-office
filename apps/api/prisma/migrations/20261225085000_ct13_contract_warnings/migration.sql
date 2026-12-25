CREATE TABLE "ContractWarning" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "definition" JSONB NOT NULL,
    "editor" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "scannedAt" TIMESTAMP(3),
    "deliveredOn" TEXT,
    "matches" JSONB NOT NULL DEFAULT '{}',
    CONSTRAINT "ContractWarning_pkey" PRIMARY KEY ("id")
);

-- Two editable list-only presets. No automatic email or in-app recipients.
INSERT INTO "ContractWarning" ("id", "title", "definition", "editor", "updatedAt") VALUES
('ct13-active', 'Hợp đồng sắp hết hạn (Còn 3 ngày)', '{"title": "Hợp đồng sắp hết hạn (Còn 3 ngày)", "description": "", "settings": [{"groups": [{"all": [{"field": "status", "op": "in", "values": ["active"], "offset": 0, "unit": "day"}, {"field": "endDate", "op": "lte", "values": ["today"], "offset": 3, "unit": "day"}]}], "color": "#ffb300", "background": "", "inApp": {"recipients": [], "body": ""}, "email": {"recipients": [], "body": ""}}], "until": "", "from": ""}', 'Helios', CURRENT_TIMESTAMP);
INSERT INTO "ContractWarning" ("id", "title", "definition", "editor", "updatedAt") VALUES
('ct13-expired', 'Hợp đồng hết hiệu lực', '{"title": "Hợp đồng hết hiệu lực", "description": "", "settings": [{"groups": [{"all": [{"field": "status", "op": "in", "values": ["expired"], "offset": 0, "unit": "day"}]}], "color": "#b71c1c", "background": "", "inApp": {"recipients": [], "body": ""}, "email": {"recipients": [], "body": ""}}], "until": "", "from": ""}', 'Helios', CURRENT_TIMESTAMP);
