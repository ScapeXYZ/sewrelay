BEGIN;

-- Historical attempt backfill.
INSERT INTO sewrelay.extraction_raw_attempts
  (owner_id,run_id,evidence_id,prompt_hash,attempt_count,provider,model,attempt_number,outcome,error_code,sanitized_output,recorded_at)
SELECT e.owner_id,e.run_id,r.evidence_id,e.prompt_hash,e.attempt_count,e.provider,e.model,a.position::integer,
  a.entry->>'outcome',NULLIF(a.entry->>'outcome','accepted'),a.entry->>'output',(a.entry->>'recordedAt')::timestamptz
FROM sewrelay.extraction_raw_run_evidence e
JOIN sewrelay.extraction_raw_runs r ON (r.owner_id,r.id)=(e.owner_id,e.run_id)
CROSS JOIN LATERAL jsonb_array_elements(e.attempt_log) WITH ORDINALITY a(entry,position)
WHERE a.entry->>'number'=a.position::text
ON CONFLICT (owner_id,run_id,attempt_number) DO NOTHING;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM sewrelay.extraction_raw_run_evidence e
    WHERE e.attempt_count<>(SELECT count(*) FROM sewrelay.extraction_raw_attempts a
       WHERE (a.owner_id,a.run_id)=(e.owner_id,e.run_id))
    OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(e.attempt_log) WITH ORDINALITY j(entry,position)
      LEFT JOIN sewrelay.extraction_raw_attempts a
        ON (a.owner_id,a.run_id,a.attempt_number)=(e.owner_id,e.run_id,j.position)
      WHERE a.attempt_number IS NULL OR j.entry->>'number' IS DISTINCT FROM j.position::text
        OR a.outcome IS DISTINCT FROM j.entry->>'outcome' OR a.sanitized_output IS DISTINCT FROM j.entry->>'output'
        OR a.recorded_at IS DISTINCT FROM (j.entry->>'recordedAt')::timestamptz
    )
  ) THEN RAISE EXCEPTION 'Persisted extraction attempts do not match recorded evidence'; END IF;
END $$;
-- End historical attempt backfill.

ALTER TABLE sewrelay.extraction_raw_grounding
  ADD COLUMN claim_index integer NOT NULL DEFAULT 0 CHECK (claim_index>=0),
  ADD COLUMN claim_outcome text,
  ADD COLUMN reason_code text,
  ADD COLUMN claim_text text,
  DROP CONSTRAINT extraction_raw_grounding_pkey,
  ADD PRIMARY KEY (owner_id,run_id,attempt_number,field,claim_index),
  ADD CONSTRAINT extraction_claim_reason CHECK (
    (claim_index=0 AND claim_outcome IS NULL AND reason_code IS NULL AND claim_text IS NULL) OR
    (claim_index>0 AND claim_outcome IS NOT NULL AND reason_code IS NOT NULL AND
      ((outcome='accepted' AND claim_outcome='accepted' AND reason_code='exact_source_match' AND claim_text IS NULL) OR
       (outcome='masked' AND claim_outcome='rejected_masked' AND reason_code='masked_source') OR
       (outcome='rejected' AND claim_outcome='ungrounded' AND reason_code IN
         ('schema_invalid','missing_field','contradictory_field','ungrounded_value','unsupported_value','mixed_currency','unrecognized_field')) OR
       (outcome='rejected' AND claim_outcome='possible_injection' AND reason_code='possible_injection'))));
COMMIT;
