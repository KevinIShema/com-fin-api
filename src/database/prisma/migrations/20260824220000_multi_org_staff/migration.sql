-- Relaxes `organisation_staff.user_id` from globally UNIQUE to UNIQUE per
-- (org_id, user_id) — the same shape `membership` already has. An account can
-- now be staff (org_admin/treasurer/secretary) of any number of different
-- organisations at once, one row each, the same way one WhatsApp account can
-- be an admin of several different groups. Only one ACTIVE row per (org,
-- user) is still enforced; re-attaching after leaving reuses/reactivates the
-- existing row instead of inserting a duplicate (see
-- OrganisationStaffRepository.attachOrReactivate).
--
-- Purely loosening a constraint: no pre-existing row can violate the new,
-- wider index (a strict superset of what the old global-unique index already
-- guaranteed), so this is safe to run ahead of the application code that
-- starts relying on it.

DROP INDEX "organisation_staff_user_id_key";

CREATE UNIQUE INDEX "organisation_staff_org_id_user_id_key" ON "organisation_staff"("org_id", "user_id");

CREATE INDEX "organisation_staff_user_id_idx" ON "organisation_staff"("user_id");
