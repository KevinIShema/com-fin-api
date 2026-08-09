-- Language is a self-service, per-user preference (see AuthController's
-- PATCH /auth/me/language) — it should never be assigned to a user on their
-- behalf by org/platform staff. New accounts default to English going
-- forward; existing rows are untouched (a user who already has a stored
-- preference keeps it, and can change it themselves at any time).
ALTER TABLE "user" ALTER COLUMN "preferred_language" SET DEFAULT 'en';
