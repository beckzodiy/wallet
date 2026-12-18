-- Let staff log supply usage/waste/counts for kitchens they're assigned to. Additive only.
CREATE TABLE IF NOT EXISTS "StaffKitchen" (
  "staffId" TEXT NOT NULL,
  "kitchenId" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("staffId", "kitchenId"),
  FOREIGN KEY ("staffId") REFERENCES "Staff" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("kitchenId") REFERENCES "SupplyKitchen" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
-- Who logged a supply entry when it was a staff member (userId is set for admins).
ALTER TABLE "SupplyMove" ADD COLUMN "staffId" TEXT;
