ALTER TABLE solicitacoes_retirada ALTER COLUMN motivo DROP NOT NULL;

CREATE VIEW pedidos_retirada_api AS
SELECT s.id_solicitacao AS "requestId", c.id_estudo AS "studyId",
       s.id_participacao AS "participationId",
       CASE WHEN s.processada_em IS NULL THEN 'Pendente' ELSE 'Efetivada' END AS "requestStatus",
       s.solicitada_em AS "requestedAt", s.processada_em AS "completedAt",
       s.motivo AS reason, p.status AS "participationStatus"
FROM solicitacoes_retirada s
JOIN participacoes_estudo p ON p.id_participacao = s.id_participacao
JOIN candidatos c ON c.id_candidato = p.id_candidato;
