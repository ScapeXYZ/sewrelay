BEGIN;

ALTER TABLE sewrelay.orders
  ADD COLUMN reference text CHECK (length(reference) BETWEEN 1 AND 128),
  ADD COLUMN specification jsonb CHECK (jsonb_typeof(specification) = 'array' AND jsonb_array_length(specification) BETWEEN 1 AND 1000),
  ADD COLUMN delivery_deadline timestamptz,
  ADD COLUMN source_evidence text CHECK (length(source_evidence) BETWEEN 1 AND 128),
  ADD COLUMN unresolved_fields text[],
  ADD COLUMN intake_key uuid,
  ADD COLUMN intake_fingerprint text CHECK (intake_fingerprint ~ '^[0-9a-f]{64}$'),
  ADD UNIQUE (owner_id, reference),
  ADD UNIQUE (owner_id, intake_key),
  ADD CHECK (num_nonnulls(reference, specification, delivery_deadline, source_evidence,
    unresolved_fields, intake_key, intake_fingerprint) IN (0, 7));
GRANT INSERT (reference, specification, delivery_deadline, source_evidence,
  unresolved_fields, intake_key, intake_fingerprint) ON sewrelay.orders TO sewrelay_app;

ALTER TABLE sewrelay.suppliers
  ADD COLUMN reference text CHECK (length(reference) BETWEEN 1 AND 128),
  ADD UNIQUE (owner_id, reference);

ALTER TABLE sewrelay.quotations
  ADD COLUMN reference text CHECK (length(reference) BETWEEN 1 AND 128),
  ADD COLUMN recipient_reference text CHECK (length(recipient_reference) BETWEEN 1 AND 128),
  ADD COLUMN availability text CHECK (availability IN ('available', 'unavailable', 'unknown')),
  ADD COLUMN delivery_deadline timestamptz,
  ADD COLUMN source_date date,
  ADD COLUMN source_evidence text CHECK (length(source_evidence) BETWEEN 1 AND 128),
  ADD COLUMN source_text text CHECK (length(source_text) BETWEEN 1 AND 8000),
  ADD COLUMN unresolved_fields text[],
  ADD COLUMN entry_key uuid,
  ADD COLUMN entry_fingerprint text CHECK (entry_fingerprint ~ '^[0-9a-f]{64}$'),
  ADD UNIQUE (owner_id, reference),
  ADD UNIQUE (owner_id, entry_key),
  ADD CHECK (num_nonnulls(reference, recipient_reference, availability, delivery_deadline,
    source_date, source_evidence, unresolved_fields, entry_key, entry_fingerprint) IN (0, 9)),
  ADD CHECK (source_date <= (valid_from AT TIME ZONE 'UTC')::date AND delivery_deadline >= valid_from);

CREATE FUNCTION sewrelay.confirm_intake(requested_owner uuid, requested_order uuid,
  requested_revision integer, expected_version integer, request_key uuid)
RETURNS sewrelay.events
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  draft sewrelay.orders;
BEGIN
  SELECT * INTO draft FROM sewrelay.orders
    WHERE owner_id = requested_owner AND id = requested_order FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'order not found' USING ERRCODE = 'P0002';
  END IF;
  IF draft.revision <> requested_revision THEN
    RAISE EXCEPTION 'stale order revision' USING ERRCODE = '40001';
  END IF;
  IF draft.reference IS NULL OR cardinality(draft.unresolved_fields) <> 0 OR
     (draft.state = 'intake' AND draft.delivery_deadline <= statement_timestamp()) THEN
    RAISE EXCEPTION 'order specification needs review' USING ERRCODE = '55000';
  END IF;
  IF draft.state <> 'intake' AND NOT EXISTS (
    SELECT FROM sewrelay.events WHERE owner_id = requested_owner AND order_id = requested_order
      AND previous_state = 'intake' AND next_state = 'sourcing'
      AND idempotency_key = request_key::text AND state_version - 1 = expected_version
  ) THEN
    RAISE EXCEPTION 'order is no longer in intake' USING ERRCODE = '40001';
  END IF;
  RETURN sewrelay.transition_order(requested_owner, requested_order, expected_version, 'sourcing', request_key::text);
END $$;
REVOKE ALL ON FUNCTION sewrelay.confirm_intake(uuid, uuid, integer, integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sewrelay.confirm_intake(uuid, uuid, integer, integer, uuid) TO sewrelay_app;

CREATE FUNCTION sewrelay.record_manual_quote(
  requested_owner uuid, requested_order uuid, requested_revision integer, expected_version integer,
  supplier_ref text, quote_ref text, recipient_ref text, quote_currency sewrelay.currency,
  quote_decimals sewrelay.asset_decimals, materials_amount sewrelay.atomic_amount,
  labor_amount sewrelay.atomic_amount, quote_availability text, quote_delivery timestamptz,
  quoted_on date, quote_start timestamptz, quote_end timestamptz,
  evidence_ref text, forwarded_text text, unresolved text[], request_key uuid, fingerprint text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  draft sewrelay.orders;
  saved sewrelay.quotations;
  supplier sewrelay.suppliers;
  quote_id uuid;
BEGIN
  SELECT * INTO draft FROM sewrelay.orders
    WHERE owner_id = requested_owner AND id = requested_order FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'order not found' USING ERRCODE = 'P0002';
  END IF;
  IF draft.revision <> requested_revision THEN
    RAISE EXCEPTION 'stale order revision' USING ERRCODE = '40001';
  END IF;
  SELECT * INTO saved FROM sewrelay.quotations
    WHERE owner_id = requested_owner AND entry_key = request_key;
  IF FOUND THEN
    IF saved.entry_fingerprint IS DISTINCT FROM fingerprint OR saved.order_id <> requested_order THEN
      RAISE EXCEPTION 'idempotency conflict' USING ERRCODE = '23505';
    END IF;
    RETURN saved.id;
  END IF;
  IF draft.state_version <> expected_version OR draft.state <> 'sourcing' OR draft.reference IS NULL THEN
    RAISE EXCEPTION 'order is no longer in the expected sourcing state' USING ERRCODE = '40001';
  END IF;
  IF quote_end <= statement_timestamp() THEN
    RAISE EXCEPTION 'quotation has expired' USING ERRCODE = '22023';
  END IF;
  IF supplier_ref IS NULL OR quote_ref IS NULL OR request_key IS NULL OR fingerprint IS NULL THEN
    RAISE EXCEPTION 'missing manual quotation fields' USING ERRCODE = '22023';
  END IF;
  INSERT INTO sewrelay.suppliers(owner_id, reference, recipient_reference)
    VALUES (requested_owner, supplier_ref, recipient_ref)
    ON CONFLICT (owner_id, reference) DO NOTHING;
  SELECT * INTO STRICT supplier FROM sewrelay.suppliers
    WHERE owner_id = requested_owner AND reference = supplier_ref;
  IF supplier.recipient_reference <> recipient_ref THEN
    RAISE EXCEPTION 'supplier recipient conflict' USING ERRCODE = '23505';
  END IF;
  INSERT INTO sewrelay.quotations(owner_id, order_id, order_revision, supplier_id, reference,
    recipient_reference, currency, decimals, materials, labor, availability, delivery_deadline,
    source_date, valid_from, expires_at, source_evidence, source_text, unresolved_fields, entry_key, entry_fingerprint)
    VALUES (requested_owner, requested_order, requested_revision, supplier.id, quote_ref,
      recipient_ref, quote_currency, quote_decimals, materials_amount, labor_amount, quote_availability,
      quote_delivery, quoted_on, quote_start, quote_end, evidence_ref, forwarded_text, unresolved, request_key, fingerprint)
    RETURNING id INTO quote_id;
  RETURN quote_id;
END $$;
REVOKE ALL ON FUNCTION sewrelay.record_manual_quote(uuid, uuid, integer, integer, text, text, text,
  sewrelay.currency, sewrelay.asset_decimals, sewrelay.atomic_amount, sewrelay.atomic_amount, text, timestamptz,
  date, timestamptz, timestamptz, text, text, text[], uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sewrelay.record_manual_quote(uuid, uuid, integer, integer, text, text, text,
  sewrelay.currency, sewrelay.asset_decimals, sewrelay.atomic_amount, sewrelay.atomic_amount, text, timestamptz,
  date, timestamptz, timestamptz, text, text, text[], uuid, text) TO sewrelay_app;
COMMIT;
