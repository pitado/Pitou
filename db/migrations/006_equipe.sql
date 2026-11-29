-- Pitou: equipe do estabelecimento (convites e papéis) e dados de cobrança.
-- Migração aditiva: amplia os papéis permitidos, cria a tabela de convites e colunas opcionais.
-- Nenhum dado existente é alterado ou apagado. Pode ser executada mais de uma vez com segurança.

BEGIN;

-- Papéis: owner (dono, tudo), manager (gerente: tudo menos pagamento e equipe), staff (atendente: pedidos e histórico).
ALTER TABLE establishment_users DROP CONSTRAINT IF EXISTS establishment_users_role_check;
ALTER TABLE establishment_users ADD CONSTRAINT establishment_users_role_check CHECK (role IN ('owner','manager','staff'));
ALTER TABLE establishment_users ADD COLUMN IF NOT EXISTS invited_by uuid REFERENCES establishment_users(id) ON DELETE SET NULL;

-- Convites: o link leva um token aleatório; o banco guarda só o SHA-256. Vale 7 dias e só pode ser usado uma vez.
CREATE TABLE IF NOT EXISTS establishment_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  establishment_id uuid NOT NULL REFERENCES establishments(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('manager','staff')),
  token_hash text NOT NULL UNIQUE,
  created_by uuid REFERENCES establishment_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at timestamptz,
  revoked_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS establishment_invites_open_email
  ON establishment_invites (establishment_id, lower(email)) WHERE accepted_at IS NULL AND revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS establishment_invites_establishment_idx ON establishment_invites (establishment_id, created_at DESC);

-- Dados para cobrança e contato (opcionais).
ALTER TABLE establishments
  ADD COLUMN IF NOT EXISTS legal_name text,
  ADD COLUMN IF NOT EXISTS document text,
  ADD COLUMN IF NOT EXISTS contact_email text;

COMMIT;
