-- DV-04 (S4-PO-03): um pedido RF20 pendente é encerrado quando a retirada direta
-- (RF16) retira a participação. O pedido sai da fila do Coordenador com um estado
-- final próprio, sem apagar o histórico.
ALTER TABLE solicitacoes_retirada
  ADD COLUMN encerrada_por_retirada_direta BOOLEAN NOT NULL DEFAULT false,
  ADD CONSTRAINT solicitacoes_retirada_encerramento_coerente
    CHECK (NOT encerrada_por_retirada_direta OR processada_em IS NOT NULL);

-- Pedidos antigos presos: pendentes com a participação já Retirado.
-- Pela API, esse estado só surge da retirada direta (RF16) registrada depois do
-- pedido. A efetivação RF20 sempre gravou pedido e participação na mesma transação,
-- e a solicitação RF20 sempre exigiu participação Ativo. O RF16 sempre gravou com
-- ator de auditoria, e a migration 019 (auditoria) precede a 021 (pedidos).
-- Escritas fora da API (SQL manual, cópias de banco, fixtures) não deixam essa
-- auditoria. Por isso, só é encerrado o pedido cuja participação tem a transição
-- para Retirado auditada pela API e que não tem auditoria de efetivação.
-- O instante de encerramento é o da transição, nunca anterior à solicitação.
WITH retirada_auditada AS (
  SELECT a.entidade_id AS id_participacao, min(a.data_hora) AS data_hora
  FROM auditoria a
  WHERE a.entidade = 'participacoes_estudo'
    AND a.acao = 'ALTERAR_SITUACAO'
    AND a.id_usuario IS NOT NULL
    AND CASE WHEN a.detalhes IS JSON OBJECT
          THEN a.detalhes::jsonb ->> 'estado_novo' END = 'Retirado'
  GROUP BY a.entidade_id
)
UPDATE solicitacoes_retirada s
SET encerrada_por_retirada_direta = true,
    processada_em = greatest(r.data_hora, s.solicitada_em)
FROM participacoes_estudo p, retirada_auditada r
WHERE p.id_participacao = s.id_participacao
  AND r.id_participacao = p.id_participacao
  AND s.processada_em IS NULL
  AND p.status = 'Retirado'
  AND NOT EXISTS (
    SELECT 1 FROM auditoria e
    WHERE e.entidade = 'solicitacoes_retirada'
      AND e.entidade_id = s.id_solicitacao
      AND e.acao = 'EFETIVAR_RETIRADA'
  );

-- Os demais pedidos pendentes com participação que não está Ativo continuam
-- Pendente para conciliação manual. A consulta está em S4-PO-03, seção 8 (DV-04).
DO $$
DECLARE
  restantes TEXT;
BEGIN
  SELECT string_agg(s.id_solicitacao::text || ' (' || p.status || ')', ', ')
  INTO restantes
  FROM solicitacoes_retirada s
  JOIN participacoes_estudo p ON p.id_participacao = s.id_participacao
  WHERE s.processada_em IS NULL AND p.status <> 'Ativo';
  IF restantes IS NOT NULL THEN
    RAISE NOTICE 'DV-04: pedidos de retirada pendentes sem origem comprovável, mantidos para conciliação: %', restantes;
  END IF;
END $$;

CREATE OR REPLACE VIEW pedidos_retirada_api AS
SELECT s.id_solicitacao AS "requestId", c.id_estudo AS "studyId",
       s.id_participacao AS "participationId",
       CASE
         WHEN s.processada_em IS NULL THEN 'Pendente'
         WHEN s.encerrada_por_retirada_direta THEN 'Encerrada por retirada direta'
         ELSE 'Efetivada'
       END AS "requestStatus",
       s.solicitada_em AS "requestedAt", s.processada_em AS "completedAt",
       s.motivo AS reason, p.status AS "participationStatus",
       c.nome AS "participantName"
FROM solicitacoes_retirada s
JOIN participacoes_estudo p ON p.id_participacao = s.id_participacao
JOIN candidatos c ON c.id_candidato = p.id_candidato;

-- O encerramento por RF16 gera um evento próprio do pedido. A retirada continua
-- auditada uma única vez, pela mudança de situação da participação (migration 019).
CREATE OR REPLACE FUNCTION registrar_efetivacao_retirada_auditoria() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  ator UUID := NULLIF(current_setting('clinical.audit_actor_id', true), '')::uuid;
BEGIN
  IF ator IS NOT NULL
     AND OLD.processada_em IS NULL
     AND NEW.processada_em IS NOT NULL THEN
    INSERT INTO auditoria (id_usuario, acao, entidade, entidade_id, detalhes)
    VALUES (
      ator,
      CASE WHEN NEW.encerrada_por_retirada_direta
        THEN 'ENCERRAR_PEDIDO_RETIRADA' ELSE 'EFETIVAR_RETIRADA' END,
      'solicitacoes_retirada',
      NEW.id_solicitacao,
      jsonb_build_object(
        'estado_anterior', 'Pendente',
        'estado_novo', CASE WHEN NEW.encerrada_por_retirada_direta
          THEN 'Encerrada por retirada direta' ELSE 'Efetivada' END,
        'participacao_id', NEW.id_participacao,
        'solicitada_em', NEW.solicitada_em,
        'processada_em', NEW.processada_em
      )::text
    );
  END IF;
  RETURN NEW;
END;
$$;
