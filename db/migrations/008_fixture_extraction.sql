BEGIN;
CREATE TABLE sewrelay.extraction_suggestions (
  owner_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(), order_id uuid NOT NULL, order_revision integer NOT NULL,
  quote_id uuid, quote_revision integer, kind text NOT NULL CHECK (kind IN ('order','quotation')),
  fixture_id text NOT NULL CHECK (fixture_id ~ '^synthetic-[a-z0-9-]{1,80}$'),
  source_hash text NOT NULL CHECK (source_hash ~ '^[0-9a-f]{64}$'),
  attempts integer NOT NULL CHECK (attempts BETWEEN 1 AND 2),
  suggestion jsonb NOT NULL CHECK (jsonb_typeof(suggestion)='object' AND suggestion->>'kind' IS NOT DISTINCT FROM kind),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id,id),
  UNIQUE NULLS NOT DISTINCT (owner_id,order_id,order_revision,quote_id,quote_revision,fixture_id),
  FOREIGN KEY (owner_id,order_id,order_revision) REFERENCES sewrelay.order_revisions(owner_id,id,revision),
  FOREIGN KEY (owner_id,order_id,quote_id,quote_revision,order_revision)
    REFERENCES sewrelay.quote_revisions(owner_id,order_id,id,revision,order_revision),
  CHECK ((kind='order' AND quote_id IS NULL AND quote_revision IS NULL) OR
    (kind='quotation' AND quote_id IS NOT NULL AND quote_revision IS NOT NULL))
);
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.extraction_suggestions
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
GRANT SELECT, INSERT ON sewrelay.extraction_suggestions TO sewrelay_app;
COMMIT;
