BEGIN;
ALTER TABLE sewrelay.extraction_consents
  DROP CONSTRAINT extraction_consents_version_choice_check,
  DROP COLUMN provider,
  ADD COLUMN provider text GENERATED ALWAYS AS (
    CASE choice WHEN 'anthropic_live' THEN 'anthropic' WHEN 'groq_live' THEN 'groq' WHEN 'openai_live' THEN 'openai' END
  ) STORED,
  ADD CONSTRAINT extraction_consents_version_choice_check CHECK (
    (version='extraction-consent/v1' AND choice IN ('local_fixture','manual_entry')) OR
    (version='anthropic-consent/v1' AND choice='anthropic_live') OR
    (version='groq-consent/v1' AND choice='groq_live') OR
    (version='openai-consent/v1' AND choice='openai_live')
  );

ALTER TABLE sewrelay.extraction_input_evidence DROP CONSTRAINT extraction_input_evidence_fixture_id_check;
ALTER TABLE sewrelay.extraction_input_evidence ADD CHECK (
  fixture_id ~ '^synthetic-[a-z0-9-]{1,80}$' OR fixture_id IN ('anthropic-live','groq-live','openai-live')
);
ALTER TABLE sewrelay.extraction_raw_run_evidence DROP CONSTRAINT extraction_raw_run_evidence_provider_model_check;
ALTER TABLE sewrelay.extraction_raw_run_evidence ADD CONSTRAINT extraction_raw_run_evidence_provider_model_check CHECK (
  (provider='sewrelay-recorded-fixtures' AND model='none') OR
  (provider='anthropic' AND model='claude-haiku-4-5-20251001') OR
  (provider='groq' AND model='openai/gpt-oss-120b') OR
  (provider='openai' AND model='gpt-5-nano-2025-08-07')
);

ALTER TABLE sewrelay.ai_call_reservations
  ADD COLUMN provider text NOT NULL DEFAULT 'legacy' CHECK (provider IN ('legacy','openai')),
  ADD COLUMN reserved_microusd integer GENERATED ALWAYS AS (
    CASE WHEN provider='openai' THEN 21639 ELSE 205120 END
  ) STORED,
  ADD CHECK (settled_microusd <= reserved_microusd);

CREATE FUNCTION sewrelay.reserve_openai_call(daily_cap integer, binding text, attempt_number integer) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, sewrelay
AS $$
DECLARE
  budget_day date;
  new_id uuid;
  spent bigint;
  openai_spent bigint;
  calls bigint;
BEGIN
  IF daily_cap IS NULL OR daily_cap NOT BETWEEN 1 AND 70 THEN RETURN NULL; END IF;
  PERFORM singleton FROM sewrelay.ai_budget_lock WHERE singleton FOR UPDATE;
  budget_day := (clock_timestamp() AT TIME ZONE 'UTC')::date;
  SELECT coalesce(sum(coalesce(settled_microusd,reserved_microusd)),0),
         coalesce(sum(coalesce(settled_microusd,reserved_microusd)) FILTER (WHERE provider='openai'),0),
         count(*) FILTER (WHERE utc_day=budget_day)
    INTO spent,openai_spent,calls FROM sewrelay.ai_call_reservations;
  IF spent+21639>5000000 OR openai_spent+21639>2000000 OR calls>=daily_cap THEN RETURN NULL; END IF;
  -- This implementation authorizes synthetic evaluation only. Bound worst-case exposure below the review gate.
  IF openai_spent+21639>490000 THEN RETURN NULL; END IF;
  INSERT INTO sewrelay.ai_call_reservations(utc_day,run_key,attempt,provider) VALUES (budget_day,binding,attempt_number,'openai')
    ON CONFLICT (run_key,attempt) DO NOTHING RETURNING id INTO new_id;
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION sewrelay.reserve_ai_call(daily_cap integer, binding text, attempt_number integer) RETURNS uuid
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
  SELECT coalesce(sum(coalesce(settled_microusd,reserved_microusd)),0),
         count(*) FILTER (WHERE utc_day=budget_day)
    INTO spent,calls FROM sewrelay.ai_call_reservations;
  IF spent+205120>5000000 OR calls>=daily_cap THEN RETURN NULL; END IF;
  INSERT INTO sewrelay.ai_call_reservations(utc_day,run_key,attempt) VALUES (budget_day,binding,attempt_number)
    ON CONFLICT (run_key,attempt) DO NOTHING RETURNING id INTO new_id;
  RETURN new_id;
END $$;

CREATE OR REPLACE FUNCTION sewrelay.settle_ai_call(reservation uuid, cost integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, sewrelay
AS $$
BEGIN
  UPDATE sewrelay.ai_call_reservations SET settled_microusd=cost
    WHERE id=reservation AND settled_microusd IS NULL AND cost BETWEEN 0 AND reserved_microusd;
END $$;

REVOKE ALL ON FUNCTION sewrelay.reserve_openai_call(integer,text,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sewrelay.reserve_openai_call(integer,text,integer) TO sewrelay_app;
COMMIT;
