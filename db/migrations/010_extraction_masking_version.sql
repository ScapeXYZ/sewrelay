BEGIN;
ALTER TABLE sewrelay.extraction_input_evidence
  ADD COLUMN masking_version text,
  ADD CONSTRAINT extraction_masking_version_required
    CHECK (masking_version IS NOT NULL AND masking_version ~ '^sewrelay-mask/v[1-9][0-9]*$') NOT VALID,
  DROP CONSTRAINT extraction_input_evidence_owner_id_order_id_order_revision__key,
  ADD CONSTRAINT extraction_evidence_version_key
    UNIQUE NULLS NOT DISTINCT (owner_id,order_id,order_revision,quote_id,quote_revision,fixture_id,masking_version);
ALTER TABLE sewrelay.extraction_suggestions
  DROP CONSTRAINT extraction_suggestions_owner_id_order_id_order_revision_quo_key,
  ADD CONSTRAINT extraction_suggestion_source_key
    UNIQUE NULLS NOT DISTINCT (owner_id,order_id,order_revision,quote_id,quote_revision,fixture_id,source_hash);
COMMIT;
