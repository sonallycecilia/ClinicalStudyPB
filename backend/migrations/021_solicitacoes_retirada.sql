CREATE TABLE solicitacoes_retirada (
  id_solicitacao UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_participacao UUID NOT NULL UNIQUE REFERENCES participacoes_estudo(id_participacao),
  motivo TEXT NOT NULL CHECK (length(trim(motivo)) BETWEEN 1 AND 2000),
  solicitada_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  processada_em TIMESTAMPTZ
);
