-- Aceite de acesso Mobile (S3C-BE-05), independente do consentimento RF10.
-- Nenhum registro anterior é convertido em aceite.
CREATE TABLE aceites_participante (
  id_aceite UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  id_usuario UUID NOT NULL REFERENCES usuarios(id_usuario),
  id_estudo UUID NOT NULL REFERENCES estudos(id_estudo),
  versao_termo VARCHAR(50) NOT NULL CHECK (btrim(versao_termo) <> ''),
  aceito_em TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT aceites_participante_conta_estudo_versao_unico
    UNIQUE (id_usuario, id_estudo, versao_termo)
);
