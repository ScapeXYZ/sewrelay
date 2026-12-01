BEGIN;

ALTER TABLE sewrelay.extraction_consents
  DROP CONSTRAINT extraction_consents_choice_check,
  DROP CONSTRAINT extraction_consents_version_check;
ALTER TABLE sewrelay.extraction_consents ADD CHECK (
  (version='extraction-consent/v1' AND choice IN ('local_fixture','manual_entry')) OR
  (version='anthropic-consent/v1' AND choice='anthropic_live')
);

ALTER TABLE sewrelay.extraction_input_evidence DROP CONSTRAINT extraction_input_evidence_fixture_id_check;
ALTER TABLE sewrelay.extraction_input_evidence ADD CHECK (
  fixture_id ~ '^synthetic-[a-z0-9-]{1,80}$' OR fixture_id='anthropic-live'
);

ALTER TABLE sewrelay.extraction_raw_run_evidence
  DROP CONSTRAINT extraction_raw_run_evidence_provider_check,
  DROP CONSTRAINT extraction_raw_run_evidence_model_check;
ALTER TABLE sewrelay.extraction_raw_run_evidence ADD CHECK (
  (provider='sewrelay-recorded-fixtures' AND model='none') OR
  (provider='anthropic' AND model='claude-haiku-4-5-20251001')
);

ALTER TABLE sewrelay.extraction_raw_attempts DROP CONSTRAINT extraction_raw_attempts_outcome_check;
ALTER TABLE sewrelay.extraction_raw_attempts ADD CHECK (outcome IN ('accepted','invalid_json','schema_invalid',
  'missing_field','contradictory_field','ungrounded_value','unsupported_value','mixed_currency','provider_exhausted'));

CREATE TABLE sewrelay.ai_budget_lock (singleton boolean PRIMARY KEY CHECK (singleton));
INSERT INTO sewrelay.ai_budget_lock VALUES (true);
CREATE TABLE sewrelay.ai_call_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  utc_day date NOT NULL,
  run_key text NOT NULL CHECK (run_key ~ '^[a-f0-9]{64}$'),
  attempt integer NOT NULL CHECK (attempt BETWEEN 1 AND 2),
  UNIQUE (run_key,attempt),
  settled_microusd integer CHECK (settled_microusd BETWEEN 0 AND 205120)
);

CREATE FUNCTION sewrelay.reserve_ai_call(daily_cap integer, binding text, attempt_number integer) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, sewrelay
AS $$
DECLARE
  budget_day date;
  new_id uuid;
  spent bigint;
  calls bigint;
BEGIN
  IF daily_cap IS NULL OR daily_cap NOT BETWEEN 1 AND 70 THEN RETURN NULL; END IF;
  PERFORM singleton FROM sewrelay.ai_budget_lock WHERE singleton FOR UPDATE;
  budget_day := (clock_timestamp() AT TIME ZONE 'UTC')::date;
  SELECT coalesce(sum(coalesce(settled_microusd,205120)),0),
         count(*) FILTER (WHERE utc_day=budget_day)
    INTO spent,calls FROM sewrelay.ai_call_reservations;
  IF spent+205120>5000000 OR calls>=daily_cap THEN RETURN NULL; END IF;
  INSERT INTO sewrelay.ai_call_reservations(utc_day,run_key,attempt) VALUES (budget_day,binding,attempt_number)
    ON CONFLICT (run_key,attempt) DO NOTHING RETURNING id INTO new_id;
  RETURN new_id;
END $$;

CREATE FUNCTION sewrelay.settle_ai_call(reservation uuid, cost integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, sewrelay
AS $$
BEGIN
  UPDATE sewrelay.ai_call_reservations SET settled_microusd=cost
    WHERE id=reservation AND settled_microusd IS NULL AND cost BETWEEN 0 AND 205120;
END $$;

REVOKE ALL ON FUNCTION sewrelay.reserve_ai_call(integer,text,integer), sewrelay.settle_ai_call(uuid,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sewrelay.reserve_ai_call(integer,text,integer), sewrelay.settle_ai_call(uuid,integer) TO sewrelay_app;
COMMIT;
