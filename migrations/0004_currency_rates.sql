-- Exchange rates a workspace uses to show other currencies in its main currency.
-- Additive only: one new table, nothing altered or deleted.
-- "rate" = how much of the workspace's main currency one unit of "currency" is worth (e.g. USD 3.5 for AED).
CREATE TABLE IF NOT EXISTS "CurrencyRate" (
  "companyId" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "rate" REAL NOT NULL,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("companyId", "currency"),
  FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
