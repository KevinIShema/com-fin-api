-- Groups: a ROSCA/ibimina sub-cohort within an organisation. Additive-only —
-- one new table, two new nullable columns on already-existing tables. Every
-- existing membership/contribution_schedule row gets group_id = NULL,
-- identical in meaning to today's (ungrouped/org-wide) behavior.

-- See loan_application's migration for why this is needed: FK constraints
-- below reference "membership" and "contribution_schedule", both already
-- FORCE ROW LEVEL SECURITY — validating the new FK constraints requires this
-- GUC to be set, even though every existing row's new group_id is NULL and
-- so never actually triggers a lookup against "group".
SELECT set_config('app.current_org_id', gen_random_uuid()::text, true);

-- CreateTable
CREATE TABLE "group" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "group_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "membership" ADD COLUMN "group_id" UUID;

-- AlterTable
ALTER TABLE "contribution_schedule" ADD COLUMN "group_id" UUID;

-- CreateIndex
CREATE INDEX "group_org_id_status_idx" ON "group"("org_id", "status");

-- CreateIndex
CREATE INDEX "membership_org_id_group_id_idx" ON "membership"("org_id", "group_id");

-- CreateIndex
CREATE INDEX "contribution_schedule_org_id_group_id_idx" ON "contribution_schedule"("org_id", "group_id");

-- AddForeignKey
ALTER TABLE "group" ADD CONSTRAINT "group_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey (SET NULL: removing/archiving a group must not cascade-delete its members or schedules — they just fall back to ungrouped)
ALTER TABLE "membership" ADD CONSTRAINT "membership_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contribution_schedule" ADD CONSTRAINT "contribution_schedule_group_id_fkey" FOREIGN KEY ("group_id") REFERENCES "group"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CHECK constraint, matching this project's enum-like-text-column convention.
ALTER TABLE "group" ADD CONSTRAINT "group_status_check" CHECK (status IN ('active', 'archived'));

-- Row-Level Security: standard single-clause tenant_isolation, same as every other org-scoped table.
ALTER TABLE "group" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "group" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "group"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
