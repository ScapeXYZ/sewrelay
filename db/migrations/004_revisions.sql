BEGIN;

CREATE TABLE sewrelay.order_revisions (
  owner_id uuid NOT NULL, id uuid NOT NULL, revision integer NOT NULL CHECK (revision > 0),
  reference text, specification jsonb, currency sewrelay.currency NOT NULL,
  decimals sewrelay.asset_decimals NOT NULL, revenue sewrelay.atomic_amount NOT NULL CHECK (revenue > 0),
  delivery_deadline timestamptz, source_evidence text, unresolved_fields text[],
  request_key uuid, fingerprint text, PRIMARY KEY (owner_id,id,revision),
  UNIQUE (owner_id,request_key),
  FOREIGN KEY (owner_id,id) REFERENCES sewrelay.orders(owner_id,id)
);
CREATE FUNCTION sewrelay.snapshot_order() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
  INSERT INTO sewrelay.order_revisions VALUES (NEW.owner_id, NEW.id, NEW.revision, NEW.reference,
    NEW.specification, NEW.currency, NEW.decimals, NEW.revenue, NEW.delivery_deadline,
    NEW.source_evidence, NEW.unresolved_fields, NEW.intake_key, NEW.intake_fingerprint);
  RETURN NEW;
END $$;
INSERT INTO sewrelay.order_revisions SELECT owner_id,id,revision,reference,specification,currency,
  decimals,revenue,delivery_deadline,source_evidence,unresolved_fields,intake_key,intake_fingerprint FROM sewrelay.orders;
CREATE TRIGGER snapshot_order AFTER INSERT OR UPDATE OF revision ON sewrelay.orders
  FOR EACH ROW EXECUTE FUNCTION sewrelay.snapshot_order();

-- Previous request keys stay on the immutable order revisions.
CREATE FUNCTION sewrelay.revise_order(requested_owner uuid, requested_order uuid, expected_revision integer,
  expected_version integer, payload jsonb, edit_key uuid, edit_fingerprint text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  draft sewrelay.orders;
  incoming sewrelay.orders;
  replay sewrelay.order_revisions;
BEGIN
  SELECT * INTO draft FROM sewrelay.orders WHERE owner_id=requested_owner AND id=requested_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'order not found' USING ERRCODE='P0002'; END IF;
  SELECT * INTO replay FROM sewrelay.order_revisions WHERE owner_id=requested_owner AND request_key=edit_key;
  IF FOUND THEN
    IF replay.id <> requested_order OR replay.fingerprint IS DISTINCT FROM edit_fingerprint OR
       replay.revision <> expected_revision + 1 THEN
      RAISE EXCEPTION 'revision request conflict' USING ERRCODE='23505';
    END IF;
    RETURN replay.revision;
  END IF;
  IF draft.revision <> expected_revision OR draft.state_version <> expected_version OR
    draft.state NOT IN ('intake','sourcing') OR draft.reference IS NULL THEN
    RAISE EXCEPTION 'stale or unavailable order revision' USING ERRCODE='40001';
  END IF;
  incoming := jsonb_populate_record(NULL::sewrelay.orders,payload);
  IF incoming.reference IS DISTINCT FROM draft.reference OR incoming.unresolved_fields IS NULL OR
     (draft.state='sourcing' AND (cardinality(incoming.unresolved_fields) <> 0 OR
      incoming.delivery_deadline <= statement_timestamp())) THEN
    RAISE EXCEPTION 'invalid revised specification' USING ERRCODE='22023';
  END IF;
  IF edit_key IS NULL OR edit_fingerprint IS NULL THEN
    RAISE EXCEPTION 'missing revision request identity' USING ERRCODE='22023';
  END IF;
  UPDATE sewrelay.orders SET revision=draft.revision+1, specification=incoming.specification,
    currency=incoming.currency, decimals=incoming.decimals, revenue=incoming.revenue,
    delivery_deadline=incoming.delivery_deadline, source_evidence=incoming.source_evidence,
    unresolved_fields=incoming.unresolved_fields, intake_key=edit_key, intake_fingerprint=edit_fingerprint
    WHERE owner_id=requested_owner AND id=requested_order;
  RETURN draft.revision+1;
END $$;

ALTER TABLE sewrelay.quotations DROP CONSTRAINT quotations_owner_id_order_id_order_revision_fkey,
  ADD FOREIGN KEY (owner_id,order_id,order_revision) REFERENCES sewrelay.order_revisions(owner_id,id,revision),
  ADD UNIQUE (owner_id,order_id,id);
CREATE TABLE sewrelay.quotation_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL, order_id uuid NOT NULL,
  quotation_id uuid NOT NULL, source_date date NOT NULL,
  raw_text text NOT NULL CHECK (length(raw_text) BETWEEN 1 AND 8000),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  captured_at timestamptz DEFAULT clock_timestamp(),
  UNIQUE (owner_id,order_id,quotation_id,source_date,id),
  FOREIGN KEY (owner_id,order_id,quotation_id) REFERENCES sewrelay.quotations(owner_id,order_id,id)
);
CREATE FUNCTION sewrelay.hash_quote_evidence() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  NEW.sha256 := encode(sha256(convert_to(NEW.raw_text,'UTF8')),'hex');
  RETURN NEW;
END $$;
CREATE TRIGGER hash_quote_evidence BEFORE INSERT ON sewrelay.quotation_evidence
  FOR EACH ROW EXECUTE FUNCTION sewrelay.hash_quote_evidence();
CREATE TABLE sewrelay.quote_revisions (
  owner_id uuid NOT NULL, id uuid NOT NULL, order_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0), order_revision integer NOT NULL,
  supplier_id uuid NOT NULL, recipient_reference text CHECK (length(recipient_reference) BETWEEN 1 AND 128),
  currency sewrelay.currency NOT NULL, decimals sewrelay.asset_decimals NOT NULL,
  materials sewrelay.atomic_amount NOT NULL, labor sewrelay.atomic_amount NOT NULL CHECK (materials+labor>0),
  availability text CHECK (availability IN ('available','unavailable','unknown')),
  delivery_deadline timestamptz, source_date date, valid_from timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at>valid_from),
  source_evidence text CHECK (length(source_evidence) BETWEEN 1 AND 128), unresolved_fields text[], evidence_id uuid,
  request_key uuid, fingerprint text,
  PRIMARY KEY (owner_id,id,revision), UNIQUE (owner_id,request_key),
  UNIQUE (owner_id,id,revision,order_id,order_revision,currency,decimals,expires_at),
  FOREIGN KEY (owner_id,order_id,id) REFERENCES sewrelay.quotations(owner_id,order_id,id),
  FOREIGN KEY (owner_id,order_id,order_revision) REFERENCES sewrelay.order_revisions(owner_id,id,revision),
  FOREIGN KEY (owner_id,supplier_id) REFERENCES sewrelay.suppliers(owner_id,id),
  FOREIGN KEY (owner_id,order_id,id,source_date,evidence_id)
    REFERENCES sewrelay.quotation_evidence(owner_id,order_id,quotation_id,source_date,id),
  CHECK (evidence_id IS NULL OR source_date IS NOT NULL),
  CHECK (source_date <= (valid_from AT TIME ZONE 'UTC')::date AND delivery_deadline >= valid_from)
);
-- Legacy text was already trimmed. Preserve only what exists and leave its original capture time unknown.
INSERT INTO sewrelay.quotation_evidence(owner_id,order_id,quotation_id,source_date,raw_text,captured_at)
  SELECT owner_id,order_id,id,source_date,source_text,NULL FROM sewrelay.quotations WHERE source_text IS NOT NULL;
INSERT INTO sewrelay.quote_revisions
  SELECT q.owner_id,q.id,q.order_id,1,q.order_revision,q.supplier_id,q.recipient_reference,q.currency,q.decimals,
    q.materials,q.labor,q.availability,q.delivery_deadline,q.source_date,q.valid_from,q.expires_at,q.source_evidence,
    q.unresolved_fields,e.id,q.entry_key,q.entry_fingerprint
  FROM sewrelay.quotations q LEFT JOIN sewrelay.quotation_evidence e
    ON (e.owner_id,e.order_id,e.quotation_id)=(q.owner_id,q.order_id,q.id);
UPDATE sewrelay.quotations SET source_text=NULL WHERE source_text IS NOT NULL;

CREATE FUNCTION sewrelay.snapshot_quote() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  captured_id uuid;
BEGIN
  IF NEW.source_text IS NOT NULL THEN
    INSERT INTO sewrelay.quotation_evidence(owner_id,order_id,quotation_id,source_date,raw_text)
      VALUES(NEW.owner_id,NEW.order_id,NEW.id,NEW.source_date,NEW.source_text) RETURNING id INTO captured_id;
    UPDATE sewrelay.quotations SET source_text=NULL WHERE owner_id=NEW.owner_id AND id=NEW.id;
  END IF;
  INSERT INTO sewrelay.quote_revisions VALUES (NEW.owner_id,NEW.id,NEW.order_id,1,NEW.order_revision,
    NEW.supplier_id,NEW.recipient_reference,NEW.currency,NEW.decimals,NEW.materials,NEW.labor,NEW.availability,
    NEW.delivery_deadline,NEW.source_date,NEW.valid_from,NEW.expires_at,NEW.source_evidence,NEW.unresolved_fields,
    captured_id,NEW.entry_key,NEW.entry_fingerprint);
  RETURN NEW;
END $$;
CREATE TRIGGER snapshot_quote AFTER INSERT ON sewrelay.quotations FOR EACH ROW EXECUTE FUNCTION sewrelay.snapshot_quote();

CREATE FUNCTION sewrelay.revise_quote(requested_owner uuid, requested_order uuid, expected_order_revision integer,
  expected_version integer, quote_id uuid, expected_quote_revision integer, payload jsonb, raw_paste text,
  edit_key uuid, edit_fingerprint text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  draft sewrelay.orders;
  previous sewrelay.quote_revisions;
  incoming sewrelay.quote_revisions;
  original sewrelay.quotations;
  supplier sewrelay.suppliers;
BEGIN
  SELECT * INTO draft FROM sewrelay.orders WHERE owner_id=requested_owner AND id=requested_order FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'order not found' USING ERRCODE='P0002'; END IF;
  SELECT * INTO original FROM sewrelay.quotations WHERE owner_id=requested_owner AND order_id=requested_order AND id=quote_id;
  IF NOT FOUND OR original.reference IS NULL THEN RAISE EXCEPTION 'quote not found' USING ERRCODE='P0002'; END IF;
  SELECT * INTO previous FROM sewrelay.quote_revisions WHERE owner_id=requested_owner AND request_key=edit_key;
  IF FOUND THEN
    IF previous.id <> quote_id OR previous.fingerprint IS DISTINCT FROM edit_fingerprint OR
       previous.revision <> expected_quote_revision+1 THEN
      RAISE EXCEPTION 'revision request conflict' USING ERRCODE='23505';
    END IF;
    RETURN previous.revision;
  END IF;
  SELECT * INTO STRICT previous FROM sewrelay.quote_revisions
    WHERE owner_id=requested_owner AND id=quote_id ORDER BY revision DESC LIMIT 1;
  IF draft.revision <> expected_order_revision OR draft.state_version <> expected_version OR draft.state <> 'sourcing'
      OR previous.revision <> expected_quote_revision THEN
    RAISE EXCEPTION 'stale or unavailable quote revision' USING ERRCODE='40001';
  END IF;
  incoming := jsonb_populate_record(NULL::sewrelay.quote_revisions,payload);
  IF edit_key IS NULL OR edit_fingerprint IS NULL OR
     num_nonnulls(incoming.recipient_reference,incoming.availability,incoming.delivery_deadline,incoming.source_date,
       incoming.source_evidence,incoming.unresolved_fields) <> 6 OR original.reference IS DISTINCT FROM payload->>'reference' OR incoming.expires_at <= statement_timestamp() THEN
    RAISE EXCEPTION 'invalid revised quotation' USING ERRCODE='22023';
  END IF;
  INSERT INTO sewrelay.suppliers(owner_id,reference,recipient_reference)
    VALUES(requested_owner,payload->>'supplier_reference',incoming.recipient_reference)
    ON CONFLICT (owner_id,reference) DO NOTHING;
  SELECT * INTO STRICT supplier FROM sewrelay.suppliers WHERE owner_id=requested_owner AND reference=payload->>'supplier_reference';
  IF supplier.recipient_reference <> incoming.recipient_reference THEN
    RAISE EXCEPTION 'supplier recipient conflict' USING ERRCODE='23505';
  END IF;
  incoming.evidence_id := previous.evidence_id;
  IF raw_paste IS NOT NULL THEN
    INSERT INTO sewrelay.quotation_evidence(owner_id,order_id,quotation_id,source_date,raw_text)
      VALUES(requested_owner,requested_order,quote_id,incoming.source_date,raw_paste) RETURNING id INTO incoming.evidence_id;
  ELSIF previous.evidence_id IS NOT NULL AND previous.source_date IS DISTINCT FROM incoming.source_date THEN
    RAISE EXCEPTION 'changing evidence date requires a new paste' USING ERRCODE='22023';
  END IF;
  INSERT INTO sewrelay.quote_revisions VALUES (requested_owner,quote_id,requested_order,previous.revision+1,
    expected_order_revision,supplier.id,incoming.recipient_reference,incoming.currency,incoming.decimals,
    incoming.materials,incoming.labor,incoming.availability,incoming.delivery_deadline,incoming.source_date,
    incoming.valid_from,incoming.expires_at,incoming.source_evidence,incoming.unresolved_fields,incoming.evidence_id,
    edit_key,edit_fingerprint);
  RETURN previous.revision+1;
END $$;

DO $$
DECLARE previous_fk name;
BEGIN
  SELECT conname INTO STRICT previous_fk FROM pg_constraint
    WHERE conrelid='sewrelay.approvals'::regclass AND confrelid='sewrelay.quotations'::regclass;
  EXECUTE format('ALTER TABLE sewrelay.approvals DROP CONSTRAINT %I',previous_fk);
END $$;
ALTER TABLE sewrelay.approvals ADD COLUMN quote_revision integer NOT NULL DEFAULT 1,
  ADD FOREIGN KEY (owner_id,quotation_id,quote_revision,order_id,order_revision,currency,decimals,quote_expires_at)
    REFERENCES sewrelay.quote_revisions(owner_id,id,revision,order_id,order_revision,currency,decimals,expires_at);

-- A revision gate only. Financial execution remains disabled.
CREATE VIEW sewrelay.current_revision_approvals AS
  SELECT a.owner_id,a.id FROM sewrelay.approvals a
  JOIN sewrelay.orders o ON (o.owner_id,o.id,o.revision)=(a.owner_id,a.order_id,a.order_revision)
  WHERE NOT EXISTS (SELECT FROM sewrelay.quote_revisions q
    WHERE q.owner_id=a.owner_id AND q.id=a.quotation_id AND q.revision>a.quote_revision);

CREATE TRIGGER order_revisions_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.order_revisions
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
CREATE TRIGGER quote_revisions_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.quote_revisions
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
CREATE TRIGGER quote_evidence_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.quotation_evidence
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
GRANT SELECT ON sewrelay.order_revisions,sewrelay.quote_revisions,sewrelay.quotation_evidence,
  sewrelay.current_revision_approvals TO sewrelay_app;
REVOKE ALL ON FUNCTION sewrelay.snapshot_order(),sewrelay.snapshot_quote(),sewrelay.hash_quote_evidence(),
  sewrelay.revise_order(uuid,uuid,integer,integer,jsonb,uuid,text),
  sewrelay.revise_quote(uuid,uuid,integer,integer,uuid,integer,jsonb,text,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sewrelay.revise_order(uuid,uuid,integer,integer,jsonb,uuid,text),
  sewrelay.revise_quote(uuid,uuid,integer,integer,uuid,integer,jsonb,text,uuid,text) TO sewrelay_app;
COMMIT;
