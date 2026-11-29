BEGIN;
ALTER TABLE sewrelay.quotation_evidence
  ADD UNIQUE (owner_id,order_id,quotation_id,id,sha256);
ALTER TABLE sewrelay.quote_revisions
  ADD UNIQUE (owner_id,order_id,id,order_revision,revision,evidence_id);
ALTER TABLE sewrelay.extraction_input_evidence
  ADD CONSTRAINT extraction_raw_scope_key UNIQUE (owner_id,id,order_id,order_revision,quote_id,quote_revision,source_hash,masking_version);

CREATE TABLE sewrelay.extraction_raw_inputs (
  owner_id uuid NOT NULL, evidence_id uuid NOT NULL, order_id uuid NOT NULL, order_revision integer NOT NULL,
  quote_id uuid NOT NULL, quote_revision integer NOT NULL,
  raw_evidence_id uuid NOT NULL, raw_hash text NOT NULL CHECK (raw_hash ~ '^[0-9a-f]{64}$'),
  masked_hash text NOT NULL, masking_version text NOT NULL, fixture_id text NOT NULL,
  PRIMARY KEY (owner_id,evidence_id),
  UNIQUE (owner_id,evidence_id,raw_evidence_id,raw_hash,masking_version),
  UNIQUE (owner_id,order_id,order_revision,quote_id,quote_revision,fixture_id,masking_version),
  CONSTRAINT extraction_raw_scope_fk FOREIGN KEY (owner_id,evidence_id,order_id,order_revision,quote_id,quote_revision,masked_hash,masking_version)
    REFERENCES sewrelay.extraction_input_evidence(owner_id,id,order_id,order_revision,quote_id,quote_revision,source_hash,masking_version),
  FOREIGN KEY (owner_id,order_id,quote_id,raw_evidence_id,raw_hash)
    REFERENCES sewrelay.quotation_evidence(owner_id,order_id,quotation_id,id,sha256),
  FOREIGN KEY (owner_id,order_id,quote_id,order_revision,quote_revision,raw_evidence_id)
    REFERENCES sewrelay.quote_revisions(owner_id,order_id,id,order_revision,revision,evidence_id)
);
CREATE TABLE sewrelay.extraction_raw_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, evidence_id uuid NOT NULL,
  raw_evidence_id uuid NOT NULL, raw_hash text NOT NULL, masking_version text NOT NULL,
  span_start integer NOT NULL CHECK (span_start>=0), span_end integer NOT NULL CHECK (span_end>span_start AND span_end<=8000),
  span_hash text NOT NULL CHECK (span_hash ~ '^[0-9a-f]{64}$'),
  choice text NOT NULL CHECK (choice IN ('keep_business','mask_private')),
  external_ai_confirmation text CHECK (external_ai_confirmation IS NULL OR
    (choice='keep_business' AND external_ai_confirmation='I confirm this value will be sent to an external AI model.')),
  superseded_decision_id uuid UNIQUE, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (superseded_decision_id IS DISTINCT FROM id),
  UNIQUE (owner_id,evidence_id,span_start,span_end,span_hash,id),
  FOREIGN KEY (owner_id,evidence_id,raw_evidence_id,raw_hash,masking_version)
    REFERENCES sewrelay.extraction_raw_inputs(owner_id,evidence_id,raw_evidence_id,raw_hash,masking_version),
  FOREIGN KEY (owner_id,evidence_id,span_start,span_end,span_hash,superseded_decision_id)
    REFERENCES sewrelay.extraction_raw_decisions(owner_id,evidence_id,span_start,span_end,span_hash,id)
);
CREATE UNIQUE INDEX extraction_raw_decision_root ON sewrelay.extraction_raw_decisions(owner_id,evidence_id,span_start,span_end)
  WHERE superseded_decision_id IS NULL;
CREATE TABLE sewrelay.extraction_raw_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, evidence_id uuid NOT NULL,
  raw_evidence_id uuid NOT NULL, raw_hash text NOT NULL, masking_version text NOT NULL,
  decision_set_hash text NOT NULL CHECK (decision_set_hash ~ '^[0-9a-f]{64}$'),
  prepared_input_hash text NOT NULL CHECK (prepared_input_hash ~ '^[0-9a-f]{64}$'),
  prompt_hash text NOT NULL CHECK (prompt_hash ~ '^[0-9a-f]{64}$'),
  attempts integer NOT NULL CHECK (attempts BETWEEN 0 AND 2),
  outcome text NOT NULL CHECK (outcome IN ('suggested','manual_fallback')),
  reason text, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (owner_id,evidence_id,decision_set_hash,prepared_input_hash,prompt_hash),
  FOREIGN KEY (owner_id,evidence_id,raw_evidence_id,raw_hash,masking_version)
    REFERENCES sewrelay.extraction_raw_inputs(owner_id,evidence_id,raw_evidence_id,raw_hash,masking_version)
);
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_raw_inputs
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_raw_decisions
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_raw_runs
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
GRANT SELECT, INSERT ON sewrelay.extraction_raw_inputs,sewrelay.extraction_raw_decisions,sewrelay.extraction_raw_runs TO sewrelay_app;
COMMIT;
