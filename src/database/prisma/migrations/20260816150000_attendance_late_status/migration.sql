-- Adds 'late' as a valid attendance status, so an officer can record a member
-- as late (not just present/absent/excused) and the existing meeting-fines
-- policy rule for the 'late' trigger — configured since the original policy
-- templates but previously unreachable — can actually be assessed.
ALTER TABLE "attendance" DROP CONSTRAINT "attendance_status_check";
ALTER TABLE "attendance"
  ADD CONSTRAINT "attendance_status_check" CHECK (status IN ('present','absent','late','excused'));
