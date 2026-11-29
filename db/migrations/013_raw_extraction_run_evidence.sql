BEGIN;
ALTER TABLE sewrelay.extraction_raw_runs ADD CONSTRAINT extraction_raw_run_evidence_key
  UNIQUE (owner_id,id,prepared_input_hash,prompt_hash,attempts,outcome);

CREATE TABLE sewrelay.extraction_raw_run_evidence (
  owner_id uuid NOT NULL, run_id uuid NOT NULL, prepared_input_hash text NOT NULL,
  prompt_hash text NOT NULL, attempt_count integer NOT NULL, outcome text NOT NULL,
  provider text NOT NULL CHECK (provider='sewrelay-recorded-fixtures'),
  model text NOT NULL CHECK (model='none'),
  prepared_input text NOT NULL CHECK (
    length(prepared_input) BETWEEN 1 AND 8000 AND
    prepared_input_hash=encode(sha256(convert_to(prepared_input,'UTF8')),'hex')
  ),
  attempt_log jsonb NOT NULL CHECK (jsonb_typeof(attempt_log)='array' AND jsonb_array_length(attempt_log)=attempt_count),
  suggestion jsonb,
  guidance jsonb CHECK (guidance IS NULL OR (outcome='manual_fallback' AND jsonb_typeof(guidance)='object')),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id,run_id),
  CHECK ((outcome='suggested' AND suggestion IS NOT NULL AND jsonb_typeof(suggestion)='object') OR
    (outcome='manual_fallback' AND suggestion IS NULL)),
  FOREIGN KEY (owner_id,run_id,prepared_input_hash,prompt_hash,attempt_count,outcome)
    REFERENCES sewrelay.extraction_raw_runs(owner_id,id,prepared_input_hash,prompt_hash,attempts,outcome)
);
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_raw_run_evidence
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
GRANT SELECT, INSERT ON sewrelay.extraction_raw_run_evidence TO sewrelay_app;
COMMIT;
