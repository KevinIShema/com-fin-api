-- Meetings module (Stage 4.5): the Meeting/Attendance tables already existed
-- (schema-complete for everything except this one field) but had no
-- controller at all — the OpenAPI spec's Meeting/UpdateMeetingInput schemas
-- already declared a `minutes` field the actual table never had. One
-- additive nullable column, no other changes needed.

ALTER TABLE "meeting" ADD COLUMN "minutes" TEXT;
