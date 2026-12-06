-- Entrada do entregador pelo app: o estabelecimento gera um código de 6 dígitos (vale 24 h, uma vez)
-- e o entregador entra no app com o telefone cadastrado e esse código.
BEGIN;
ALTER TABLE couriers ADD COLUMN IF NOT EXISTS app_code_hash text;
ALTER TABLE couriers ADD COLUMN IF NOT EXISTS app_code_expires_at timestamptz;
CREATE TABLE IF NOT EXISTS courier_login_rate (
  ip_hash text NOT NULL,
  bucket bigint NOT NULL,
  attempts integer NOT NULL DEFAULT 1,
  PRIMARY KEY (ip_hash, bucket)
);
COMMIT;
