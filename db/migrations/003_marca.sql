-- Pitou: marca do estabelecimento (logo, cores, fundo, fonte e recado para o cliente).
-- Migração aditiva: só cria colunas e uma tabela. Nenhum dado existente é alterado ou apagado.
-- Pode ser executada mais de uma vez com segurança.

BEGIN;

ALTER TABLE establishments
  -- Recado curto que aparece para o cliente na tela de acompanhamento do pedido.
  ADD COLUMN IF NOT EXISTS customer_message text,
  -- Aparência escolhida na aba "Sua marca": { bg, pattern, font, corners, bg_image }. Vazio = estilo padrão do Pitou.
  ADD COLUMN IF NOT EXISTS theme jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Imagens enviadas pelo painel (já reduzidas no navegador): logo e imagem de fundo.
-- Servidas em /api/marca/<id>/<kind>. Ficam fora de establishments para não pesar nas consultas do painel.
CREATE TABLE IF NOT EXISTS establishment_images (
  establishment_id uuid NOT NULL REFERENCES establishments(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('logo','fundo')),
  mime text NOT NULL,
  data text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (establishment_id, kind)
);

COMMIT;
