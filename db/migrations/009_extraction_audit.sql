BEGIN;
CREATE TABLE sewrelay.extraction_input_evidence (
  owner_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL, order_revision integer NOT NULL, quote_id uuid, quote_revision integer,
  fixture_id text NOT NULL CHECK (fixture_id ~ '^synthetic-[a-z0-9-]{1,80}$'),
  masked_source text NOT NULL CHECK (length(masked_source) BETWEEN 1 AND 8000),
  source_hash text NOT NULL CHECK (source_hash ~ '^[0-9a-f]{64}$'),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id,id),
  UNIQUE NULLS NOT DISTINCT (owner_id,order_id,order_revision,quote_id,quote_revision,fixture_id),
  FOREIGN KEY (owner_id,order_id,order_revision) REFERENCES sewrelay.order_revisions(owner_id,id,revision),
  FOREIGN KEY (owner_id,order_id,quote_id,quote_revision,order_revision)
    REFERENCES sewrelay.quote_revisions(owner_id,order_id,id,revision,order_revision),
  CHECK ((quote_id IS NULL) = (quote_revision IS NULL))
);
CREATE TABLE sewrelay.extraction_validation_runs (
  owner_id uuid NOT NULL, evidence_id uuid NOT NULL, suggestion_id uuid,
  provider text NOT NULL CHECK (provider='sewrelay-recorded-fixtures'),
  model text NOT NULL CHECK (model='none'),
  prompt_hash text NOT NULL CHECK (prompt_hash ~ '^[0-9a-f]{64}$'),
  outcome text NOT NULL CHECK (outcome IN ('suggested','manual_fallback')),
  reason text,
  attempts integer NOT NULL CHECK (attempts BETWEEN 0 AND 2),
  attempt_log jsonb NOT NULL CHECK (jsonb_typeof(attempt_log)='array' AND jsonb_array_length(attempt_log)=attempts),
  guidance jsonb,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id,evidence_id,prompt_hash),
  FOREIGN KEY (owner_id,evidence_id) REFERENCES sewrelay.extraction_input_evidence(owner_id,id),
  FOREIGN KEY (owner_id,suggestion_id) REFERENCES sewrelay.extraction_suggestions(owner_id,id),
  CHECK ((outcome='suggested' AND suggestion_id IS NOT NULL AND reason IS NULL AND attempts>=1 AND guidance IS NULL)
    OR (outcome='manual_fallback' AND suggestion_id IS NULL AND reason IS NOT NULL))
);
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_input_evidence
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_validation_runs
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
GRANT SELECT, INSERT ON sewrelay.extraction_input_evidence, sewrelay.extraction_validation_runs TO sewrelay_app;
COMMIT;
