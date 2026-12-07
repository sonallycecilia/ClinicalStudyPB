CREATE FUNCTION registrar_transicao_auditoria() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  ator UUID := NULLIF(current_setting('clinical.audit_actor_id', true), '')::uuid;
  anterior TEXT;
  novo TEXT := COALESCE(NULLIF(TG_ARGV[2], ''), to_jsonb(NEW) ->> TG_ARGV[1]);
BEGIN
  IF TG_OP = 'UPDATE' THEN
    anterior := to_jsonb(OLD) ->> TG_ARGV[1];
  END IF;

  IF ator IS NOT NULL AND anterior IS DISTINCT FROM novo THEN
    INSERT INTO auditoria (id_usuario, acao, entidade, entidade_id, detalhes)
    VALUES (
      ator, COALESCE(TG_ARGV[3], 'ALTERAR_SITUACAO'), TG_TABLE_NAME,
      (to_jsonb(NEW) ->> TG_ARGV[0])::uuid,
      jsonb_build_object('estado_anterior', anterior, 'estado_novo', novo)::text
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER auditar_situacao_estudo
AFTER UPDATE OF status ON estudos
FOR EACH ROW EXECUTE FUNCTION registrar_transicao_auditoria('id_estudo', 'status');

CREATE TRIGGER auditar_situacao_recrutamento
AFTER UPDATE OF status_recrutamento ON candidatos
FOR EACH ROW EXECUTE FUNCTION registrar_transicao_auditoria('id_candidato', 'status_recrutamento');

CREATE TRIGGER auditar_situacao_participacao
AFTER UPDATE OF status ON participacoes_estudo
FOR EACH ROW EXECUTE FUNCTION registrar_transicao_auditoria('id_participacao', 'status');

CREATE TRIGGER auditar_situacao_visita
AFTER UPDATE OF status ON visitas
FOR EACH ROW EXECUTE FUNCTION registrar_transicao_auditoria('id_visita', 'status');

CREATE TRIGGER auditar_agendamento_visita
AFTER INSERT ON visitas
FOR EACH ROW EXECUTE FUNCTION registrar_transicao_auditoria('id_visita', 'status', '', 'AGENDAR_VISITA');

CREATE TRIGGER auditar_registro_resultado
AFTER INSERT ON resultados_avaliacao
FOR EACH ROW EXECUTE FUNCTION registrar_transicao_auditoria('id_resultado', '', 'Registrado', 'REGISTRAR_RESULTADO');
