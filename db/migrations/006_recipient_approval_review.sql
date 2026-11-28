BEGIN;
CREATE TABLE sewrelay.recipient_revisions (
  owner_id uuid NOT NULL, supplier_id uuid NOT NULL, revision integer NOT NULL CHECK (revision > 0),
  request_key uuid NOT NULL, chain_id integer NOT NULL CHECK (chain_id = 42220),
  address text NOT NULL CHECK (address ~ '^0x[0-9a-f]{40}$' AND address <> '0x0000000000000000000000000000000000000000'),
  active boolean NOT NULL, control_note text NOT NULL CHECK (length(btrim(control_note)) BETWEEN 1 AND 2000),
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (owner_id,supplier_id,revision), UNIQUE (owner_id,request_key),
  FOREIGN KEY (owner_id,supplier_id) REFERENCES sewrelay.suppliers(owner_id,id)
);
CREATE TRIGGER immutable_record BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.recipient_revisions
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
GRANT SELECT, INSERT ON sewrelay.recipient_revisions TO sewrelay_app;

CREATE FUNCTION sewrelay.lock_recipient(requested_owner uuid, requested_supplier uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
  PERFORM FROM sewrelay.suppliers WHERE owner_id=requested_owner AND id=requested_supplier FOR UPDATE;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION sewrelay.lock_recipient(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sewrelay.lock_recipient(uuid,uuid) TO sewrelay_app;

CREATE FUNCTION sewrelay.guard_recipient_sequence() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
  IF NOT sewrelay.lock_recipient(NEW.owner_id,NEW.supplier_id) THEN
    RAISE EXCEPTION 'supplier unavailable' USING ERRCODE='23503';
  END IF;
  IF NEW.revision <> (SELECT coalesce(max(revision),0)+1 FROM sewrelay.recipient_revisions
    WHERE owner_id=NEW.owner_id AND supplier_id=NEW.supplier_id) THEN
    RAISE EXCEPTION 'recipient revision conflict' USING ERRCODE='40001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER recipient_sequence BEFORE INSERT ON sewrelay.recipient_revisions
  FOR EACH ROW EXECUTE FUNCTION sewrelay.guard_recipient_sequence();
REVOKE ALL ON FUNCTION sewrelay.guard_recipient_sequence() FROM PUBLIC;

ALTER TABLE sewrelay.sourcing_approvals
  ADD COLUMN recipient_id uuid, ADD COLUMN recipient_revision integer,
  ADD CHECK (num_nonnulls(recipient_id,recipient_revision) IN (0,2)),
  ADD FOREIGN KEY (owner_id,recipient_id,recipient_revision)
    REFERENCES sewrelay.recipient_revisions(owner_id,supplier_id,revision);

-- The confirmation unique key (owner, order, state version) and approval primary key
-- (owner, order, proposal) permit at most one row matching an order's current head.
CREATE OR REPLACE VIEW sewrelay.current_sourcing_approvals AS
SELECT a.owner_id,a.order_id,a.proposal_id
FROM sewrelay.sourcing_approvals a
JOIN sewrelay.orders o ON (o.owner_id,o.id)=(a.owner_id,a.order_id)
JOIN sewrelay.sourcing_proposals p ON (p.owner_id,p.order_id,p.id)=(a.owner_id,a.order_id,a.proposal_id)
JOIN sewrelay.sourcing_confirmations c ON (c.owner_id,c.order_id,c.proposal_id)=(a.owner_id,a.order_id,a.proposal_id)
JOIN sewrelay.quote_revisions q ON (q.owner_id,q.id,q.revision)=(p.owner_id,p.quote_id,p.quote_revision)
JOIN sewrelay.recipient_revisions r ON (r.owner_id,r.supplier_id,r.revision)=(a.owner_id,a.recipient_id,a.recipient_revision)
JOIN sewrelay.suppliers s ON (s.owner_id,s.id)=(q.owner_id,q.supplier_id)
JOIN sewrelay.sourcing_policies policy ON (policy.owner_id,policy.order_id,policy.version)=(p.owner_id,p.order_id,p.policy_version)
WHERE o.revision=p.order_revision AND o.state='awaiting_approval' AND o.state_version=c.state_version
  AND a.expires_at>statement_timestamp() AND q.valid_from<=statement_timestamp() AND q.expires_at>statement_timestamp()
  AND r.active AND r.chain_id=42220 AND r.supplier_id=q.supplier_id
  AND s.recipient_reference=q.recipient_reference AND q.recipient_reference=policy.terms->>'approvedRecipient'
  AND NOT EXISTS (SELECT FROM sewrelay.recipient_revisions newer WHERE newer.owner_id=r.owner_id
    AND newer.supplier_id=r.supplier_id AND newer.revision>r.revision)
  AND NOT EXISTS (SELECT FROM sewrelay.quote_revisions newer WHERE newer.owner_id=p.owner_id
    AND newer.id=p.quote_id AND newer.revision>p.quote_revision)
  AND NOT EXISTS (SELECT FROM sewrelay.sourcing_policies newer WHERE newer.owner_id=p.owner_id
    AND newer.order_id=p.order_id AND newer.version>p.policy_version);
COMMIT;
