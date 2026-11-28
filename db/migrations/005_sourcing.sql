BEGIN;

CREATE TABLE sewrelay.sourcing_policies (
  owner_id uuid NOT NULL, order_id uuid NOT NULL, version integer NOT NULL CHECK (version > 0),
  order_revision integer NOT NULL, request_key uuid NOT NULL,
  terms jsonb NOT NULL CHECK (jsonb_typeof(terms) = 'object'),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id,order_id,version), UNIQUE (owner_id,request_key),
  UNIQUE (owner_id,order_id,version,order_revision),
  FOREIGN KEY (owner_id,order_id,order_revision) REFERENCES sewrelay.order_revisions(owner_id,id,revision)
);

ALTER TABLE sewrelay.quote_revisions ADD UNIQUE (owner_id,order_id,id,revision,order_revision);
CREATE TABLE sewrelay.sourcing_proposals (
  owner_id uuid NOT NULL, order_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_revision integer NOT NULL, quote_id uuid NOT NULL, quote_revision integer NOT NULL,
  policy_version integer NOT NULL, state_version integer NOT NULL CHECK (state_version > 0), request_key uuid NOT NULL,
  decision jsonb NOT NULL CHECK (decision->'approved' IS NOT DISTINCT FROM 'true'::jsonb),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id,order_id,id), UNIQUE (owner_id,request_key), UNIQUE (owner_id,order_id,state_version),
  FOREIGN KEY (owner_id,order_id,policy_version,order_revision)
    REFERENCES sewrelay.sourcing_policies(owner_id,order_id,version,order_revision),
  FOREIGN KEY (owner_id,order_id,quote_id,quote_revision,order_revision)
    REFERENCES sewrelay.quote_revisions(owner_id,order_id,id,revision,order_revision)
);
CREATE TABLE sewrelay.sourcing_confirmations (
  owner_id uuid NOT NULL, order_id uuid NOT NULL, proposal_id uuid NOT NULL,
  state_version integer NOT NULL CHECK (state_version > 0), request_key uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id,order_id,proposal_id), UNIQUE (owner_id,request_key),
  UNIQUE (owner_id,order_id,state_version),
  FOREIGN KEY (owner_id,order_id,proposal_id) REFERENCES sewrelay.sourcing_proposals(owner_id,order_id,id)
);
CREATE TABLE sewrelay.sourcing_approvals (
  owner_id uuid NOT NULL, order_id uuid NOT NULL, proposal_id uuid NOT NULL,
  nonce uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE, request_key uuid NOT NULL,
  canonical text NOT NULL, digest text NOT NULL CHECK (digest=encode(sha256(convert_to(canonical,'UTF8')),'hex')),
  expires_at timestamptz NOT NULL CHECK (expires_at > recorded_at),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id,order_id,proposal_id), UNIQUE (owner_id,request_key),
  FOREIGN KEY (owner_id,order_id,proposal_id) REFERENCES sewrelay.sourcing_confirmations(owner_id,order_id,proposal_id)
);

CREATE FUNCTION sewrelay.lock_sourcing_order(requested_owner uuid, requested_order uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  PERFORM FROM sewrelay.orders WHERE owner_id=requested_owner AND id=requested_order FOR UPDATE;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION sewrelay.lock_sourcing_order(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sewrelay.lock_sourcing_order(uuid,uuid) TO sewrelay_app;

CREATE FUNCTION sewrelay.guard_sourcing_transition() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF OLD.reference IS NULL THEN RETURN NEW; END IF;
  IF OLD.state='sourcing' AND NEW.state='proposed_plan' AND NOT EXISTS (
    SELECT FROM sewrelay.sourcing_proposals p WHERE (p.owner_id,p.order_id,p.order_revision,p.state_version)=
      (NEW.owner_id,NEW.id,NEW.revision,NEW.state_version)
  ) THEN
    RAISE EXCEPTION 'sourcing proposal required' USING ERRCODE='55000';
  END IF;
  IF OLD.state='proposed_plan' AND NEW.state='awaiting_approval' AND NOT EXISTS (
    SELECT FROM sewrelay.sourcing_confirmations c JOIN sewrelay.sourcing_proposals p
      ON (p.owner_id,p.order_id,p.id)=(c.owner_id,c.order_id,c.proposal_id)
    WHERE (c.owner_id,c.order_id,c.state_version,p.state_version)=
      (NEW.owner_id,NEW.id,NEW.state_version,OLD.state_version)
  ) THEN
    RAISE EXCEPTION 'owner sourcing confirmation required' USING ERRCODE='55000';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_sourcing_transition BEFORE UPDATE OF state ON sewrelay.orders
  FOR EACH ROW EXECUTE FUNCTION sewrelay.guard_sourcing_transition();
REVOKE ALL ON FUNCTION sewrelay.guard_sourcing_transition() FROM PUBLIC;

CREATE VIEW sewrelay.current_sourcing_approvals AS
SELECT a.owner_id,a.order_id,a.proposal_id
FROM sewrelay.sourcing_approvals a
JOIN sewrelay.orders o ON (o.owner_id,o.id)=(a.owner_id,a.order_id)
JOIN sewrelay.sourcing_proposals p ON (p.owner_id,p.order_id,p.id)=(a.owner_id,a.order_id,a.proposal_id)
JOIN sewrelay.sourcing_confirmations c ON (c.owner_id,c.order_id,c.proposal_id)=(a.owner_id,a.order_id,a.proposal_id)
JOIN sewrelay.quote_revisions q ON (q.owner_id,q.id,q.revision)=(p.owner_id,p.quote_id,p.quote_revision)
WHERE o.revision=p.order_revision AND o.state='awaiting_approval' AND o.state_version=c.state_version
  AND a.expires_at>statement_timestamp() AND q.valid_from<=statement_timestamp() AND q.expires_at>statement_timestamp()
  AND NOT EXISTS (SELECT FROM sewrelay.quote_revisions newer WHERE newer.owner_id=p.owner_id
    AND newer.id=p.quote_id AND newer.revision>p.quote_revision)
  AND NOT EXISTS (SELECT FROM sewrelay.sourcing_policies newer WHERE newer.owner_id=p.owner_id
    AND newer.order_id=p.order_id AND newer.version>p.policy_version);

DO $$
DECLARE relation_name text;
BEGIN
  FOREACH relation_name IN ARRAY ARRAY['sourcing_policies','sourcing_proposals','sourcing_confirmations','sourcing_approvals'] LOOP
    EXECUTE format('CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.%I
      FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change()',relation_name);
    EXECUTE format('GRANT SELECT, INSERT ON sewrelay.%I TO sewrelay_app',relation_name);
  END LOOP;
END $$;
GRANT SELECT ON sewrelay.current_sourcing_approvals TO sewrelay_app;
COMMIT;
