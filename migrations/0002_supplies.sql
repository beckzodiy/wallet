-- Kitchen supplies: kitchens, items, and stock movements. Additive only.

CREATE TABLE IF NOT EXISTS "SupplyKitchen" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "companyId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "SupplyKitchen_companyId_idx" ON "SupplyKitchen"("companyId");

CREATE TABLE IF NOT EXISTS "SupplyItem" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "companyId" TEXT NOT NULL,
  "kitchenId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'Other',
  "unit" TEXT NOT NULL DEFAULT 'pcs',
  "minStock" REAL NOT NULL DEFAULT 0,
  "archived" BOOLEAN NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("kitchenId") REFERENCES "SupplyKitchen" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "SupplyItem_companyId_idx" ON "SupplyItem"("companyId");

-- kind: purchase (+qty, costMinor = total paid) | use (-qty) | waste (-qty, reason) | count (stock set to qty)
CREATE TABLE IF NOT EXISTS "SupplyMove" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "companyId" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "qty" REAL NOT NULL,
  "costMinor" INTEGER NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL,
  "date" DATETIME NOT NULL,
  "reason" TEXT NOT NULL DEFAULT '',
  "note" TEXT NOT NULL DEFAULT '',
  "transactionId" TEXT,
  "userId" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("itemId") REFERENCES "SupplyItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "SupplyMove_itemId_date_idx" ON "SupplyMove"("itemId", "date");
CREATE INDEX IF NOT EXISTS "SupplyMove_companyId_date_idx" ON "SupplyMove"("companyId", "date");
