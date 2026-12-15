-- Cuentas de usuario: cada persona tiene su propia nevera.
-- Se usa ALTER TABLE ADD COLUMN (no se recrean tablas) para no tocar los datos existentes.
-- Las filas antiguas quedan con userId NULL y se asignan a la primera cuenta que se registre.

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "passwordHash" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- AddColumn
ALTER TABLE "InventoryItem" ADD COLUMN "userId" TEXT REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ConsumptionLog" ADD COLUMN "userId" TEXT REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WasteLog" ADD COLUMN "userId" TEXT REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "InventoryItem_userId_idx" ON "InventoryItem"("userId");
CREATE INDEX "ConsumptionLog_userId_idx" ON "ConsumptionLog"("userId");
CREATE INDEX "WasteLog_userId_idx" ON "WasteLog"("userId");
