BEGIN;

ALTER TABLE sewrelay.extraction_raw_run_evidence DROP CONSTRAINT extraction_raw_run_evidence_provider_model_check;
ALTER TABLE sewrelay.extraction_raw_run_evidence ADD CONSTRAINT extraction_raw_run_evidence_provider_model_check CHECK (
  (provider='sewrelay-recorded-fixtures' AND model='none') OR
  (provider='anthropic' AND model='claude-haiku-4-5-20251001') OR
  (provider='groq' AND model='openai/gpt-oss-120b') OR
  (provider='openai' AND model IN ('gpt-5-nano-2025-08-07','gpt-6-luna'))
);

ALTER TABLE sewrelay.ai_call_reservations
  DROP CONSTRAINT ai_call_reservations_settled_microusd_check,
  DROP COLUMN reserved_microusd,
  ADD COLUMN openai_luna boolean NOT NULL DEFAULT false CHECK (NOT openai_luna OR provider='openai');

-- Reserve the full 1.05M input context plus the 4096-token completion cap,
-- at long-context rates with all input counted as cache writes and a 10% regional premium.
ALTER TABLE sewrelay.ai_call_reservations
  ADD COLUMN reserved_microusd integer GENERATED ALWAYS AS (
    CASE WHEN openai_luna THEN 292130 WHEN provider='openai' THEN 21639 ELSE 205120 END
  ) STORED,
  ADD CHECK (settled_microusd BETWEEN 0 AND reserved_microusd);

CREATE OR REPLACE FUNCTION sewrelay.reserve_openai_call(daily_cap integer, binding text, attempt_number integer) RETURNS uuid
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
  IF spent+292130>5000000 OR openai_spent+292130>2000000 OR calls>=daily_cap THEN RETURN NULL; END IF;
  -- This implementation authorizes synthetic evaluation only. Bound worst-case exposure below the review gate.
  IF openai_spent+292130>490000 THEN RETURN NULL; END IF;
  INSERT INTO sewrelay.ai_call_reservations(utc_day,run_key,attempt,provider,openai_luna) VALUES (budget_day,binding,attempt_number,'openai',true)
    ON CONFLICT (run_key,attempt) DO NOTHING RETURNING id INTO new_id;
  RETURN new_id;
END $$;

COMMIT;
