BEGIN;
ALTER TABLE sewrelay.extraction_raw_runs ADD CONSTRAINT extraction_raw_run_attempt_scope UNIQUE (owner_id,id,evidence_id);
ALTER TABLE sewrelay.extraction_raw_run_evidence ADD CONSTRAINT extraction_raw_run_attempt_metadata
  UNIQUE (owner_id,run_id,prompt_hash,attempt_count,provider,model);

CREATE TABLE sewrelay.extraction_raw_attempts (
  owner_id uuid NOT NULL, run_id uuid NOT NULL, evidence_id uuid NOT NULL,
  prompt_hash text NOT NULL, attempt_count integer NOT NULL,
  provider text NOT NULL, model text NOT NULL,
  attempt_number integer NOT NULL CHECK (attempt_number BETWEEN 1 AND 2 AND attempt_number<=attempt_count),
  outcome text NOT NULL CHECK (outcome IN ('accepted','invalid_json','schema_invalid','missing_field',
    'contradictory_field','ungrounded_value','unsupported_value','mixed_currency')),
  error_code text,
  sanitized_output text NOT NULL,
  recorded_at timestamptz NOT NULL,
  PRIMARY KEY (owner_id,run_id,attempt_number),
  CHECK ((outcome='accepted' AND error_code IS NULL) OR
    (outcome<>'accepted' AND error_code IS NOT NULL AND error_code=outcome)),
  FOREIGN KEY (owner_id,run_id,evidence_id) REFERENCES sewrelay.extraction_raw_runs(owner_id,id,evidence_id),
  FOREIGN KEY (owner_id,run_id,prompt_hash,attempt_count,provider,model)
    REFERENCES sewrelay.extraction_raw_run_evidence(owner_id,run_id,prompt_hash,attempt_count,provider,model)
);

CREATE TABLE sewrelay.extraction_raw_grounding (
  owner_id uuid NOT NULL, run_id uuid NOT NULL, attempt_number integer NOT NULL,
  field text NOT NULL CHECK (field IN ('materials','labor','availability','delivery','validFrom','expires','unrecognized')),
  outcome text NOT NULL CHECK (outcome IN ('accepted','rejected','masked')),
  span_start integer, span_end integer, source_text text,
  PRIMARY KEY (owner_id,run_id,attempt_number,field),
  CHECK ((span_start IS NULL AND span_end IS NULL) OR
    (span_start IS NOT NULL AND span_end IS NOT NULL AND span_start>=0 AND span_end>span_start AND span_end<=8000)),
  CHECK ((outcome='accepted' AND span_start IS NOT NULL AND source_text IS NOT NULL AND length(source_text)>0) OR
    (outcome<>'accepted' AND source_text IS NULL)),
  FOREIGN KEY (owner_id,run_id,attempt_number) REFERENCES sewrelay.extraction_raw_attempts(owner_id,run_id,attempt_number)
);
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_raw_attempts
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_raw_grounding
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
GRANT SELECT, INSERT ON sewrelay.extraction_raw_attempts,sewrelay.extraction_raw_grounding TO sewrelay_app;
COMMIT;
