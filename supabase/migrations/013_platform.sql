CREATE SCHEMA IF NOT EXISTS jr_control;
REVOKE ALL ON SCHEMA jr_control FROM PUBLIC;
CREATE TABLE IF NOT EXISTS jr_control.rates(
 id integer PRIMARY KEY CHECK(id=1), prices jsonb NOT NULL
);
INSERT INTO jr_control.rates VALUES(1,'{"starter_150":150,"growth_300":300,"pro_400":400}') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS jr_control.clients(
 slug text PRIMARY KEY, name text NOT NULL, contact text NOT NULL, paused boolean NOT NULL DEFAULT false,
 costs jsonb, retail jsonb NOT NULL DEFAULT '{"starter_150":150,"growth_300":300,"pro_400":400}',
 logo text NOT NULL DEFAULT '', active_count integer NOT NULL DEFAULT 0, due timestamptz,
 balance bigint NOT NULL DEFAULT 0, created timestamptz NOT NULL DEFAULT now()
);
INSERT INTO jr_control.clients(slug,name,contact,balance,active_count)
 SELECT 'main','Job Ready',COALESCE((SELECT email FROM users WHERE role='super_admin' ORDER BY created_at LIMIT 1),''),
 credit_paise,(SELECT count(*) FROM users WHERE role='student' AND active)
 FROM workspace_billing WHERE workspace_id='default' ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS jr_control.journal(
 id bigserial PRIMARY KEY, slug text NOT NULL REFERENCES jr_control.clients,
 kind text NOT NULL, delta bigint NOT NULL DEFAULT 0, balance bigint NOT NULL, ref text NOT NULL UNIQUE,
 actor text NOT NULL, detail text NOT NULL DEFAULT '', created timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS journal_client ON jr_control.journal(slug,id DESC);
CREATE TABLE IF NOT EXISTS jr_control.requests(
 id uuid PRIMARY KEY,slug text NOT NULL REFERENCES jr_control.clients, amount integer NOT NULL CHECK(amount>0),
 status text NOT NULL DEFAULT 'Pending', ref text NOT NULL DEFAULT '', created timestamptz DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS outstanding_request ON jr_control.requests(slug) WHERE status='Pending';
CREATE TABLE IF NOT EXISTS jr_control.orders(
 id uuid PRIMARY KEY,slug text NOT NULL REFERENCES jr_control.clients,kind text NOT NULL,
 account uuid NOT NULL, plan text, cost integer NOT NULL, amount integer NOT NULL,
 gateway text, payment text, created timestamptz DEFAULT now(), paid timestamptz,
 UNIQUE(slug,kind,gateway), UNIQUE(slug,kind,payment)
);
CREATE INDEX IF NOT EXISTS open_orders ON jr_control.orders(slug,created) WHERE paid IS NULL;
REVOKE ALL ON ALL TABLES IN SCHEMA jr_control FROM PUBLIC;
CREATE UNIQUE INDEX IF NOT EXISTS platform_gateway ON jr_control.orders(gateway) WHERE kind='wallet';
ALTER TABLE jr_control.clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE jr_control.rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE jr_control.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE jr_control.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE jr_control.journal ENABLE ROW LEVEL SECURITY;
