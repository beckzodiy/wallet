-- Workspace admins chosen from staff. Additive only: one new table, nothing altered or deleted.
-- A staff member who is an admin gets a linked "User" row (no password of its own; they sign in
-- with their staff username and password) and a "Membership" with role 'admin' in the workspace.
CREATE TABLE IF NOT EXISTS "StaffAdmin" (
  "staffId" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("staffId") REFERENCES "Staff" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY ("companyId") REFERENCES "Company" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "StaffAdmin_companyId_idx" ON "StaffAdmin"("companyId");
