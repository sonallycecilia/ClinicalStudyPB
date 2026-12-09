CREATE OR REPLACE VIEW pedidos_reagendamento_api AS
SELECT s.id_solicitacao AS "requestId", c.id_estudo AS "studyId",
       s.id_visita AS "scheduledVisitId", s.status AS "requestStatus",
       (v.data_agendada AT TIME ZONE 'America/Sao_Paulo')::date::text AS "scheduledDate",
       (s.data_sugerida AT TIME ZONE 'America/Sao_Paulo')::date::text AS "suggestedDate",
       s.justificativa AS reason, s.solicitada_em AS "requestedAt",
       p.id_participacao AS "participationId",
       c.nome AS "participantName", pv.nome AS "visitName"
FROM solicitacoes_visita s
JOIN visitas v ON v.id_visita = s.id_visita
JOIN visitas_previstas pv ON pv.id_visita_prevista = v.id_visita_prevista
JOIN participacoes_estudo p ON p.id_participacao = v.id_participacao
JOIN candidatos c ON c.id_candidato = p.id_candidato
WHERE s.tipo = 'Reagendamento';

CREATE OR REPLACE VIEW pedidos_retirada_api AS
SELECT s.id_solicitacao AS "requestId", c.id_estudo AS "studyId",
       s.id_participacao AS "participationId",
       CASE WHEN s.processada_em IS NULL THEN 'Pendente' ELSE 'Efetivada' END AS "requestStatus",
       s.solicitada_em AS "requestedAt", s.processada_em AS "completedAt",
       s.motivo AS reason, p.status AS "participationStatus",
       c.nome AS "participantName"
FROM solicitacoes_retirada s
JOIN participacoes_estudo p ON p.id_participacao = s.id_participacao
JOIN candidatos c ON c.id_candidato = p.id_candidato;

CREATE FUNCTION registrar_efetivacao_retirada_auditoria() RETURNS trigger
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
      'EFETIVAR_RETIRADA',
      'solicitacoes_retirada',
      NEW.id_solicitacao,
      jsonb_build_object(
        'estado_anterior', 'Pendente',
        'estado_novo', 'Efetivada',
        'participacao_id', NEW.id_participacao,
        'solicitada_em', NEW.solicitada_em,
        'processada_em', NEW.processada_em
      )::text
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER auditar_efetivacao_retirada
AFTER UPDATE OF processada_em ON solicitacoes_retirada
FOR EACH ROW EXECUTE FUNCTION registrar_efetivacao_retirada_auditoria();
