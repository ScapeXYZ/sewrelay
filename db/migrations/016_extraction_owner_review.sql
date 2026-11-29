BEGIN;
ALTER TABLE sewrelay.extraction_raw_runs ADD UNIQUE (owner_id,id);
CREATE TABLE sewrelay.extraction_consents (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, owner_id uuid NOT NULL REFERENCES sewrelay.owners(id),
  version text NOT NULL CHECK (version='extraction-consent/v1'),
  choice text NOT NULL CHECK (choice IN ('local_fixture','manual_entry')),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE sewrelay.extraction_field_reviews (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, owner_id uuid NOT NULL, run_id uuid NOT NULL,
  field text NOT NULL CHECK (field IN ('materials','labor','availability','delivery','validFrom','expires')),
  choice text NOT NULL CHECK (choice IN ('accept','edit','reject')),
  manual_value text CHECK (manual_value IS NULL OR length(manual_value) BETWEEN 1 AND 80),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK ((choice='edit') = (manual_value IS NOT NULL)),
  FOREIGN KEY (owner_id,run_id) REFERENCES sewrelay.extraction_raw_runs(owner_id,id)
);
CREATE TABLE sewrelay.extraction_draft_acknowledgments (
  owner_id uuid NOT NULL, run_id uuid NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id,run_id),
  FOREIGN KEY (owner_id,run_id) REFERENCES sewrelay.extraction_raw_runs(owner_id,id)
);
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_consents
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_field_reviews
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_draft_acknowledgments
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
GRANT SELECT, INSERT ON sewrelay.extraction_consents,sewrelay.extraction_field_reviews,sewrelay.extraction_draft_acknowledgments TO sewrelay_app;
GRANT USAGE ON SEQUENCE sewrelay.extraction_consents_id_seq,sewrelay.extraction_field_reviews_id_seq TO sewrelay_app;
COMMIT;
