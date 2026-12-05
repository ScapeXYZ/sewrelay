BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='sewrelay_settlement_fixture') THEN
    CREATE ROLE sewrelay_settlement_fixture NOLOGIN;
  END IF;
END $$;

CREATE TABLE sewrelay.settlement_obligations (
  owner_id uuid NOT NULL, order_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'supplier_principal' CHECK (kind='supplier_principal'),
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (owner_id,order_id,id), UNIQUE (owner_id,order_id,kind),
  FOREIGN KEY (owner_id,order_id) REFERENCES sewrelay.orders(owner_id,id)
);

CREATE TABLE sewrelay.settlement_evidence (
  owner_id uuid NOT NULL, order_id uuid NOT NULL, obligation_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('conversion','transfer')),
  mode text NOT NULL DEFAULT 'synthetic' CHECK (mode='synthetic'),
  chain_id integer NOT NULL DEFAULT 42220 CHECK (chain_id=42220),
  transaction_hash text NOT NULL CHECK (transaction_hash ~ '^0x[0-9a-f]{64}$'),
  block_hash text NOT NULL CHECK (block_hash ~ '^0x[0-9a-f]{64}$'),
  block_height numeric CHECK (block_height>=0 AND scale(block_height)=0 AND block_height<1e20),
  log_index numeric CHECK (log_index>=0 AND scale(log_index)=0 AND log_index<1e20),
  wallet text NOT NULL CHECK (wallet ~ '^0x[0-9a-f]{40}$'),
  amount_atomic sewrelay.atomic_amount NOT NULL CHECK (amount_atomic>0),
  conversion_input_atomic sewrelay.atomic_amount,
  funding_limit sewrelay.atomic_amount,
  session_limit sewrelay.atomic_amount,
  session_reference text,
  session_expires_at timestamptz,
  fee_wei sewrelay.atomic_amount CHECK (fee_wei<=50000000000000000),
  digest text NOT NULL UNIQUE CHECK (digest ~ '^[0-9a-f]{64}$'),
  observed_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (owner_id,order_id,obligation_id,id),
  UNIQUE (owner_id,order_id,obligation_id,id,kind),
  UNIQUE (owner_id,order_id,obligation_id,id,kind,transaction_hash),
  FOREIGN KEY (owner_id,order_id,obligation_id) REFERENCES sewrelay.settlement_obligations(owner_id,order_id,id),
  CHECK ((kind='conversion' AND num_nonnulls(conversion_input_atomic,funding_limit,session_limit,session_reference,session_expires_at)=5
    AND conversion_input_atomic>0 AND funding_limit>0 AND session_limit>0 AND length(session_reference) BETWEEN 1 AND 128
    AND fee_wei IS NULL AND log_index IS NULL)
    OR (kind='transfer' AND num_nonnulls(conversion_input_atomic,funding_limit,session_limit,session_reference,session_expires_at)=0
    AND fee_wei IS NOT NULL AND log_index IS NOT NULL AND block_height IS NOT NULL))
);
CREATE UNIQUE INDEX settlement_conversion_identity ON sewrelay.settlement_evidence(chain_id,transaction_hash)
  WHERE kind='conversion';
CREATE UNIQUE INDEX settlement_transfer_identity ON sewrelay.settlement_evidence(chain_id,transaction_hash,log_index)
  WHERE kind='transfer';

ALTER TABLE sewrelay.approvals ADD UNIQUE (owner_id,order_id,id);

CREATE TABLE sewrelay.settlement_authorizations (
  owner_id uuid NOT NULL, order_id uuid NOT NULL, obligation_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(), payment_approval_id uuid NOT NULL,
  order_revision integer NOT NULL, quote_id uuid NOT NULL, quote_revision integer NOT NULL,
  supplier_id uuid NOT NULL, recipient_revision integer NOT NULL, policy_version integer NOT NULL,
  conversion_id uuid NOT NULL, conversion_kind text GENERATED ALWAYS AS ('conversion'::text) STORED,
  digest text NOT NULL CHECK (digest ~ '^[0-9a-f]{64}$'),
  tx_digest text NOT NULL CHECK (tx_digest ~ '^[0-9a-f]{64}$'),
  amount_atomic sewrelay.atomic_amount NOT NULL CHECK (amount_atomic>0),
  wallet text NOT NULL CHECK (wallet ~ '^0x[0-9a-f]{40}$'),
  nonce numeric NOT NULL CHECK (scale(nonce)=0 AND nonce>=0 AND nonce<18446744073709551615),
  maximum_fee_wei sewrelay.atomic_amount NOT NULL CHECK (maximum_fee_wei BETWEEN 1 AND 50000000000000000),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (owner_id,order_id,obligation_id,id),
  UNIQUE (owner_id,digest),
  UNIQUE (owner_id,order_id,obligation_id,id,conversion_id,wallet,nonce),
  FOREIGN KEY (owner_id,order_id,obligation_id) REFERENCES sewrelay.settlement_obligations(owner_id,order_id,id),
  FOREIGN KEY (owner_id,order_id,payment_approval_id) REFERENCES sewrelay.approvals(owner_id,order_id,id),
  FOREIGN KEY (owner_id,order_id,quote_id,quote_revision,order_revision)
    REFERENCES sewrelay.quote_revisions(owner_id,order_id,id,revision,order_revision),
  FOREIGN KEY (owner_id,order_id,policy_version,order_revision)
    REFERENCES sewrelay.sourcing_policies(owner_id,order_id,version,order_revision),
  FOREIGN KEY (owner_id,supplier_id,recipient_revision) REFERENCES sewrelay.recipient_revisions(owner_id,supplier_id,revision),
  FOREIGN KEY (owner_id,order_id,obligation_id,conversion_id,conversion_kind)
    REFERENCES sewrelay.settlement_evidence(owner_id,order_id,obligation_id,id,kind)
);

CREATE TABLE sewrelay.settlement_revocations (
  owner_id uuid NOT NULL, order_id uuid NOT NULL, obligation_id uuid NOT NULL, authorization_id uuid NOT NULL,
  revoked_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (owner_id,order_id,obligation_id,authorization_id),
  FOREIGN KEY (owner_id,order_id,obligation_id,authorization_id)
    REFERENCES sewrelay.settlement_authorizations(owner_id,order_id,obligation_id,id)
);

CREATE FUNCTION sewrelay.lock_synthetic_settlement_revocation() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(220922);
  RETURN NEW;
END $$;
CREATE TRIGGER serialize_settlement_revocations BEFORE INSERT ON sewrelay.settlement_revocations
  FOR EACH ROW EXECUTE FUNCTION sewrelay.lock_synthetic_settlement_revocation();
REVOKE ALL ON FUNCTION sewrelay.lock_synthetic_settlement_revocation() FROM PUBLIC;

CREATE TABLE sewrelay.settlement_attempts (
  owner_id uuid NOT NULL, order_id uuid NOT NULL, obligation_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(), authorization_id uuid NOT NULL, request_key uuid NOT NULL,
  conversion_id uuid NOT NULL, wallet text NOT NULL, nonce numeric NOT NULL,
  created_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (owner_id,order_id,obligation_id,id),
  UNIQUE (owner_id,request_key), UNIQUE (owner_id,order_id,obligation_id),
  UNIQUE (wallet,nonce), UNIQUE (owner_id,order_id,obligation_id,conversion_id),
  FOREIGN KEY (owner_id,order_id,obligation_id,authorization_id,conversion_id,wallet,nonce)
    REFERENCES sewrelay.settlement_authorizations(owner_id,order_id,obligation_id,id,conversion_id,wallet,nonce)
);

CREATE TABLE sewrelay.settlement_attempt_events (
  owner_id uuid NOT NULL, order_id uuid NOT NULL, obligation_id uuid NOT NULL, attempt_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('recorded_hash','unknown','verified_synthetic')),
  transaction_hash text CHECK (transaction_hash ~ '^0x[0-9a-f]{64}$'),
  evidence_id uuid,
  evidence_kind text GENERATED ALWAYS AS ('transfer'::text) STORED,
  recorded_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  PRIMARY KEY (owner_id,order_id,obligation_id,attempt_id,kind),
  FOREIGN KEY (owner_id,order_id,obligation_id,attempt_id)
    REFERENCES sewrelay.settlement_attempts(owner_id,order_id,obligation_id,id),
  FOREIGN KEY (owner_id,order_id,obligation_id,evidence_id,evidence_kind,transaction_hash)
    REFERENCES sewrelay.settlement_evidence(owner_id,order_id,obligation_id,id,kind,transaction_hash),
  CHECK ((kind='unknown' AND evidence_id IS NULL) OR
    (kind='recorded_hash' AND transaction_hash IS NOT NULL AND evidence_id IS NULL) OR
    (kind='verified_synthetic' AND transaction_hash IS NOT NULL AND evidence_id IS NOT NULL))
);
CREATE UNIQUE INDEX settlement_recorded_hash_unique ON sewrelay.settlement_attempt_events(transaction_hash)
  WHERE kind='recorded_hash';

DO $$ DECLARE relation text; BEGIN
  FOREACH relation IN ARRAY ARRAY['obligations','authorizations','revocations','attempts','evidence','attempt_events'] LOOP
    EXECUTE format('CREATE TRIGGER immutable_settlement_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.%I
      FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change()', 'settlement_'||relation);
    EXECUTE format('REVOKE ALL ON sewrelay.%I FROM PUBLIC,sewrelay_app', 'settlement_'||relation);
  END LOOP;
END $$;

-- The reservation and event functions below are the only write surfaces
-- needed by the offline service. Fixture authority records are seeded by a
-- disposable database owner. The web role has no settlement write grants.
CREATE FUNCTION sewrelay.reserve_synthetic_settlement(requested_owner uuid, requested_order uuid,
  requested_authorization uuid, requested_digest text, requested_key uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  a sewrelay.settlement_authorizations;
  v sewrelay.settlement_evidence;
  existing uuid;
  used_funding numeric;
  used_session numeric;
BEGIN
  IF current_database()<>'sewrelay_foundation' OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet
    OR current_setting('transaction_isolation')<>'read committed' THEN
    RAISE EXCEPTION 'disposable settlement database required';
  END IF;
  -- Use one transaction lock so different obligations cannot double-reserve
  -- shared fixture funding. Existing revision writers lock orders and suppliers.
  PERFORM pg_advisory_xact_lock(220922);
  PERFORM FROM sewrelay.orders WHERE owner_id=requested_owner AND id=requested_order FOR UPDATE;
  SELECT * INTO STRICT a FROM sewrelay.settlement_authorizations WHERE owner_id=requested_owner AND order_id=requested_order
    AND id=requested_authorization AND digest=requested_digest;
  SELECT id INTO existing FROM sewrelay.settlement_attempts WHERE owner_id=requested_owner AND request_key=requested_key
    AND order_id=requested_order AND authorization_id=a.id;
  IF FOUND THEN RETURN existing; END IF;
  IF EXISTS (SELECT FROM sewrelay.settlement_attempts WHERE owner_id=requested_owner AND request_key=requested_key) THEN
    RAISE EXCEPTION 'settlement request conflict' USING ERRCODE='23505';
  END IF;
  PERFORM FROM sewrelay.suppliers WHERE owner_id=requested_owner AND id=a.supplier_id FOR UPDATE;
  SELECT * INTO STRICT v FROM sewrelay.settlement_evidence WHERE owner_id=a.owner_id AND order_id=a.order_id
    AND obligation_id=a.obligation_id AND id=a.conversion_id AND kind='conversion';
  IF a.expires_at<=clock_timestamp() OR v.session_expires_at<=clock_timestamp()
    OR v.wallet<>a.wallet OR v.amount_atomic<a.amount_atomic
    OR EXISTS (SELECT FROM sewrelay.settlement_revocations WHERE owner_id=a.owner_id AND order_id=a.order_id
      AND obligation_id=a.obligation_id AND authorization_id=a.id)
    OR NOT EXISTS (
      SELECT FROM sewrelay.orders o
      JOIN sewrelay.quote_revisions q ON (q.owner_id,q.order_id,q.id,q.revision)=(o.owner_id,o.id,a.quote_id,a.quote_revision)
      JOIN sewrelay.recipient_revisions r ON (r.owner_id,r.supplier_id,r.revision)=(o.owner_id,q.supplier_id,a.recipient_revision)
      JOIN sewrelay.approvals p ON (p.owner_id,p.id)=(o.owner_id,a.payment_approval_id)
      WHERE (o.owner_id,o.id,o.revision)=(a.owner_id,a.order_id,a.order_revision)
        AND q.supplier_id=a.supplier_id AND r.active AND q.currency='CNGN' AND q.decimals=6
        AND q.materials+q.labor=a.amount_atomic AND q.valid_from<=clock_timestamp() AND q.expires_at>clock_timestamp()
        AND (p.order_id,p.order_revision,p.quotation_id,p.quote_revision)=(a.order_id,a.order_revision,a.quote_id,a.quote_revision)
        AND p.policy_version=a.policy_version::text AND p.chain_id=42220 AND p.recipient=r.address
        AND p.payment_asset='0xf6829d7393dae24509eb1e52ee8e572e2e271a4f'
        AND p.fee_asset='0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e'
        AND p.fee_currency='USDT' AND p.fee_decimals=6 AND p.approved_amount=a.amount_atomic AND p.expires_at=a.expires_at
        AND q.revision=(SELECT max(revision) FROM sewrelay.quote_revisions WHERE owner_id=q.owner_id AND id=q.id)
        AND r.revision=(SELECT max(revision) FROM sewrelay.recipient_revisions WHERE owner_id=r.owner_id AND supplier_id=r.supplier_id)
        AND a.policy_version=(SELECT max(version) FROM sewrelay.sourcing_policies WHERE owner_id=o.owner_id AND order_id=o.id)
    ) THEN RAISE EXCEPTION 'stale, revoked or mismatched settlement authorization' USING ERRCODE='22023'; END IF;
  SELECT coalesce(sum(sa.amount_atomic),0),
    coalesce(sum(sa.amount_atomic) FILTER (WHERE e.session_reference=v.session_reference),0)
    INTO used_funding,used_session
  FROM sewrelay.settlement_attempts t
  JOIN sewrelay.settlement_authorizations sa ON (sa.owner_id,sa.order_id,sa.obligation_id,sa.id)=
    (t.owner_id,t.order_id,t.obligation_id,t.authorization_id)
  JOIN sewrelay.settlement_evidence e ON (e.owner_id,e.order_id,e.obligation_id,e.id)=
    (t.owner_id,t.order_id,t.obligation_id,t.conversion_id)
  WHERE t.wallet=a.wallet;
  IF used_funding+a.amount_atomic>v.funding_limit OR used_session+a.amount_atomic>v.session_limit THEN
    RAISE EXCEPTION 'synthetic funding or session reservation limit' USING ERRCODE='22023';
  END IF;
  INSERT INTO sewrelay.settlement_attempts(owner_id,order_id,obligation_id,authorization_id,request_key,conversion_id,wallet,nonce)
    VALUES (a.owner_id,a.order_id,a.obligation_id,a.id,requested_key,a.conversion_id,a.wallet,a.nonce) RETURNING id INTO existing;
  RETURN existing;
END $$;

-- Fixture write access cannot mint a funding observation. Attempt events
-- must follow the previously recorded hash and the bound transfer evidence.
CREATE FUNCTION sewrelay.guard_synthetic_settlement_evidence() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF NEW.kind='conversion' AND pg_has_role(current_user,'sewrelay_settlement_fixture','member')
    AND NOT (SELECT rolsuper FROM pg_roles WHERE rolname=current_user) THEN
    RAISE EXCEPTION 'fixture conversion authority required' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_synthetic_evidence BEFORE INSERT ON sewrelay.settlement_evidence
  FOR EACH ROW EXECUTE FUNCTION sewrelay.guard_synthetic_settlement_evidence();

CREATE FUNCTION sewrelay.guard_synthetic_settlement_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE recorded_hash text;
BEGIN
  PERFORM pg_advisory_xact_lock(220922);
  SELECT e.transaction_hash INTO recorded_hash FROM sewrelay.settlement_attempt_events e
  WHERE (e.owner_id,e.order_id,e.obligation_id,e.attempt_id)=(NEW.owner_id,NEW.order_id,NEW.obligation_id,NEW.attempt_id)
    AND e.kind='recorded_hash';
  IF EXISTS (SELECT FROM sewrelay.settlement_attempt_events e
    WHERE (e.owner_id,e.order_id,e.obligation_id,e.attempt_id)=(NEW.owner_id,NEW.order_id,NEW.obligation_id,NEW.attempt_id)
      AND e.kind='verified_synthetic') OR (NEW.kind='unknown' AND NEW.transaction_hash IS DISTINCT FROM recorded_hash) THEN
    RAISE EXCEPTION 'synthetic attempt is closed or hash differs' USING ERRCODE='22023';
  END IF;
  IF NEW.kind='verified_synthetic' AND (recorded_hash IS DISTINCT FROM NEW.transaction_hash OR NOT EXISTS (
    SELECT FROM sewrelay.settlement_attempts t
    JOIN sewrelay.settlement_authorizations a ON (a.owner_id,a.order_id,a.obligation_id,a.id)=
      (t.owner_id,t.order_id,t.obligation_id,t.authorization_id)
    JOIN sewrelay.settlement_evidence e ON (e.owner_id,e.order_id,e.obligation_id,e.id)=
      (t.owner_id,t.order_id,t.obligation_id,NEW.evidence_id)
    WHERE (t.owner_id,t.order_id,t.obligation_id,t.id)=(NEW.owner_id,NEW.order_id,NEW.obligation_id,NEW.attempt_id)
      AND e.kind='transfer' AND e.wallet=a.wallet AND e.amount_atomic=a.amount_atomic AND e.fee_wei<=a.maximum_fee_wei
  )) THEN RAISE EXCEPTION 'synthetic transfer evidence missing or mismatched' USING ERRCODE='22023'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_synthetic_event BEFORE INSERT ON sewrelay.settlement_attempt_events
  FOR EACH ROW EXECUTE FUNCTION sewrelay.guard_synthetic_settlement_event();
REVOKE ALL ON FUNCTION sewrelay.guard_synthetic_settlement_event(),sewrelay.guard_synthetic_settlement_evidence() FROM PUBLIC;

-- Narrow write interface for trusted offline fixture operators. These
-- structural checks do not prove anything about a blockchain.
CREATE FUNCTION sewrelay.append_synthetic_settlement_event(o uuid, ord uuid, ob uuid, attempt uuid,
  event_kind text, observed_hash text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  IF current_database()<>'sewrelay_foundation' OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet
    OR event_kind NOT IN ('recorded_hash','unknown') THEN
    RAISE EXCEPTION 'fixture event refused' USING ERRCODE='42501';
  END IF;
  INSERT INTO sewrelay.settlement_attempt_events(owner_id,order_id,obligation_id,attempt_id,kind,transaction_hash)
    VALUES(o,ord,ob,attempt,event_kind,observed_hash)
    ON CONFLICT (owner_id,order_id,obligation_id,attempt_id,kind) DO NOTHING;
END $$;

CREATE FUNCTION sewrelay.append_synthetic_settlement_transfer(o uuid, ord uuid, ob uuid, attempt uuid,
  observed_hash text, observed_block text, height numeric, event_index numeric, fee sewrelay.atomic_amount,
  evidence_digest text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  a sewrelay.settlement_authorizations;
  evidence uuid;
BEGIN
  IF current_database()<>'sewrelay_foundation' OR inet_server_addr() IS DISTINCT FROM '127.0.0.1'::inet THEN
    RAISE EXCEPTION 'fixture transfer refused' USING ERRCODE='42501';
  END IF;
  PERFORM pg_advisory_xact_lock(220922);
  SELECT sa.* INTO STRICT a FROM sewrelay.settlement_attempts t
  JOIN sewrelay.settlement_authorizations sa ON (sa.owner_id,sa.order_id,sa.obligation_id,sa.id)=
    (t.owner_id,t.order_id,t.obligation_id,t.authorization_id)
  WHERE (t.owner_id,t.order_id,t.obligation_id,t.id)=(o,ord,ob,attempt);
  INSERT INTO sewrelay.settlement_evidence(owner_id,order_id,obligation_id,kind,transaction_hash,block_hash,
    block_height,log_index,wallet,amount_atomic,fee_wei,digest)
    VALUES(o,ord,ob,'transfer',observed_hash,observed_block,height,event_index,a.wallet,a.amount_atomic,fee,evidence_digest)
    RETURNING id INTO evidence;
  INSERT INTO sewrelay.settlement_attempt_events(owner_id,order_id,obligation_id,attempt_id,kind,transaction_hash,evidence_id)
    VALUES(o,ord,ob,attempt,'verified_synthetic',observed_hash,evidence);
END $$;
REVOKE ALL ON FUNCTION sewrelay.append_synthetic_settlement_event(uuid,uuid,uuid,uuid,text,text),
  sewrelay.append_synthetic_settlement_transfer(uuid,uuid,uuid,uuid,text,text,numeric,numeric,sewrelay.atomic_amount,text)
  FROM PUBLIC,sewrelay_app;
GRANT EXECUTE ON FUNCTION sewrelay.append_synthetic_settlement_event(uuid,uuid,uuid,uuid,text,text),
  sewrelay.append_synthetic_settlement_transfer(uuid,uuid,uuid,uuid,text,text,numeric,numeric,sewrelay.atomic_amount,text)
  TO sewrelay_settlement_fixture;

CREATE VIEW sewrelay.synthetic_settlement_activity AS
SELECT t.owner_id,t.order_id,t.id AS attempt_id,'synthetic'::text AS mode,
  CASE WHEN EXISTS (SELECT FROM sewrelay.settlement_attempt_events e
    WHERE (e.owner_id,e.order_id,e.obligation_id,e.attempt_id)=(t.owner_id,t.order_id,t.obligation_id,t.id)
      AND e.kind='verified_synthetic') THEN 'fixture_verified'
    WHEN EXISTS (SELECT FROM sewrelay.settlement_attempt_events e
    WHERE (e.owner_id,e.order_id,e.obligation_id,e.attempt_id)=(t.owner_id,t.order_id,t.obligation_id,t.id))
      THEN 'fixture_held' ELSE 'fixture_reserved' END AS status,
  t.created_at
FROM sewrelay.settlement_attempts t;
REVOKE ALL ON FUNCTION sewrelay.reserve_synthetic_settlement(uuid,uuid,uuid,text,uuid) FROM PUBLIC,sewrelay_app;
GRANT USAGE ON SCHEMA sewrelay TO sewrelay_settlement_fixture;
GRANT EXECUTE ON FUNCTION sewrelay.reserve_synthetic_settlement(uuid,uuid,uuid,text,uuid) TO sewrelay_settlement_fixture;
GRANT SELECT ON sewrelay.settlement_obligations,sewrelay.settlement_authorizations,sewrelay.settlement_attempts,
  sewrelay.settlement_evidence,sewrelay.settlement_attempt_events TO sewrelay_settlement_fixture;
REVOKE INSERT ON sewrelay.settlement_evidence,sewrelay.settlement_attempt_events FROM sewrelay_settlement_fixture;
GRANT SELECT ON sewrelay.synthetic_settlement_activity TO sewrelay_app;
COMMIT;
