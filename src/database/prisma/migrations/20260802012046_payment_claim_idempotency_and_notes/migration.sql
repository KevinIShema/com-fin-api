-- AlterTable
ALTER TABLE "payment_claim" ADD COLUMN     "idempotency_key" TEXT,
ADD COLUMN     "notes" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "payment_claim_org_id_idempotency_key_key" ON "payment_claim"("org_id", "idempotency_key");

