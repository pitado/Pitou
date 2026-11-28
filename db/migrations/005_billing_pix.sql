-- Mensalidade Pix avulsa. Sem alterar o período pago ou as assinaturas existentes.
ALTER TABLE establishments ADD COLUMN IF NOT EXISTS billing_method text CHECK (billing_method IN ('card','pix'));
CREATE TABLE IF NOT EXISTS billing_pix (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES establishments(id),
  amount numeric(10,2) NOT NULL CHECK (amount>0),
  extra_couriers integer NOT NULL CHECK (extra_couriers BETWEEN 0 AND 500),
  menu_enabled boolean NOT NULL,
  payer_email text NOT NULL,
  status text NOT NULL DEFAULT 'creating' CHECK (status IN ('creating','pending','approved','cancelled','rejected','refunded')),
  provider_id text UNIQUE,
  expires_at timestamptz NOT NULL,
  applied_at timestamptz,
  covered_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS billing_pix_one_open ON billing_pix(establishment_id) WHERE status IN ('creating','pending');
CREATE INDEX IF NOT EXISTS billing_pix_establishment_idx ON billing_pix(establishment_id,created_at DESC);
