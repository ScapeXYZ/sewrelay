BEGIN;

-- Run once as the isolated database/schema owner. The application login is
-- provisioned separately and inherits only this non-login role.
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'sewrelay_app') THEN
    CREATE ROLE sewrelay_app NOLOGIN;
  END IF;
END $$;

CREATE SCHEMA sewrelay;
REVOKE ALL ON SCHEMA sewrelay FROM PUBLIC;
GRANT USAGE ON SCHEMA sewrelay TO sewrelay_app;

-- Unconstrained numeric retains fractional input for the domain to reject.
-- A numeric(p,0) typmod would round before checking.
CREATE DOMAIN sewrelay.atomic_amount AS numeric CHECK (
  VALUE >= 0 AND VALUE < 1e78::numeric AND scale(VALUE) = 0
);
CREATE DOMAIN sewrelay.currency AS text CHECK (VALUE IN ('USD', 'NGN', 'USDT', 'CNGN'));
CREATE DOMAIN sewrelay.asset_decimals AS numeric CHECK (
  VALUE BETWEEN 0 AND 255 AND scale(VALUE) = 0
);
CREATE TYPE sewrelay.order_state AS ENUM (
  'intake', 'sourcing', 'proposed_plan', 'awaiting_approval', 'settlement_pending',
  'settlement_confirmed', 'supplier_acceptance', 'failed', 'reconciliation'
);

CREATE TABLE sewrelay.owners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email) AND length(email) BETWEEN 3 AND 254),
  password_salt bytea NOT NULL CHECK (octet_length(password_salt) = 16),
  password_hash bytea NOT NULL CHECK (octet_length(password_hash) = 64)
);

CREATE TABLE sewrelay.sessions (
  token_hash bytea PRIMARY KEY CHECK (octet_length(token_hash) = 32),
  owner_id uuid NOT NULL REFERENCES sewrelay.owners(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL CHECK (expires_at > created_at)
);

CREATE TABLE sewrelay.orders (
  owner_id uuid NOT NULL REFERENCES sewrelay.owners(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  state_version integer NOT NULL DEFAULT 0 CHECK (state_version >= 0),
  state sewrelay.order_state NOT NULL DEFAULT 'intake',
  currency sewrelay.currency NOT NULL,
  decimals sewrelay.asset_decimals NOT NULL,
  revenue sewrelay.atomic_amount NOT NULL CHECK (revenue > 0),
  PRIMARY KEY (owner_id, id),
  UNIQUE (owner_id, id, revision)
);

CREATE TABLE sewrelay.suppliers (
  owner_id uuid NOT NULL REFERENCES sewrelay.owners(id),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  recipient_reference text NOT NULL CHECK (length(recipient_reference) BETWEEN 1 AND 128),
  PRIMARY KEY (owner_id, id)
);

CREATE TABLE sewrelay.quotations (
  owner_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  order_revision integer NOT NULL,
  supplier_id uuid NOT NULL,
  currency sewrelay.currency NOT NULL,
  decimals sewrelay.asset_decimals NOT NULL,
  materials sewrelay.atomic_amount NOT NULL,
  labor sewrelay.atomic_amount NOT NULL,
  valid_from timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at > valid_from),
  CHECK (materials + labor > 0),
  PRIMARY KEY (owner_id, id),
  UNIQUE (owner_id, id, order_id, order_revision, currency, decimals, expires_at),
  FOREIGN KEY (owner_id, order_id, order_revision) REFERENCES sewrelay.orders(owner_id, id, revision),
  FOREIGN KEY (owner_id, supplier_id) REFERENCES sewrelay.suppliers(owner_id, id)
);

CREATE TABLE sewrelay.policies (
  owner_id uuid NOT NULL REFERENCES sewrelay.owners(id),
  version text NOT NULL CHECK (length(version) BETWEEN 1 AND 128),
  currency sewrelay.currency NOT NULL,
  decimals sewrelay.asset_decimals NOT NULL,
  minimum_margin_bps integer NOT NULL CHECK (minimum_margin_bps BETWEEN 0 AND 10000),
  spending_cap sewrelay.atomic_amount NOT NULL,
  maximum_fee sewrelay.atomic_amount NOT NULL,
  PRIMARY KEY (owner_id, version)
);

CREATE TABLE sewrelay.approvals (
  owner_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  order_revision integer NOT NULL,
  quotation_id uuid NOT NULL,
  policy_version text NOT NULL,
  nonce text NOT NULL CHECK (length(nonce) BETWEEN 1 AND 128),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 1 AND 128),
  digest text NOT NULL CHECK (digest ~ '^[0-9a-f]{64}$'),
  chain_id bigint NOT NULL CHECK (chain_id BETWEEN 1 AND 9007199254740991),
  recipient text NOT NULL CHECK (recipient ~ '^0x[0-9a-f]{40}$'),
  payment_asset text NOT NULL CHECK (payment_asset ~ '^0x[0-9a-f]{40}$'),
  fee_asset text NOT NULL CHECK (fee_asset ~ '^0x[0-9a-f]{40}$'),
  currency sewrelay.currency NOT NULL,
  decimals sewrelay.asset_decimals NOT NULL,
  approved_amount sewrelay.atomic_amount NOT NULL CHECK (approved_amount > 0),
  fee_currency sewrelay.currency NOT NULL,
  fee_decimals sewrelay.asset_decimals NOT NULL,
  maximum_fee sewrelay.atomic_amount NOT NULL,
  quote_expires_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL CHECK (expires_at <= quote_expires_at),
  PRIMARY KEY (owner_id, id),
  UNIQUE (owner_id, nonce),
  UNIQUE (owner_id, idempotency_key),
  FOREIGN KEY (owner_id, quotation_id, order_id, order_revision, currency, decimals, quote_expires_at)
    REFERENCES sewrelay.quotations(owner_id, id, order_id, order_revision, currency, decimals, expires_at),
  FOREIGN KEY (owner_id, policy_version) REFERENCES sewrelay.policies(owner_id, version)
);

CREATE TABLE sewrelay.events (
  owner_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  state_version integer NOT NULL CHECK (state_version > 0),
  previous_state sewrelay.order_state NOT NULL,
  next_state sewrelay.order_state NOT NULL CHECK (next_state <> previous_state),
  idempotency_key text NOT NULL CHECK (length(idempotency_key) BETWEEN 1 AND 128),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, id),
  UNIQUE (owner_id, idempotency_key),
  UNIQUE (owner_id, order_id, state_version),
  FOREIGN KEY (owner_id, order_id) REFERENCES sewrelay.orders(owner_id, id)
);

CREATE FUNCTION sewrelay.reject_record_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog AS $$
BEGIN
  RAISE EXCEPTION 'record is append-only' USING ERRCODE = '55000';
END $$;
CREATE TRIGGER approvals_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.approvals
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();
CREATE TRIGGER events_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON sewrelay.events
  FOR EACH STATEMENT EXECUTE FUNCTION sewrelay.reject_record_change();

REVOKE ALL ON ALL TABLES IN SCHEMA sewrelay FROM PUBLIC, sewrelay_app;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA sewrelay FROM PUBLIC;
GRANT SELECT ON sewrelay.owners, sewrelay.sessions, sewrelay.orders, sewrelay.suppliers,
  sewrelay.quotations, sewrelay.policies, sewrelay.approvals, sewrelay.events TO sewrelay_app;
GRANT INSERT, DELETE ON sewrelay.sessions TO sewrelay_app;
-- Only a draft order can be inserted by this role. State is changed by the transition function.
GRANT INSERT (owner_id, id, currency, decimals, revenue) ON sewrelay.orders TO sewrelay_app;
COMMIT;
