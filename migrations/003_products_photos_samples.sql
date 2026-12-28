-- Pictures of goods and machines. A row never changes, so its address can be cached forever.
CREATE TABLE photos (
  id serial PRIMARY KEY,
  type text NOT NULL CHECK (type IN ('image/jpeg', 'image/svg+xml')),
  full_size bytea NOT NULL,
  thumb bytea NOT NULL,
  created_by int REFERENCES users ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  sample boolean NOT NULL DEFAULT false
);

ALTER TABLE materials
  ADD brand text,
  ADD spec text,
  ADD barcode text,
  ADD origin text,
  ADD supplier text,
  ADD cost_price numeric(14,4) CHECK (cost_price >= 0),
  ADD sale_price numeric(14,4) CHECK (sale_price >= 0),
  ADD photo_id int CONSTRAINT material_photo REFERENCES photos ON DELETE SET NULL,
  ADD sample boolean NOT NULL DEFAULT false;

ALTER TABLE tools
  ADD photo_id int CONSTRAINT tool_photo REFERENCES photos ON DELETE SET NULL,
  ADD sample boolean NOT NULL DEFAULT false;

ALTER TABLE settings
  ADD warehouse_name text,
  ADD email text,
  ADD tax_id text;

-- Rows made by "insert sample data", so that they can all be removed again.
ALTER TABLE users ADD sample boolean NOT NULL DEFAULT false;
ALTER TABLE projects ADD sample boolean NOT NULL DEFAULT false;
ALTER TABLE movements ADD sample boolean NOT NULL DEFAULT false;
ALTER TABLE loans ADD sample boolean NOT NULL DEFAULT false;
ALTER TABLE closings ADD sample boolean NOT NULL DEFAULT false;
ALTER TABLE change_requests ADD sample boolean NOT NULL DEFAULT false;
ALTER TABLE audit_log ADD sample boolean NOT NULL DEFAULT false;
CREATE INDEX audit_log_at ON audit_log (at DESC);
