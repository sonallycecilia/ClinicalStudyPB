\pset footer off
SELECT version();
SELECT count(*) AS migrations_registradas, min(nome) AS primeira, max(nome) AS ultima FROM schema_migrations;
SELECT string_agg(table_name, ', ' ORDER BY table_name) AS tabelas, count(*) AS total FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';
SELECT count(*) AS usuarios FROM usuarios;
SELECT perfil, count(*) AS contas, string_agg(status, ',') AS situacoes FROM usuarios GROUP BY perfil ORDER BY perfil;
SELECT nome, email, perfil, status FROM usuarios ORDER BY perfil;
SELECT e.codigo, e.titulo, u.nome AS pesquisador, e.data_inicio, e.data_fim, e.status, e.limite_participantes, e.participantes_vinculados FROM estudos e JOIN usuarios u ON u.id_usuario = e.id_pesquisador ORDER BY e.codigo;
SELECT (SELECT count(*) FROM candidatos) AS candidatos, (SELECT count(*) FROM participacoes_estudo) AS participacoes, (SELECT count(*) FROM visitas) AS visitas, (SELECT count(*) FROM estudos_coordenadores) AS vinculos_coordenacao, (SELECT count(*) FROM sessoes) AS sessoes;
SELECT md5(string_agg(id_usuario||'|'||nome||'|'||email||'|'||perfil||'|'||status||'|'||data_criacao, ';' ORDER BY email)) AS md5_usuarios FROM usuarios;
SELECT md5(string_agg(id_estudo||'|'||codigo||'|'||titulo||'|'||status||'|'||criado_em, ';' ORDER BY codigo)) AS md5_estudos FROM estudos;
