CREATE TABLE customers (
  id serial PRIMARY KEY,
  code text NOT NULL,
  name text NOT NULL,
  phone text,
  address text,
  tax_id text,
  note text,
  archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  sample boolean NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX customers_code ON customers (lower(code)) WHERE NOT archived;
CREATE SEQUENCE customer_code_seq;

-- The goods on an invoice are movements of type 'out', so stock and sales can never disagree.
CREATE TABLE invoices (
  id serial PRIMARY KEY,
  slip_id uuid NOT NULL CONSTRAINT invoices_slip UNIQUE,
  code text NOT NULL UNIQUE,
  customer_id int REFERENCES customers,
  date date NOT NULL,
  due_date date,
  discount numeric(14,2) CHECK (discount >= 0),
  vat_rate numeric(5,2) CONSTRAINT invoice_vat CHECK (vat_rate BETWEEN 0 AND 100),
  note text,
  voided boolean NOT NULL DEFAULT false,
  created_by int NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now(),
  sample boolean NOT NULL DEFAULT false,
  CONSTRAINT invoice_dates CHECK (due_date >= date)
);
CREATE INDEX invoices_date ON invoices (date DESC, id DESC);
CREATE INDEX invoices_customer ON invoices (customer_id);

-- unit_cost is what the goods cost us on the day they were sold.
ALTER TABLE movements
  ADD invoice_id int REFERENCES invoices,
  ADD unit_cost numeric(14,4) CHECK (unit_cost >= 0);
CREATE INDEX movements_invoice ON movements (invoice_id) WHERE invoice_id IS NOT NULL;

-- Money in and out. 'purchase' is paying for goods that go into stock: it leaves the cash box
-- but is not a cost of the period, because goods become a cost when they are sold.
CREATE TABLE cash (
  id serial PRIMARY KEY,
  slip_id uuid NOT NULL CONSTRAINT cash_slip UNIQUE,
  kind text NOT NULL CHECK (kind IN ('income', 'expense', 'purchase')),
  invoice_id int REFERENCES invoices CHECK (invoice_id IS NULL OR kind = 'income'),
  date date NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  category text,
  method text NOT NULL DEFAULT 'cash' CHECK (method IN ('cash', 'bank')),
  party text,
  ref_no text,
  note text,
  voided boolean NOT NULL DEFAULT false,
  created_by int NOT NULL REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now(),
  sample boolean NOT NULL DEFAULT false
);
CREATE INDEX cash_date ON cash (date DESC, id DESC);
CREATE INDEX cash_invoice ON cash (invoice_id) WHERE invoice_id IS NOT NULL;

-- net is what we earn, total is what the customer pays.
CREATE VIEW invoice_totals AS
SELECT i.id, s.subtotal, s.cost, s.uncosted,
       s.subtotal - coalesce(i.discount, 0) AS net,
       round((s.subtotal - coalesce(i.discount, 0)) * coalesce(i.vat_rate, 0) / 100, 2) AS vat,
       s.subtotal - coalesce(i.discount, 0) + round((s.subtotal - coalesce(i.discount, 0)) * coalesce(i.vat_rate, 0) / 100, 2) AS total,
       p.paid
FROM invoices i
CROSS JOIN LATERAL (
  SELECT coalesce(sum(round(-v.delta * v.unit_price, 2)), 0) AS subtotal,
         coalesce(sum(round(-v.delta * v.unit_cost, 2)), 0) AS cost,
         count(*) FILTER (WHERE v.unit_cost IS NULL) AS uncosted
  FROM movements v WHERE v.invoice_id = i.id AND NOT v.voided
) s
CROSS JOIN LATERAL (SELECT coalesce(sum(amount), 0) AS paid FROM cash c WHERE c.invoice_id = i.id AND NOT c.voided) p;
