-- RedefineTables with backfill for existing Event rows
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Event" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "venue" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'concert',
    "date" DATETIME NOT NULL,
    "totalSeats" INTEGER NOT NULL,
    "availableSeats" INTEGER NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Event" ("availableSeats", "createdAt", "date", "description", "id", "priceCents", "title", "totalSeats", "updatedAt", "venue", "code", "category")
SELECT "availableSeats", "createdAt", "date", "description", "id", "priceCents", "title", "totalSeats", "updatedAt", "venue", 'EVT-' || printf('%04d', "id"), 'concert' FROM "Event";
DROP TABLE "Event";
ALTER TABLE "new_Event" RENAME TO "Event";
CREATE UNIQUE INDEX "Event_code_key" ON "Event"("code");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
