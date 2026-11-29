-- Pedidos feitos pelo cardápio digital: entram no painel como "aguardando confirmação".
-- O estabelecimento aceita (vira um pedido normal, com número, cashback e entregador) ou recusa.
-- Aditiva e idempotente: pode rodar mais de uma vez.
BEGIN;

CREATE TABLE IF NOT EXISTS menu_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES establishments(id) ON DELETE CASCADE,
  customer_name text NOT NULL CHECK (length(customer_name) BETWEEN 2 AND 90),
  customer_phone text NOT NULL CHECK (customer_phone ~ '^[1-9][0-9]{9,10}$'),
  destination text NOT NULL CHECK (length(destination) BETWEEN 5 AND 240),
  notes text CHECK (length(notes) <= 300),
  -- Itens com o preço do cardápio no momento do pedido: [{ "id", "name", "price", "qty" }].
  items jsonb NOT NULL,
  total numeric(10,2) NOT NULL CHECK (total >= 0),
  payment_method text CHECK (payment_method IN ('pix','dinheiro','cartao')),
  change_for numeric(10,2) CHECK (change_for >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected')),
  order_id uuid REFERENCES orders(id) ON DELETE SET NULL,
  -- Hash do IP de quem enviou, só para limitar abuso (nunca o IP em si).
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  handled_at timestamptz
);
CREATE INDEX IF NOT EXISTS menu_orders_pending_idx ON menu_orders (establishment_id, created_at DESC) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS menu_orders_ip_idx ON menu_orders (ip_hash, created_at DESC);

COMMIT;
