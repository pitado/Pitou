-- Guarda a regra de cashback vigente quando o pedido é criado.
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS cashback_percent_at_order numeric(5,2) CHECK (cashback_percent_at_order BETWEEN 0 AND 50),
  ADD COLUMN IF NOT EXISTS cashback_min_at_order numeric(10,2) CHECK (cashback_min_at_order >= 0);
-- Para pedidos já existentes e em andamento, preserva a regra vigente na migração.
UPDATE orders o SET cashback_percent_at_order=coalesce(o.cashback_percent_at_order,e.cashback_percent),
  cashback_min_at_order=coalesce(o.cashback_min_at_order,e.cashback_min_order)
FROM establishments e WHERE e.id=o.establishment_id AND o.demo_session_id IS NULL
  AND o.status IN ('preparing','on_route','arrived')
  AND (o.cashback_percent_at_order IS NULL OR o.cashback_min_at_order IS NULL);
