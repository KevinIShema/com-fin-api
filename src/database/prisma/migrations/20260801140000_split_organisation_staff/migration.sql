-- Splits organisation "staff" (org_admin/treasurer/secretary — the
-- com-fin-admin-facing roles) out of `membership` (which becomes exclusively
-- the com-fin-member-app-facing 'member' role, multi-org) into a dedicated
-- `organisation_staff` table. A staffer is linked to exactly ONE organisation
-- ever on a given account (user_id UNIQUE, globally) — being staff at a
-- second org requires a different account/email. The same account can still
-- independently hold a `membership` row (be a plain member) anywhere,
-- including the same org they staff.

-- CreateTable
CREATE TABLE "organisation_staff" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organisation_staff_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "organisation_staff_user_id_key" ON "organisation_staff"("user_id");

-- CreateIndex
CREATE INDEX "organisation_staff_org_id_role_id_idx" ON "organisation_staff"("org_id", "role_id");

-- AddForeignKey
ALTER TABLE "organisation_staff" ADD CONSTRAINT "organisation_staff_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "organisation_staff" ADD CONSTRAINT "organisation_staff_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "organisation_staff" ADD CONSTRAINT "organisation_staff_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Enum-like text column, same convention as every other status column in this
-- schema (see schema.prisma's top-of-file comment): CHECK, not native ENUM.
ALTER TABLE "organisation_staff" ADD CONSTRAINT "organisation_staff_status_check"
  CHECK (status IN ('active', 'suspended', 'left'));

-- Move existing org_admin/treasurer/secretary membership rows across. RLS on
-- `membership` is FORCE'd even for the migrate/owner role (see
-- 20260730125105_rls_policies), and this bulk move spans every organisation at
-- once — there is no single app.current_org_id value that would let a normal
-- RLS-scoped statement touch all of them. Disabling RLS for the duration of
-- this one-time, single-transaction data move (Prisma migrations run inside a
-- transaction) is the standard, safe way to do a cross-tenant bulk migration;
-- both tables are re-armed with ENABLE + FORCE before this migration commits.
ALTER TABLE "membership" DISABLE ROW LEVEL SECURITY;

INSERT INTO "organisation_staff" ("org_id", "user_id", "role_id", "status", "created_at", "updated_at")
SELECT m."org_id", m."user_id", m."role_id", m."status", m."created_at", m."updated_at"
FROM "membership" m
JOIN "role" r ON r."id" = m."role_id"
WHERE r."key" IN ('org_admin', 'treasurer', 'secretary');

DELETE FROM "membership" m
USING "role" r
WHERE r."id" = m."role_id"
  AND r."key" IN ('org_admin', 'treasurer', 'secretary');

ALTER TABLE "membership" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "membership" FORCE ROW LEVEL SECURITY;

-- RLS on the new table: same dual-clause shape as `membership`'s (already
-- fixed in 20260801130000/20260801130500), NULLIF-guarded from day one — a
-- not-yet-org-scoped session (login, before any org is picked) can read its
-- OWN staff row via app.current_user_id, exactly like it can its own
-- memberships; org-scoped sessions read via app.current_org_id as usual.
ALTER TABLE "organisation_staff" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organisation_staff" FORCE ROW LEVEL SECURITY;

CREATE POLICY "tenant_isolation" ON "organisation_staff"
  USING (
    org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
