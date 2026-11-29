-- Operação de entregas: pagamento e taxa no pedido, repasse dos entregadores, última posição e meta de tempo.
-- Aditiva e idempotente: pode rodar mais de uma vez.
BEGIN;

ALTER TABLE orders
  -- Como o cliente paga: pix, dinheiro, cartão (maquininha na entrega) ou já pago (online/antecipado).
  ADD COLUMN IF NOT EXISTS payment_method text CHECK (payment_method IN ('pix','dinheiro','cartao','pago')),
  -- Troco para quanto (só dinheiro).
  ADD COLUMN IF NOT EXISTS change_for numeric(10,2) CHECK (change_for >= 0),
  -- Taxa de entrega cobrada do cliente, separada do valor dos produtos.
  ADD COLUMN IF NOT EXISTS delivery_fee numeric(10,2) CHECK (delivery_fee >= 0),
  -- Quanto o entregador recebe por esta entrega, congelado na conclusão.
  ADD COLUMN IF NOT EXISTS courier_fee numeric(10,2) CHECK (courier_fee >= 0);

ALTER TABLE couriers
  -- Valor padrão pago ao entregador por entrega concluída.
  ADD COLUMN IF NOT EXISTS fee_per_delivery numeric(10,2) NOT NULL DEFAULT 0 CHECK (fee_per_delivery BETWEEN 0 AND 1000),
  -- Última posição conhecida, mesmo depois que a entrega termina.
  ADD COLUMN IF NOT EXISTS last_latitude double precision CHECK (last_latitude BETWEEN -90 AND 90),
  ADD COLUMN IF NOT EXISTS last_longitude double precision CHECK (last_longitude BETWEEN -180 AND 180),
  ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;

-- Meta de tempo (minutos do pedido criado até entregue). Passou disso, o pedido aparece como atrasado.
ALTER TABLE establishments
  ADD COLUMN IF NOT EXISTS delivery_target_minutes integer NOT NULL DEFAULT 45 CHECK (delivery_target_minutes BETWEEN 10 AND 240);

-- Acertos com entregadores: cada registro paga as entregas concluídas que ainda não tinham sido pagas.
CREATE TABLE IF NOT EXISTS courier_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES establishments(id) ON DELETE CASCADE,
  courier_id uuid NOT NULL REFERENCES couriers(id) ON DELETE CASCADE,
  amount numeric(10,2) NOT NULL CHECK (amount >= 0),
  deliveries integer NOT NULL CHECK (deliveries > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS courier_payouts_courier_idx ON courier_payouts (courier_id, created_at DESC);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS payout_id uuid REFERENCES courier_payouts(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS orders_courier_unpaid_idx ON orders (courier_id) WHERE status = 'delivered' AND payout_id IS NULL;

COMMIT;
