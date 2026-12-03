BEGIN;

CREATE TABLE sewrelay.judge_account (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  email text NOT NULL UNIQUE CHECK (email = lower(email) AND length(email) BETWEEN 1 AND 254),
  password_salt bytea NOT NULL CHECK (octet_length(password_salt) = 16),
  password_hash bytea NOT NULL CHECK (octet_length(password_hash) = 64)
);

CREATE TABLE sewrelay.judge_sessions (
  token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash) = 32),
  account boolean NOT NULL DEFAULT true REFERENCES sewrelay.judge_account(singleton) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE sewrelay.judge_examples (
  slug text PRIMARY KEY CHECK (slug ~ '^[a-z0-9-]{1,64}$'),
  title text NOT NULL,
  request text NOT NULL,
  budget text NOT NULL,
  quotes jsonb NOT NULL CHECK (jsonb_typeof(quotes) = 'array' AND jsonb_array_length(quotes) >= 2),
  decision text NOT NULL
);

CREATE TABLE sewrelay.judge_rate_limits (
  bucket text PRIMARY KEY CHECK (bucket IN ('login', 'access')),
  period_start timestamptz NOT NULL,
  attempts integer NOT NULL CHECK (attempts > 0)
);

CREATE FUNCTION sewrelay.take_judge_slot(bucket_name text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, sewrelay
AS $$
DECLARE
  period timestamptz;
  allowed integer;
  taken integer;
BEGIN
  CASE bucket_name
    WHEN 'login' THEN
      period := date_bin(interval '5 minutes', clock_timestamp(), timestamptz '2000-01-01 00:00:00+00');
      allowed := 12;
    WHEN 'access' THEN
      period := date_bin(interval '1 minute', clock_timestamp(), timestamptz '2000-01-01 00:00:00+00');
      allowed := 60;
    ELSE RETURN false;
  END CASE;
  INSERT INTO sewrelay.judge_rate_limits AS limits(bucket, period_start, attempts)
    VALUES (bucket_name, period, 1)
    ON CONFLICT (bucket) DO UPDATE SET
      period_start = greatest(limits.period_start, excluded.period_start),
      attempts = CASE WHEN limits.period_start < excluded.period_start THEN 1 ELSE limits.attempts + 1 END
    WHERE limits.period_start < excluded.period_start OR limits.attempts < allowed
    RETURNING attempts INTO taken;
  RETURN taken IS NOT NULL;
END $$;

GRANT SELECT ON sewrelay.judge_account, sewrelay.judge_examples TO sewrelay_app;
GRANT SELECT, INSERT, DELETE ON sewrelay.judge_sessions TO sewrelay_app;
REVOKE ALL ON FUNCTION sewrelay.take_judge_slot(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sewrelay.take_judge_slot(text) TO sewrelay_app;

COMMIT;
