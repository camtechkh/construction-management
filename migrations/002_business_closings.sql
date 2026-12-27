CREATE TABLE settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  business_name text NOT NULL,
  address text,
  phone text,
  logo bytea,
  logo_version int NOT NULL DEFAULT 0
);
INSERT INTO settings (business_name) VALUES ('ឃ្លាំងសំណង់');

-- Closing a period locks every stock movement dated on or before to_date.
CREATE TABLE closings (
  id serial PRIMARY KEY,
  from_date date NOT NULL,
  to_date date NOT NULL,
  note text,
  closed_by int NOT NULL REFERENCES users,
  closed_at timestamptz NOT NULL DEFAULT now(),
  CHECK (to_date >= from_date),
  CONSTRAINT closings_period UNIQUE (from_date, to_date)
);
