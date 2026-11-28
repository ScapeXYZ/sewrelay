BEGIN;

CREATE TABLE sewrelay.order_transitions (
  previous_state sewrelay.order_state NOT NULL,
  next_state sewrelay.order_state NOT NULL,
  enabled boolean NOT NULL,
  PRIMARY KEY (previous_state, next_state)
);
INSERT INTO sewrelay.order_transitions VALUES
  ('intake', 'sourcing', true),
  ('intake', 'failed', true),
  ('sourcing', 'proposed_plan', true),
  ('sourcing', 'failed', true),
  ('proposed_plan', 'sourcing', true),
  ('proposed_plan', 'awaiting_approval', true),
  ('proposed_plan', 'failed', true),
  ('awaiting_approval', 'proposed_plan', true),
  ('awaiting_approval', 'failed', true),
  ('awaiting_approval', 'settlement_pending', false),
  ('settlement_pending', 'settlement_confirmed', false),
  ('settlement_pending', 'reconciliation', true),
  ('settlement_pending', 'failed', true),
  ('settlement_confirmed', 'supplier_acceptance', true),
  ('settlement_confirmed', 'reconciliation', true),
  ('supplier_acceptance', 'reconciliation', true),
  ('failed', 'reconciliation', true),
  ('reconciliation', 'failed', true),
  ('reconciliation', 'settlement_confirmed', false);
REVOKE ALL ON sewrelay.order_transitions FROM PUBLIC, sewrelay_app;

CREATE FUNCTION sewrelay.transition_order(
  requested_owner uuid, requested_order uuid, expected_version integer,
  target sewrelay.order_state, request_key text
) RETURNS sewrelay.events
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog AS $$
DECLARE
  current_order sewrelay.orders;
  event_row sewrelay.events;
BEGIN
  IF expected_version IS NULL OR expected_version < 0 OR target IS NULL OR
     request_key IS NULL OR length(request_key) NOT BETWEEN 1 AND 128 THEN
    RAISE EXCEPTION 'invalid transition request' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO current_order FROM sewrelay.orders
   WHERE owner_id = requested_owner AND id = requested_order FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'order not found' USING ERRCODE = 'P0002';
  END IF;

  -- Financial state writes are disabled independently of browser input or environment.
  IF target IN ('settlement_pending', 'settlement_confirmed') THEN
    RAISE EXCEPTION 'financial states disabled' USING ERRCODE = '55000';
  END IF;

  SELECT * INTO event_row FROM sewrelay.events
   WHERE owner_id = requested_owner AND idempotency_key = request_key;
  IF FOUND THEN
    IF event_row.order_id <> requested_order OR event_row.next_state <> target OR
       event_row.state_version - 1 <> expected_version THEN
      RAISE EXCEPTION 'idempotency conflict' USING ERRCODE = '23505';
    END IF;
    RETURN event_row;
  END IF;

  IF current_order.state_version <> expected_version THEN
    RAISE EXCEPTION 'state version conflict' USING ERRCODE = '40001';
  END IF;
  IF NOT EXISTS (SELECT FROM sewrelay.order_transitions
    WHERE previous_state = current_order.state AND next_state = target AND enabled) THEN
    RAISE EXCEPTION 'transition forbidden' USING ERRCODE = '55000';
  END IF;

  UPDATE sewrelay.orders SET state = target, state_version = state_version + 1
   WHERE owner_id = requested_owner AND id = requested_order;
  INSERT INTO sewrelay.events (owner_id, order_id, state_version, previous_state, next_state, idempotency_key)
    VALUES (requested_owner, requested_order, expected_version + 1, current_order.state, target, request_key)
    RETURNING * INTO event_row;
  RETURN event_row;
END $$;
REVOKE ALL ON FUNCTION sewrelay.transition_order(uuid, uuid, integer, sewrelay.order_state, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sewrelay.transition_order(uuid, uuid, integer, sewrelay.order_state, text) TO sewrelay_app;
COMMIT;
