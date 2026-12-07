--
-- PostgreSQL database dump
--

\restrict YvI77OBN5P4b9CoCMkePtxpHsA3jSXwAXTI53FhxVP3nF2aaMvKcnUXTxtNbqVJ

-- Dumped from database version 17.11 (Debian 17.11-1.pgdg12+2)
-- Dumped by pg_dump version 17.11 (Debian 17.11-1.pgdg12+2)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: aceites_participante; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.aceites_participante (
    id_aceite uuid DEFAULT gen_random_uuid() NOT NULL,
    id_usuario uuid NOT NULL,
    id_estudo uuid NOT NULL,
    versao_termo character varying(50) NOT NULL,
    aceito_em timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
    CONSTRAINT aceites_participante_versao_termo_check CHECK ((btrim((versao_termo)::text) <> ''::text))
);


--
-- Name: atividades_visita; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.atividades_visita (
    id_atividade uuid DEFAULT gen_random_uuid() NOT NULL,
    id_visita_prevista uuid NOT NULL,
    nome character varying(150) NOT NULL,
    descricao text,
    tipo character varying(50) NOT NULL,
    ordem integer NOT NULL,
    CONSTRAINT atividades_visita_ordem_positiva CHECK ((ordem > 0))
);


--
-- Name: auditoria; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.auditoria (
    id_auditoria uuid DEFAULT gen_random_uuid() NOT NULL,
    id_usuario uuid,
    acao character varying(100) NOT NULL,
    entidade character varying(100) NOT NULL,
    entidade_id uuid,
    data_hora timestamp with time zone DEFAULT now() NOT NULL,
    detalhes text
);


--
-- Name: avaliacoes_elegibilidade; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.avaliacoes_elegibilidade (
    id_avaliacao uuid DEFAULT gen_random_uuid() NOT NULL,
    id_candidato uuid NOT NULL,
    id_criterio uuid NOT NULL,
    id_avaliador uuid NOT NULL,
    resultado character varying(20) NOT NULL,
    observacao text,
    avaliado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT avaliacoes_elegibilidade_resultado_check CHECK (((resultado)::text = ANY ((ARRAY['Atende'::character varying, 'Não atende'::character varying, 'Pendente'::character varying])::text[])))
);


--
-- Name: candidatos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.candidatos (
    id_candidato uuid DEFAULT gen_random_uuid() NOT NULL,
    id_estudo uuid NOT NULL,
    id_usuario uuid,
    nome character varying(150) NOT NULL,
    email character varying(254),
    status_recrutamento character varying(25) DEFAULT 'Em avaliação'::character varying NOT NULL,
    cadastrado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT candidatos_status_recrutamento_check CHECK (((status_recrutamento)::text = ANY ((ARRAY['Novo'::character varying, 'Em avaliação'::character varying, 'Elegível'::character varying, 'Inelegível'::character varying, 'Incluído'::character varying, 'Desistiu'::character varying])::text[])))
);


--
-- Name: consentimentos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.consentimentos (
    id_consentimento uuid DEFAULT gen_random_uuid() NOT NULL,
    id_candidato uuid NOT NULL,
    status character varying(20) NOT NULL,
    versao_termo character varying(50) NOT NULL,
    registrado_em timestamp with time zone DEFAULT now() NOT NULL,
    id_registrado_por uuid NOT NULL,
    observacao text,
    CONSTRAINT consentimentos_status_check CHECK (((status)::text = ANY ((ARRAY['Registrado'::character varying, 'Recusado'::character varying, 'Revogado'::character varying])::text[])))
);


--
-- Name: criterios_elegibilidade; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.criterios_elegibilidade (
    id_criterio uuid DEFAULT gen_random_uuid() NOT NULL,
    id_estudo uuid NOT NULL,
    tipo character varying(15) NOT NULL,
    descricao text NOT NULL,
    ativo boolean DEFAULT true NOT NULL,
    CONSTRAINT criterios_elegibilidade_tipo_check CHECK (((tipo)::text = ANY ((ARRAY['Inclusão'::character varying, 'Exclusão'::character varying])::text[])))
);


--
-- Name: estudos; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.estudos (
    id_estudo uuid DEFAULT gen_random_uuid() NOT NULL,
    codigo character varying(20) NOT NULL,
    titulo character varying(200) NOT NULL,
    objetivo text NOT NULL,
    id_pesquisador uuid NOT NULL,
    data_inicio date NOT NULL,
    data_fim date NOT NULL,
    limite_participantes integer NOT NULL,
    participantes_vinculados integer DEFAULT 0 NOT NULL,
    tipo character varying(40) DEFAULT 'Estudo observacional'::character varying NOT NULL,
    simbolo character varying(20) DEFAULT 'activity'::character varying NOT NULL,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    status character varying(20) DEFAULT 'planejamento'::character varying NOT NULL,
    CONSTRAINT estudos_datas_validas CHECK ((data_fim >= data_inicio)),
    CONSTRAINT estudos_limite_participantes_check CHECK ((limite_participantes >= 1)),
    CONSTRAINT estudos_objetivo_check CHECK ((char_length(btrim(objetivo)) >= 8)),
    CONSTRAINT estudos_participantes_no_limite CHECK ((participantes_vinculados <= limite_participantes)),
    CONSTRAINT estudos_participantes_vinculados_check CHECK ((participantes_vinculados >= 0)),
    CONSTRAINT estudos_simbolo_check CHECK (((simbolo)::text = ANY ((ARRAY['moon'::character varying, 'heart'::character varying, 'activity'::character varying])::text[]))),
    CONSTRAINT estudos_status_check CHECK (((status)::text = ANY ((ARRAY['planejamento'::character varying, 'recrutamento'::character varying, 'execução'::character varying, 'encerrado'::character varying])::text[]))),
    CONSTRAINT estudos_tipo_check CHECK (((tipo)::text = ANY ((ARRAY['Estudo observacional'::character varying, 'Estudo longitudinal'::character varying])::text[]))),
    CONSTRAINT estudos_titulo_check CHECK ((char_length(btrim((titulo)::text)) >= 3))
);


--
-- Name: estudos_codigo_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.estudos_codigo_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: participacoes_estudo; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.participacoes_estudo (
    id_participacao uuid DEFAULT gen_random_uuid() NOT NULL,
    id_candidato uuid NOT NULL,
    data_inclusao date DEFAULT CURRENT_DATE NOT NULL,
    status character varying(20) DEFAULT 'Ativo'::character varying NOT NULL,
    data_retirada date,
    motivo_retirada text,
    CONSTRAINT participacoes_datas_validas CHECK (((data_retirada IS NULL) OR (data_retirada >= data_inclusao))),
    CONSTRAINT participacoes_estudo_status_check CHECK (((status)::text = ANY ((ARRAY['Ativo'::character varying, 'Retirado'::character varying, 'Concluído'::character varying])::text[]))),
    CONSTRAINT participacoes_retirada_coerente CHECK (((((status)::text = 'Retirado'::text) AND (data_retirada IS NOT NULL)) OR (((status)::text <> 'Retirado'::text) AND (data_retirada IS NULL))))
);


--
-- Name: resultados_avaliacao; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.resultados_avaliacao (
    id_resultado uuid DEFAULT gen_random_uuid() NOT NULL,
    id_visita uuid NOT NULL,
    id_atividade uuid NOT NULL,
    id_registrado_por uuid NOT NULL,
    valor_ficticio text,
    unidade character varying(50),
    observacao text,
    registrado_em timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schema_migrations (
    nome text NOT NULL,
    checksum text NOT NULL,
    aplicada_em timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: sessoes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.sessoes (
    id_sessao uuid NOT NULL,
    id_usuario uuid NOT NULL,
    expira_em timestamp with time zone NOT NULL,
    criada_em timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: solicitacoes_visita; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.solicitacoes_visita (
    id_solicitacao uuid DEFAULT gen_random_uuid() NOT NULL,
    id_visita uuid NOT NULL,
    id_usuario uuid NOT NULL,
    tipo character varying(25) NOT NULL,
    status character varying(20) DEFAULT 'Pendente'::character varying NOT NULL,
    solicitada_em timestamp with time zone DEFAULT now() NOT NULL,
    justificativa text,
    observacao_resposta text,
    CONSTRAINT solicitacoes_visita_status_check CHECK (((status)::text = ANY ((ARRAY['Pendente'::character varying, 'Aceita'::character varying, 'Recusada'::character varying, 'Cancelada'::character varying])::text[]))),
    CONSTRAINT solicitacoes_visita_tipo_check CHECK (((tipo)::text = ANY ((ARRAY['Confirmação'::character varying, 'Reagendamento'::character varying])::text[])))
);


--
-- Name: usuarios; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.usuarios (
    id_usuario uuid DEFAULT gen_random_uuid() NOT NULL,
    nome character varying(200) NOT NULL,
    email character varying(254) NOT NULL,
    telefone character varying(30),
    senha_hash text NOT NULL,
    senha_salt text NOT NULL,
    perfil character varying(30) NOT NULL,
    status character varying(10) DEFAULT 'Ativo'::character varying NOT NULL,
    data_criacao timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT usuarios_email_check CHECK ((((email)::text = lower(btrim((email)::text))) AND ((email)::text <> ''::text))),
    CONSTRAINT usuarios_nome_check CHECK ((char_length(btrim((nome)::text)) >= 3)),
    CONSTRAINT usuarios_perfil_check CHECK (((perfil)::text = ANY ((ARRAY['Administrador'::character varying, 'Pesquisador'::character varying, 'Coordenador'::character varying, 'Participante'::character varying])::text[]))),
    CONSTRAINT usuarios_senha_hash_check CHECK ((senha_hash <> ''::text)),
    CONSTRAINT usuarios_senha_salt_check CHECK ((senha_salt <> ''::text)),
    CONSTRAINT usuarios_status_check CHECK (((status)::text = ANY ((ARRAY['Ativo'::character varying, 'Inativo'::character varying])::text[])))
);


--
-- Name: visitas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.visitas (
    id_visita uuid DEFAULT gen_random_uuid() NOT NULL,
    id_participacao uuid NOT NULL,
    id_visita_prevista uuid NOT NULL,
    data_agendada timestamp with time zone NOT NULL,
    data_realizacao timestamp with time zone,
    status character varying(20) DEFAULT 'Agendada'::character varying NOT NULL,
    observacao text,
    criado_em timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT visitas_realizacao_coerente CHECK ((((status)::text <> 'Realizada'::text) OR (data_realizacao IS NOT NULL))),
    CONSTRAINT visitas_status_check CHECK (((status)::text = ANY ((ARRAY['Agendada'::character varying, 'Realizada'::character varying, 'Ausente'::character varying, 'Cancelada'::character varying])::text[])))
);


--
-- Name: visitas_previstas; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.visitas_previstas (
    id_visita_prevista uuid DEFAULT gen_random_uuid() NOT NULL,
    id_estudo uuid NOT NULL,
    nome character varying(150) NOT NULL,
    ordem integer NOT NULL,
    intervalo_dias integer,
    descricao text,
    CONSTRAINT visitas_previstas_intervalo_dias_check CHECK (((intervalo_dias IS NULL) OR (intervalo_dias >= 0))),
    CONSTRAINT visitas_previstas_ordem_check CHECK ((ordem > 0))
);


--
-- Name: aceites_participante aceites_participante_conta_estudo_versao_unico; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.aceites_participante
    ADD CONSTRAINT aceites_participante_conta_estudo_versao_unico UNIQUE (id_usuario, id_estudo, versao_termo);


--
-- Name: aceites_participante aceites_participante_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.aceites_participante
    ADD CONSTRAINT aceites_participante_pkey PRIMARY KEY (id_aceite);


--
-- Name: atividades_visita atividades_visita_ordem_unica; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.atividades_visita
    ADD CONSTRAINT atividades_visita_ordem_unica UNIQUE (id_visita_prevista, ordem);


--
-- Name: atividades_visita atividades_visita_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.atividades_visita
    ADD CONSTRAINT atividades_visita_pkey PRIMARY KEY (id_atividade);


--
-- Name: auditoria auditoria_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auditoria
    ADD CONSTRAINT auditoria_pkey PRIMARY KEY (id_auditoria);


--
-- Name: avaliacoes_elegibilidade avaliacoes_candidato_criterio_unico; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.avaliacoes_elegibilidade
    ADD CONSTRAINT avaliacoes_candidato_criterio_unico UNIQUE (id_candidato, id_criterio);


--
-- Name: avaliacoes_elegibilidade avaliacoes_elegibilidade_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.avaliacoes_elegibilidade
    ADD CONSTRAINT avaliacoes_elegibilidade_pkey PRIMARY KEY (id_avaliacao);


--
-- Name: candidatos candidatos_estudo_id_unico; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.candidatos
    ADD CONSTRAINT candidatos_estudo_id_unico UNIQUE (id_estudo, id_candidato);


--
-- Name: candidatos candidatos_estudo_usuario_unico; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.candidatos
    ADD CONSTRAINT candidatos_estudo_usuario_unico UNIQUE (id_estudo, id_usuario);


--
-- Name: candidatos candidatos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.candidatos
    ADD CONSTRAINT candidatos_pkey PRIMARY KEY (id_candidato);


--
-- Name: consentimentos consentimentos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.consentimentos
    ADD CONSTRAINT consentimentos_pkey PRIMARY KEY (id_consentimento);


--
-- Name: criterios_elegibilidade criterios_elegibilidade_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.criterios_elegibilidade
    ADD CONSTRAINT criterios_elegibilidade_pkey PRIMARY KEY (id_criterio);


--
-- Name: estudos estudos_codigo_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estudos
    ADD CONSTRAINT estudos_codigo_key UNIQUE (codigo);


--
-- Name: estudos estudos_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estudos
    ADD CONSTRAINT estudos_pkey PRIMARY KEY (id_estudo);


--
-- Name: participacoes_estudo participacoes_estudo_id_candidato_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.participacoes_estudo
    ADD CONSTRAINT participacoes_estudo_id_candidato_key UNIQUE (id_candidato);


--
-- Name: participacoes_estudo participacoes_estudo_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.participacoes_estudo
    ADD CONSTRAINT participacoes_estudo_pkey PRIMARY KEY (id_participacao);


--
-- Name: resultados_avaliacao resultados_avaliacao_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resultados_avaliacao
    ADD CONSTRAINT resultados_avaliacao_pkey PRIMARY KEY (id_resultado);


--
-- Name: resultados_avaliacao resultados_visita_atividade_unico; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resultados_avaliacao
    ADD CONSTRAINT resultados_visita_atividade_unico UNIQUE (id_visita, id_atividade);


--
-- Name: schema_migrations schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schema_migrations
    ADD CONSTRAINT schema_migrations_pkey PRIMARY KEY (nome);


--
-- Name: sessoes sessoes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessoes
    ADD CONSTRAINT sessoes_pkey PRIMARY KEY (id_sessao);


--
-- Name: solicitacoes_visita solicitacoes_visita_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitacoes_visita
    ADD CONSTRAINT solicitacoes_visita_pkey PRIMARY KEY (id_solicitacao);


--
-- Name: usuarios usuarios_email_unico; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_email_unico UNIQUE (email);


--
-- Name: usuarios usuarios_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.usuarios
    ADD CONSTRAINT usuarios_pkey PRIMARY KEY (id_usuario);


--
-- Name: visitas visitas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitas
    ADD CONSTRAINT visitas_pkey PRIMARY KEY (id_visita);


--
-- Name: visitas_previstas visitas_previstas_estudo_id_unico; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitas_previstas
    ADD CONSTRAINT visitas_previstas_estudo_id_unico UNIQUE (id_estudo, id_visita_prevista);


--
-- Name: visitas_previstas visitas_previstas_ordem_unica; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitas_previstas
    ADD CONSTRAINT visitas_previstas_ordem_unica UNIQUE (id_estudo, ordem);


--
-- Name: visitas_previstas visitas_previstas_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitas_previstas
    ADD CONSTRAINT visitas_previstas_pkey PRIMARY KEY (id_visita_prevista);


--
-- Name: auditoria_usuario_data_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX auditoria_usuario_data_idx ON public.auditoria USING btree (id_usuario, data_hora DESC);


--
-- Name: avaliacoes_candidato_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX avaliacoes_candidato_idx ON public.avaliacoes_elegibilidade USING btree (id_candidato);


--
-- Name: candidatos_estudo_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX candidatos_estudo_status_idx ON public.candidatos USING btree (id_estudo, status_recrutamento);


--
-- Name: consentimentos_candidato_data_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX consentimentos_candidato_data_idx ON public.consentimentos USING btree (id_candidato, registrado_em DESC);


--
-- Name: criterios_estudo_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX criterios_estudo_idx ON public.criterios_elegibilidade USING btree (id_estudo);


--
-- Name: estudos_data_inicio_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX estudos_data_inicio_idx ON public.estudos USING btree (data_inicio);


--
-- Name: estudos_pesquisador_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX estudos_pesquisador_idx ON public.estudos USING btree (id_pesquisador);


--
-- Name: participacoes_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX participacoes_status_idx ON public.participacoes_estudo USING btree (status);


--
-- Name: resultados_visita_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX resultados_visita_idx ON public.resultados_avaliacao USING btree (id_visita);


--
-- Name: sessoes_expiracao_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sessoes_expiracao_idx ON public.sessoes USING btree (expira_em);


--
-- Name: sessoes_usuario_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX sessoes_usuario_idx ON public.sessoes USING btree (id_usuario);


--
-- Name: solicitacoes_status_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX solicitacoes_status_idx ON public.solicitacoes_visita USING btree (status, solicitada_em);


--
-- Name: visitas_participacao_data_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX visitas_participacao_data_idx ON public.visitas USING btree (id_participacao, data_agendada);


--
-- Name: visitas_previstas_estudo_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX visitas_previstas_estudo_idx ON public.visitas_previstas USING btree (id_estudo);


--
-- Name: visitas_status_data_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX visitas_status_data_idx ON public.visitas USING btree (status, data_agendada);


--
-- Name: aceites_participante aceites_participante_id_estudo_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.aceites_participante
    ADD CONSTRAINT aceites_participante_id_estudo_fkey FOREIGN KEY (id_estudo) REFERENCES public.estudos(id_estudo);


--
-- Name: aceites_participante aceites_participante_id_usuario_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.aceites_participante
    ADD CONSTRAINT aceites_participante_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES public.usuarios(id_usuario);


--
-- Name: atividades_visita atividades_visita_id_visita_prevista_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.atividades_visita
    ADD CONSTRAINT atividades_visita_id_visita_prevista_fkey FOREIGN KEY (id_visita_prevista) REFERENCES public.visitas_previstas(id_visita_prevista) ON DELETE CASCADE;


--
-- Name: auditoria auditoria_id_usuario_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.auditoria
    ADD CONSTRAINT auditoria_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES public.usuarios(id_usuario) ON DELETE SET NULL;


--
-- Name: avaliacoes_elegibilidade avaliacoes_elegibilidade_id_avaliador_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.avaliacoes_elegibilidade
    ADD CONSTRAINT avaliacoes_elegibilidade_id_avaliador_fkey FOREIGN KEY (id_avaliador) REFERENCES public.usuarios(id_usuario);


--
-- Name: avaliacoes_elegibilidade avaliacoes_elegibilidade_id_candidato_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.avaliacoes_elegibilidade
    ADD CONSTRAINT avaliacoes_elegibilidade_id_candidato_fkey FOREIGN KEY (id_candidato) REFERENCES public.candidatos(id_candidato) ON DELETE CASCADE;


--
-- Name: avaliacoes_elegibilidade avaliacoes_elegibilidade_id_criterio_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.avaliacoes_elegibilidade
    ADD CONSTRAINT avaliacoes_elegibilidade_id_criterio_fkey FOREIGN KEY (id_criterio) REFERENCES public.criterios_elegibilidade(id_criterio);


--
-- Name: candidatos candidatos_id_estudo_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.candidatos
    ADD CONSTRAINT candidatos_id_estudo_fkey FOREIGN KEY (id_estudo) REFERENCES public.estudos(id_estudo);


--
-- Name: candidatos candidatos_id_usuario_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.candidatos
    ADD CONSTRAINT candidatos_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES public.usuarios(id_usuario) ON DELETE SET NULL;


--
-- Name: consentimentos consentimentos_id_candidato_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.consentimentos
    ADD CONSTRAINT consentimentos_id_candidato_fkey FOREIGN KEY (id_candidato) REFERENCES public.candidatos(id_candidato) ON DELETE CASCADE;


--
-- Name: consentimentos consentimentos_id_registrado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.consentimentos
    ADD CONSTRAINT consentimentos_id_registrado_por_fkey FOREIGN KEY (id_registrado_por) REFERENCES public.usuarios(id_usuario);


--
-- Name: criterios_elegibilidade criterios_elegibilidade_id_estudo_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.criterios_elegibilidade
    ADD CONSTRAINT criterios_elegibilidade_id_estudo_fkey FOREIGN KEY (id_estudo) REFERENCES public.estudos(id_estudo) ON DELETE CASCADE;


--
-- Name: estudos estudos_id_pesquisador_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.estudos
    ADD CONSTRAINT estudos_id_pesquisador_fkey FOREIGN KEY (id_pesquisador) REFERENCES public.usuarios(id_usuario) ON DELETE RESTRICT;


--
-- Name: participacoes_estudo participacoes_estudo_id_candidato_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.participacoes_estudo
    ADD CONSTRAINT participacoes_estudo_id_candidato_fkey FOREIGN KEY (id_candidato) REFERENCES public.candidatos(id_candidato);


--
-- Name: resultados_avaliacao resultados_avaliacao_id_atividade_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resultados_avaliacao
    ADD CONSTRAINT resultados_avaliacao_id_atividade_fkey FOREIGN KEY (id_atividade) REFERENCES public.atividades_visita(id_atividade);


--
-- Name: resultados_avaliacao resultados_avaliacao_id_registrado_por_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resultados_avaliacao
    ADD CONSTRAINT resultados_avaliacao_id_registrado_por_fkey FOREIGN KEY (id_registrado_por) REFERENCES public.usuarios(id_usuario);


--
-- Name: resultados_avaliacao resultados_avaliacao_id_visita_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.resultados_avaliacao
    ADD CONSTRAINT resultados_avaliacao_id_visita_fkey FOREIGN KEY (id_visita) REFERENCES public.visitas(id_visita) ON DELETE CASCADE;


--
-- Name: sessoes sessoes_id_usuario_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.sessoes
    ADD CONSTRAINT sessoes_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES public.usuarios(id_usuario) ON DELETE CASCADE;


--
-- Name: solicitacoes_visita solicitacoes_visita_id_usuario_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitacoes_visita
    ADD CONSTRAINT solicitacoes_visita_id_usuario_fkey FOREIGN KEY (id_usuario) REFERENCES public.usuarios(id_usuario);


--
-- Name: solicitacoes_visita solicitacoes_visita_id_visita_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.solicitacoes_visita
    ADD CONSTRAINT solicitacoes_visita_id_visita_fkey FOREIGN KEY (id_visita) REFERENCES public.visitas(id_visita) ON DELETE CASCADE;


--
-- Name: visitas visitas_id_participacao_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitas
    ADD CONSTRAINT visitas_id_participacao_fkey FOREIGN KEY (id_participacao) REFERENCES public.participacoes_estudo(id_participacao);


--
-- Name: visitas visitas_id_visita_prevista_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitas
    ADD CONSTRAINT visitas_id_visita_prevista_fkey FOREIGN KEY (id_visita_prevista) REFERENCES public.visitas_previstas(id_visita_prevista);


--
-- Name: visitas_previstas visitas_previstas_id_estudo_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.visitas_previstas
    ADD CONSTRAINT visitas_previstas_id_estudo_fkey FOREIGN KEY (id_estudo) REFERENCES public.estudos(id_estudo) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict YvI77OBN5P4b9CoCMkePtxpHsA3jSXwAXTI53FhxVP3nF2aaMvKcnUXTxtNbqVJ

