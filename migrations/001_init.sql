CREATE TABLE users (
  id serial PRIMARY KEY,
  username text NOT NULL,
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'staff')),
  password_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_username ON users (lower(username));

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id int NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE login_failures (
  key text NOT NULL,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_failures_key ON login_failures (key, at);

CREATE TABLE projects (
  id serial PRIMARY KEY,
  name text NOT NULL,
  location text,
  note text,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX projects_name ON projects (lower(name)) WHERE NOT archived;

-- Consumable stock. qty is the running balance; it only changes together with a movement.
CREATE TABLE materials (
  id serial PRIMARY KEY,
  code text NOT NULL,
  name text NOT NULL,
  category text,
  unit text NOT NULL,
  min_qty numeric(14,3) NOT NULL DEFAULT 0 CHECK (min_qty >= 0),
  location text,
  note text,
  qty numeric(14,3) NOT NULL DEFAULT 0 CONSTRAINT stock_not_negative CHECK (qty >= 0),
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX materials_code ON materials (lower(code)) WHERE NOT archived;
CREATE SEQUENCE material_code_seq;

CREATE TABLE movements (
  id serial PRIMARY KEY,
  slip_id uuid NOT NULL,
  material_id int NOT NULL REFERENCES materials,
  type text NOT NULL CHECK (type IN ('in', 'out', 'adjust')),
  delta numeric(14,3) NOT NULL CHECK (delta <> 0),
  unit_price numeric(14,4) CHECK (unit_price >= 0),
  project_id int REFERENCES projects,
  person text,
  ref_no text,
  date date NOT NULL,
  note text,
  voided boolean NOT NULL DEFAULT false,
  created_by int NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (slip_id, material_id)
);
CREATE INDEX movements_material ON movements (material_id, date DESC);
CREATE INDEX movements_date ON movements (date DESC, id DESC);

-- Machines and tools: one row per physical unit, each with its own code.
CREATE TABLE tools (
  id serial PRIMARY KEY,
  code text NOT NULL,
  name text NOT NULL,
  category text,
  brand text,
  model text,
  serial_no text,
  location text,
  note text,
  status text NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'out', 'repair', 'lost')),
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX tools_code ON tools (lower(code)) WHERE NOT archived;
CREATE SEQUENCE tool_code_seq;

CREATE TABLE loans (
  id serial PRIMARY KEY,
  tool_id int NOT NULL REFERENCES tools,
  borrower text NOT NULL,
  phone text,
  project_id int REFERENCES projects,
  out_date date NOT NULL,
  due_date date,
  note text,
  returned_date date,
  return_condition text CHECK (return_condition IN ('good', 'damaged', 'lost')),
  return_note text,
  voided boolean NOT NULL DEFAULT false,
  created_by int NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now(),
  returned_by int REFERENCES users,
  CONSTRAINT loan_dates CHECK (due_date >= out_date AND returned_date >= out_date)
);
-- A unit can be out with only one borrower at a time.
CREATE UNIQUE INDEX loans_one_open ON loans (tool_id) WHERE returned_date IS NULL AND NOT voided;
CREATE INDEX loans_tool ON loans (tool_id, out_date DESC);

CREATE TABLE change_requests (
  id serial PRIMARY KEY,
  entity text NOT NULL,
  entity_id int NOT NULL,
  label text NOT NULL,
  action text NOT NULL CHECK (action IN ('update', 'delete', 'undo_return')),
  before jsonb NOT NULL,
  changes jsonb NOT NULL,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  requested_by int NOT NULL REFERENCES users,
  requested_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by int REFERENCES users,
  reviewed_at timestamptz,
  review_note text
);
CREATE UNIQUE INDEX change_requests_one_pending ON change_requests (entity, entity_id) WHERE status = 'pending';

CREATE TABLE audit_log (
  id serial PRIMARY KEY,
  user_id int NOT NULL REFERENCES users,
  action text NOT NULL,
  entity text NOT NULL,
  entity_id int,
  label text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}',
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_entity ON audit_log (entity, entity_id, at DESC);
