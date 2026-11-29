BEGIN;
-- A constant default classifies existing rows without updating their canonical bytes.
ALTER TABLE sewrelay.sourcing_approvals
  ADD COLUMN approval_type text NOT NULL DEFAULT 'sourcing_confirmation',
  ADD CONSTRAINT sourcing_confirmation_type CHECK (approval_type = 'sourcing_confirmation');
ALTER TABLE sewrelay.sourcing_approvals ALTER COLUMN approval_type DROP DEFAULT;
COMMIT;
