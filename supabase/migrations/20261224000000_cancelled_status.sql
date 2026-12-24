-- Own file: a new enum value can only be used once this has been committed.
-- 'cancelled' = the shift was cancelled by the agency (not by the student, that's 'withdrawn').
alter type invitation_status add value 'cancelled';
