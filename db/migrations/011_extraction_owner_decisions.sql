BEGIN;
ALTER TABLE sewrelay.extraction_input_evidence
  ADD CONSTRAINT extraction_evidence_review_key UNIQUE (owner_id,id,source_hash,masking_version);

CREATE TABLE sewrelay.extraction_private_spans (
  owner_id uuid NOT NULL, evidence_id uuid NOT NULL,
  source_hash text NOT NULL, masking_version text NOT NULL,
  span_start integer NOT NULL CHECK (span_start >= 0),
  span_end integer NOT NULL CHECK (span_end > span_start AND span_end <= 8000),
  span_kind text NOT NULL CHECK (span_kind IN ('ambiguous','phone')),
  span_value text NOT NULL CHECK (span_value <> '' AND length(span_value) <= span_end-span_start),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id,evidence_id,span_start,span_end),
  UNIQUE (owner_id,evidence_id,span_start,span_end,source_hash,masking_version),
  FOREIGN KEY (owner_id,evidence_id,source_hash,masking_version)
    REFERENCES sewrelay.extraction_input_evidence(owner_id,id,source_hash,masking_version)
);

CREATE TABLE sewrelay.extraction_owner_decisions (
  owner_id uuid NOT NULL, evidence_id uuid NOT NULL,
  source_hash text NOT NULL, masking_version text NOT NULL,
  span_start integer NOT NULL, span_end integer NOT NULL,
  choice text NOT NULL CHECK (choice IN ('keep_business','mask_private')),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id,evidence_id,span_start,span_end),
  FOREIGN KEY (owner_id,evidence_id,span_start,span_end,source_hash,masking_version)
    REFERENCES sewrelay.extraction_private_spans(owner_id,evidence_id,span_start,span_end,source_hash,masking_version)
);

CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_private_spans
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_owner_decisions
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
GRANT SELECT, INSERT ON sewrelay.extraction_private_spans, sewrelay.extraction_owner_decisions TO sewrelay_app;
COMMIT;
