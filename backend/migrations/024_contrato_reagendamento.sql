CREATE VIEW pedidos_reagendamento_api AS
SELECT s.id_solicitacao AS "requestId", c.id_estudo AS "studyId",
       s.id_visita AS "scheduledVisitId", s.status AS "requestStatus",
       (v.data_agendada AT TIME ZONE 'America/Sao_Paulo')::date::text AS "scheduledDate",
       (s.data_sugerida AT TIME ZONE 'America/Sao_Paulo')::date::text AS "suggestedDate",
       s.justificativa AS reason, s.solicitada_em AS "requestedAt"
FROM solicitacoes_visita s
JOIN visitas v ON v.id_visita = s.id_visita
JOIN participacoes_estudo p ON p.id_participacao = v.id_participacao
JOIN candidatos c ON c.id_candidato = p.id_candidato
WHERE s.tipo = 'Reagendamento';
