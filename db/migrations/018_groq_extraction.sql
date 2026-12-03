BEGIN;

ALTER TABLE sewrelay.extraction_consents DROP CONSTRAINT extraction_consents_check;
ALTER TABLE sewrelay.extraction_consents
  ADD COLUMN provider text GENERATED ALWAYS AS (
    CASE choice WHEN 'anthropic_live' THEN 'anthropic' WHEN 'groq_live' THEN 'groq' END
  ) STORED,
  ADD CONSTRAINT extraction_consents_version_choice_check CHECK (
    (version='extraction-consent/v1' AND choice IN ('local_fixture','manual_entry')) OR
    (version='anthropic-consent/v1' AND choice='anthropic_live') OR
    (version='groq-consent/v1' AND choice='groq_live')
  );

ALTER TABLE sewrelay.extraction_input_evidence DROP CONSTRAINT extraction_input_evidence_fixture_id_check;
ALTER TABLE sewrelay.extraction_input_evidence ADD CHECK (
  fixture_id ~ '^synthetic-[a-z0-9-]{1,80}$' OR fixture_id IN ('anthropic-live','groq-live')
);

ALTER TABLE sewrelay.extraction_raw_run_evidence DROP CONSTRAINT extraction_raw_run_evidence_check4;
ALTER TABLE sewrelay.extraction_raw_run_evidence ADD CONSTRAINT extraction_raw_run_evidence_provider_model_check CHECK (
  (provider='sewrelay-recorded-fixtures' AND model='none') OR
  (provider='anthropic' AND model='claude-haiku-4-5-20251001') OR
  (provider='groq' AND model='openai/gpt-oss-120b')
);

COMMIT;
