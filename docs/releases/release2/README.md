# ClinicalStudyPB — Release 2

- **Período:** 10/11/2026 a 07/12/2026, com integração e regressão estendidas até 11/12/2026
- **Sprints:** 3 (10–23/11) e 4 (24/11–07/12)
- **Escopo funcional:** RF12 a RF22, mais os sete PBIs corretivos S3C
- **Situação em 11/12/2026:** RF12–RF22 implementados e integrados à API. RF21 e RF22 têm aceite na Web. RF19 e RF20 continuam **pendentes de aceite no app** até a execução dos passos 1 a 4 da [S4-PO-08](./sprint04/S4-PO-08-roteiro-e-aceite.md) no SHA candidato à release. A tag `release2` e a GitHub Release ainda não foram criadas (seção 8).
- **Referência de código:** `origin/main` `181fa5f` (10/12/2026, merge do PR #62). As correções DV-01 e DV-04 estão na branch `fix/s4-dv01-dv04`, ainda sem PR. O SHA candidato será o commit da `main` depois desse merge.

## 1. Apresentação do projeto

O ClinicalStudyPB — Sistema de Gestão de Estudos Clínicos é um projeto acadêmico da disciplina de Engenharia de Software II (2026.2). O sistema apoia o ciclo operacional de estudos clínicos com dados fictícios e não realiza diagnóstico nem decisão clínica automatizada.

A Release 1 (RF01–RF11) entregou usuários, autenticação, estudos e recrutamento na aplicação web. A **Release 2 — Acompanhamento e Mobile** cobre o que acontece depois da inclusão do participante:

- **Acompanhamento (RF12–RF16):** agendamento de visitas, situação das visitas, resultados das avaliações, histórico e retirada.
- **Aplicativo do participante (RF17–RF20):** consulta de estudos e visitas, confirmação de presença, reagendamento e retirada voluntária.
- **Monitoramento (RF21–RF22):** painel e relatório por estudo.

O planejamento da Sprint 3 definiu RF12–RF18; o da Sprint 4 definiu RF19–RF22 e os sete PBIs corretivos S3C. Os relatórios, testes e PRs referenciados neste README documentam a execução. O aceite no app de RF19 e RF20 continua pendente.

As funções, tarefas e estimativas por sprint abaixo reproduzem os planejamentos versionados. São atribuições e previsões, não prova de execução. A execução só é declarada quando há PR, relatório ou evidência registrada no repositório.

| Perfil | Funcionalidades e acesso ao fim da Release 2 |
|---|---|
| Administrador | Gestão de usuários e perfis da Release 1. Cria a conta Participante e vincula ou desvincula o Coordenador de cada estudo (`/administracao/coordenadores`). Não acessa as rotas de acompanhamento. |
| Pesquisador | Nos estudos próprios, consulta as visitas agendadas, registra os resultados fictícios (RF14), consulta o histórico (RF15) e o relatório por estudo (RF22, em `/pesquisador/relatorios`). Numa visita prevista que já tem agendamento, edita apenas nome, intervalo e descrição; ordem e atividades ficam bloqueadas. Estudos encerrados ficam somente para leitura. |
| Coordenador | Atua apenas nos estudos a que está vinculado. Seleciona a conta Participante no cadastro do candidato. Agenda visitas (RF12), atualiza a situação (RF13), consulta resultados e histórico (RF15) e registra a retirada (RF16). Decide pedidos de reagendamento e efetiva pedidos de retirada (`/coordenador/reagendamentos`, RF19 e RF20). Consulta o painel (RF21, `/coordenador/painel`) e o relatório (RF22, `/coordenador/relatorios`). |
| Participante | Usa o aplicativo mobile, que tem login exclusivo do perfil e sessão em armazenamento seguro. Aceita o termo de cada estudo no primeiro acesso. Consulta os próprios estudos (RF17) e visitas (RF18), confirma presença e pede reagendamento (RF19) e solicita a retirada voluntária (RF20). |

As permissões por perfil estão na [Matriz de acesso RF12–RF18](./Sprint03/matriz-acesso-e-identificacao-participante-rf12-rf18.md), nas [regras do Coordenador da S4-PO-01](./sprint04/contratos-api-rf19-rf22.md#regras-do-coordenador) e na [contingência do Coordenador](./sprint04/cont-s4-contingencia-coordenador.md).

### Papéis planejados e rotação

Os papéis e a rotação seguem os planejamentos da [Sprint 3](./Sprint03/planejamento.md#3-equipe-e-responsabilidades) e da [Sprint 4](./sprint04/planejamento.md#2-equipe-papéis-e-capacidade-refatorada); a tabela registra a alocação prevista.

| Integrante | Sprint 3 | Sprint 4 |
|---|---|---|
| Letícia | QA / DevOps | Líder técnica / gerente e PO: contratos, decisão dos pedidos e release |
| Zeton | Líder técnico / Gerente | QA / DevOps: CI, E2E, cobertura e rastreabilidade |
| Laryssa | Backend | Mobile: termo, sessão e ações do participante |
| Lethycia | Mobile | Backend: regras, persistência, autorização e testes da API |
| Marcella | Web 1 — estudos, protocolos e usuários | Web 2 — recrutamento, painel, pedidos e relatório |
| Sonally | Web 2 — recrutamento, visitas e relatórios | Web 1 — Admin, protocolo, visitas e regressão |

## 2. Arquitetura do sistema

A arquitetura da Release 1 foi mantida: Web e Mobile acessam o PostgreSQL somente pela API REST NestJS. As mudanças da Release 2 ficam no acompanhamento, nos pedidos do participante e no monitoramento:

- **Aplicação web:** React 19 e TypeScript com Vite. Atende Administrador, Pesquisador e Coordenador.
  - Sprint 3: `/coordenador/participantes`, `/coordenador/visitas` e as seções de visitas e histórico na página de estudos do Pesquisador. Clientes HTTP em `web/src/visits/` e `web/src/participants/`.
  - Sprint 4: `/administracao/coordenadores`, `/coordenador/reagendamentos` (pedidos RF19 e RF20), `/coordenador/painel` (RF21), `/coordenador/relatorios` e `/pesquisador/relatorios` (RF22). Clientes em `web/src/monitoring/`.
- **Aplicativo mobile:** React Native com Expo SDK 58 e Expo Router, exclusivo do perfil Participante. O `AuthContext` valida a sessão com `GET /auth/me` e guarda o token em `expo-secure-store`. Na Sprint 4, o app ganhou o termo por estudo (`/me/consents`), a confirmação e o reagendamento de visitas e a solicitação de retirada, todos pela API real. Os adaptadores de demonstração foram removidos (S4-MOB-05).
- **Backend/API:** NestJS em TypeScript, com sessões, autorização por perfil (`AccessTokenGuard`, `RolesGuard`), validação por DTO e SQL parametrizado.
  - Sprint 3: `ParticipantVisitsController` (E01–E08), `ParticipantSelfServiceController` (E09–E10) e `GET /studies/acompanhamento`.
  - Sprint 4: rotas de pedidos, painel e relatório (seção 7), vínculo Coordenador–estudo verificado em cada operação e auditoria transacional das mudanças de situação.
- **Banco de dados:** PostgreSQL 17 com driver `pg` e migrations SQL, sem ORM. A Release 2 acrescentou as migrations 017 a 027:
  - ordem das atividades;
  - aceites por estudo;
  - auditoria por trigger;
  - pedidos de reagendamento e retirada e suas views de contrato;
  - vínculo e unicidade do Coordenador por estudo;
  - encerramento do pedido de retirada pela retirada direta (027, branch `fix/s4-dv01-dv04`).

Autorização e isolamento de dados são aplicados no backend. O participante é identificado pelo token da sessão, nunca por identificadores enviados pelo cliente.

Detalhes de integração estão em [Arquitetura e integração](../release1/arquitetura-e-integracao.md), nos [diagramas RF12–RF18](./Sprint03/diagramas-arquitetura-sequencia-rf12-rf18.md) e na [S4-PO-03](./sprint04/S4-PO-03-arquitetura-e-diagramas.md).

### 2.1 Diagramas

Diagramas atualizados na S4-PO-03 a partir de `origin/main` (`181fa5f`). Casos de uso, estados dos pedidos, sequências completas de RF19 e RF20, mudanças desde a Release 1 e divergências estão em [S4-PO-03 · Arquitetura e diagramas](./sprint04/S4-PO-03-arquitetura-e-diagramas.md).

#### 2.1.1 Diagrama de arquitetura

```mermaid
flowchart TB
    subgraph CLIENTES["Clientes"]
        WEB["Aplicação Web<br/>React + Vite<br/>Administrador, Pesquisador, Coordenador"]
        MOBILE["Aplicativo Mobile<br/>React Native + Expo<br/>Participante"]
    end

    subgraph API["Backend — API REST NestJS"]
        GUARD["AccessTokenGuard + RolesGuard<br/>sessão ativa e perfil"]
        AUTH["Autenticação e sessões<br/>/auth/*"]
        ADMIN["Usuários e vínculo do Coordenador<br/>/users, /admin/studies, /studies/:id/coordinators"]
        STUDY["Estudos, critérios e visitas previstas<br/>/studies, X02/X03"]
        RECRUIT["Recrutamento e inclusão<br/>RF08–RF11"]
        FOLLOW["Acompanhamento<br/>E01–E08 — RF12–RF16"]
        REQUESTS["Decisão dos pedidos<br/>RF19–RF20 — reschedule-requests, withdrawal-requests"]
        MONITOR["Painel e relatório<br/>RF21–RF22 — dashboard, report"]
        SELF["Autoatendimento do participante — /me<br/>RF17–RF20 e aceite de acesso"]
        ACCESS["Regra de acesso por estudo<br/>vínculo vigente e fase (V1–V4)"]
        DOCS["Swagger / OpenAPI<br/>/api"]
    end

    subgraph DATA["Persistência"]
        DB[("PostgreSQL 17<br/>27 migrations, views de pedidos<br/>e auditoria por trigger")]
    end

    WEB -- "HTTP + Bearer" --> GUARD
    MOBILE -- "HTTP + Bearer<br/>token em SecureStore" --> GUARD
    GUARD --> AUTH
    GUARD --> ADMIN
    GUARD --> STUDY
    GUARD --> RECRUIT
    GUARD --> FOLLOW
    GUARD --> REQUESTS
    GUARD --> MONITOR
    GUARD --> SELF
    STUDY --> ACCESS
    RECRUIT --> ACCESS
    FOLLOW --> ACCESS
    REQUESTS --> ACCESS
    MONITOR --> ACCESS

    AUTH --> DB
    ADMIN --> DB
    ACCESS --> DB
    STUDY --> DB
    RECRUIT --> DB
    FOLLOW --> DB
    REQUESTS --> DB
    MONITOR --> DB
    SELF --> DB
```

#### 2.1.2 Modelo de dados do acompanhamento e dos pedidos

O diagrama mostra as tabelas usadas por RF12–RF22 e pelo vínculo do Coordenador. O modelo completo está na [documentação do banco de dados](../release1/sprint01/banco_de_dados/README-BD.md).

```mermaid
erDiagram
    usuarios ||--o{ candidatos : "id_usuario (obrigatório em novos cadastros)"
    usuarios ||--o{ estudos_coordenadores : coordena
    estudos ||--o| estudos_coordenadores : "0 ou 1 vigente (V1)"
    estudos ||--o{ candidatos : possui
    candidatos ||--o| participacoes_estudo : "id_candidato (único)"
    estudos ||--o{ visitas_previstas : define
    visitas_previstas ||--o{ atividades_visita : contém
    participacoes_estudo ||--o{ visitas : agenda
    visitas_previstas ||--o{ visitas : referencia
    visitas ||--o{ resultados_avaliacao : registra
    atividades_visita ||--o{ resultados_avaliacao : avalia
    visitas ||--o{ solicitacoes_visita : "confirmação e reagendamento (RF19)"
    participacoes_estudo ||--o| solicitacoes_retirada : "retirada voluntária (RF20)"

    estudos_coordenadores {
        uuid id_estudo PK, FK "índice único por estudo"
        uuid id_coordenador PK, FK
    }
    participacoes_estudo {
        uuid id_participacao PK
        uuid id_candidato FK
        date data_inclusao
        varchar status "Ativo | Retirado | Concluído"
        date data_retirada
        text motivo_retirada
    }
    visitas {
        uuid id_visita PK
        uuid id_participacao FK
        uuid id_visita_prevista FK
        timestamptz data_agendada
        timestamptz data_realizacao
        varchar status "Agendada | Realizada | Ausente | Cancelada"
        text observacao
    }
    resultados_avaliacao {
        uuid id_resultado PK
        uuid id_visita FK
        uuid id_atividade FK
        uuid id_registrado_por FK
        text valor_ficticio
        varchar unidade
        text observacao
    }
    solicitacoes_visita {
        uuid id_solicitacao PK
        uuid id_visita FK
        uuid id_usuario FK
        varchar tipo "Confirmação | Reagendamento"
        varchar status "Pendente | Aceita | Recusada | Cancelada"
        text justificativa
        timestamptz data_sugerida
    }
    solicitacoes_retirada {
        uuid id_solicitacao PK
        uuid id_participacao FK "único"
        text motivo "opcional"
        timestamptz solicitada_em
        timestamptz processada_em "nulo = Pendente"
        boolean encerrada_por_retirada_direta "RF16 antes da efetivação"
    }
```

#### 2.1.3 Diagramas de sequência

**Agendamento e atualização da situação da visita na web (RF12–RF13):**

```mermaid
sequenceDiagram
    actor Coordenador
    participant Web as Aplicação Web
    participant API as API NestJS
    participant DB as PostgreSQL

    Coordenador->>Web: Seleciona estudo e participante
    Web->>API: GET /studies/{studyId}/participants (E01)
    Web->>API: GET /studies/{studyId}/visits (X02)
    API->>DB: Confere conta ativa, vínculo do Coordenador e fase do estudo
    API->>DB: Participações ativas e visitas previstas do estudo
    API-->>Web: Listas autorizadas
    Coordenador->>Web: Informa visita prevista, data e observação
    Web->>API: POST /studies/{studyId}/scheduled-visits (E02)
    API->>DB: Valida participação ativa, período e duplicidade e grava "Agendada"
    API-->>Web: 201 — visita agendada
    Coordenador->>Web: Registra "Realizada" com data de realização
    Web->>API: PATCH /studies/{studyId}/scheduled-visits/{id}/status (E04)
    API->>DB: Valida transição e data e atualiza em transação
    API-->>Web: 200 — situação atualizada
    Web->>API: GET /studies/{studyId}/scheduled-visits (E03)
    API-->>Web: Agenda atualizada
```

**Consulta de estudos e visitas no aplicativo (RF17–RF18):**

```mermaid
sequenceDiagram
    actor Participante
    participant App as Aplicativo Mobile
    participant API as API NestJS
    participant DB as PostgreSQL

    App->>App: Lê o token do armazenamento seguro
    App->>API: GET /auth/me (Bearer)
    API->>DB: Valida sessão, perfil Participante e conta ativa
    API-->>App: Dados do usuário
    App->>API: GET /me/studies (E09)
    API->>DB: usuarios → candidatos.id_usuario → participacoes_estudo
    API-->>App: Participações próprias ou []
    Participante->>App: Abre a aba Visitas
    App->>API: GET /me/visits?scope=upcoming | history (E10)
    API->>DB: Visitas das participações próprias
    API-->>App: Visitas sem observação interna nem resultados
    Note over API,DB: Sem candidato vinculado à conta, a API responde []. Novos cadastros exigem a conta Participante
```

**Pedidos do aplicativo e decisão na web (RF19–RF20):**

```mermaid
sequenceDiagram
    actor Participante
    participant App as Aplicativo Mobile
    actor Coordenador
    participant Web as Aplicação Web
    participant API as API NestJS
    participant DB as PostgreSQL

    Participante->>App: Pede reagendamento ou retirada
    App->>API: POST /me/visits/{id}/reschedule-requests ou /me/participations/{id}/withdrawal-requests
    API->>DB: Titularidade pelo token, participação Ativo e um pedido pendente
    API-->>App: 201 Pendente (reenvio idêntico 200, dados diferentes 409)
    Coordenador->>Web: Abre Reagendamentos no estudo vinculado
    Web->>API: GET /studies/{studyId}/reschedule-requests e withdrawal-requests?status=Pendente
    API->>DB: Coordenador ativo, vínculo vigente e fase
    API-->>Web: Pedidos pendentes do estudo
    Coordenador->>Web: Aceita ou recusa o reagendamento, ou efetiva a retirada
    Web->>API: PATCH …/reschedule-requests/{requestId} ou PUT …/withdrawal-requests/{requestId}/completion
    API->>DB: Transação — atualiza pedido, visita ou participação (regra de RF16) e auditoria
    API-->>Web: 200 — resultado final, repetição sem novo efeito
    Participante->>App: Atualiza visitas ou estudo
    App->>API: GET /me/visits ou GET /me/studies
    API-->>App: Data vigente, confirmação e pedido, ou participação Retirado
    Note over App,API: Reflexo no app verificado pela API. Aceite visual no app pendente (S4-PO-08)
```

## 3. Funcionalidades implementadas

As descrições abaixo usam estas classificações:

| Classificação | Significado |
|---|---|
| **Implementado e integrado** | Interface e API operam com o PostgreSQL, com testes automatizados executados e aceite registrado. |
| **Implementado, aceite no app pendente** | Código integrado nas três camadas e testado, mas o aceite do PO no aplicativo ainda não foi registrado no SHA candidato à release. |
| **Parcial** | Parte do comportamento usa a API e parte é demonstrativa. |
| **Pendente** | Sem implementação funcional. |

| Requisito | Sprint | Situação em 11/12/2026 | Evidência principal |
|---|---|---|---|
| RF12 — Agendar visitas | 3 | Implementado e integrado | Cypress RF08–RF13 e [S4-QA-05](./sprint04/testes/relatorio-s4-qa-05-regressao-final.md) |
| RF13 — Registrar realização, ausência ou cancelamento | 3 | Implementado e integrado | Cypress RF12 → RF13 e [S4-QA-02](./sprint04/testes/relatorio-s4-qa-02-e2e-web.md) |
| RF14 — Registrar resultados fictícios | 3 | Implementado e integrado | E2E backend e Vitest |
| RF15 — Consultar histórico | 3 | Implementado e integrado | E2E backend e Vitest |
| RF16 — Registrar retirada | 3 | Implementado e integrado. Na branch `fix/s4-dv01-dv04`, também encerra o pedido RF20 pendente (DV-04). | E2E backend e [evidências DV-01/DV-04](./sprint04/testes/evidencias-dv01-dv04/README.md) |
| RF17 — Estudos do participante no aplicativo | 3 | Implementado e integrado. A P-01 foi resolvida pelo vínculo obrigatório da conta. | [S4-QA-03](./sprint04/testes/relatorio-s4-qa-03-e2e-mobile.md), E2E Maestro |
| RF18 — Próximas visitas e histórico no aplicativo | 3 | Implementado e integrado, com o problema conhecido das visitas `Agendada` vencidas (seção 8) | S4-QA-03 |
| RF19 — Confirmar presença ou solicitar reagendamento | 4 | **Implementado, aceite no app pendente** | API e Web: S4-QA-05, [S4-CONT-QA-01](./sprint04/testes/relatorio-s4-cont-qa-01-contingencia-coordenador.md), [S4-PO-08](./sprint04/S4-PO-08-roteiro-e-aceite.md) e [evidências da S4-PO-08](./sprint04/testes/evidencias-s4-po-08/) |
| RF20 — Solicitar retirada voluntária | 4 | **Implementado, aceite no app pendente** | API e Web: S4-QA-05, S4-CONT-QA-01, [S4-PO-08](./sprint04/S4-PO-08-roteiro-e-aceite.md), [evidências da S4-PO-08](./sprint04/testes/evidencias-s4-po-08/) e [evidências DV-01/DV-04](./sprint04/testes/evidencias-dv01-dv04/README.md) |
| RF21 — Painel de monitoramento | 4 | Implementado e integrado. Aceite na Web na S4-PO-08, passos 5, 7 e 8. | [S4-PO-08](./sprint04/S4-PO-08-roteiro-e-aceite.md), [evidências da S4-PO-08](./sprint04/testes/evidencias-s4-po-08/) e conciliação da S4-QA-05 |
| RF22 — Relatório de recrutamento e acompanhamento | 4 | Implementado e integrado. Aceite na Web na S4-PO-08, passos 6 a 8. | [S4-PO-08](./sprint04/S4-PO-08-roteiro-e-aceite.md), [evidências da S4-PO-08](./sprint04/testes/evidencias-s4-po-08/) e conciliação da S4-QA-05 |

**Por que RF19 e RF20 continuam pendentes no app.** A S4-QA-05 (`0e2cc4a`, 09/12) e a S4-CONT-QA-01 (`e538d35`, 10/12) fizeram os pedidos no app em emulador, decidiram na Web e conferiram o resultado no app. A S4-PO-08 (`11fb6a3`, 10/12) aceitou RF21 e RF22 na Web, mas exercitou RF19 e RF20 só pela API e pela Web, porque não havia emulador. Nenhum desses SHAs é o candidato à release. Além disso, sem a correção DV-01, o app da `main` rejeita a resposta da retirada quando a RF16 vem antes da efetivação. O aceite fica pendente até os passos 1 a 4 da S4-PO-08 rodarem no app, no SHA da `main` após o merge de `fix/s4-dv01-dv04`.

Os endpoints E01–E10 e X02/X03 estão nos [Contratos da API RF12–RF18](./Sprint03/contratos-api-rf12-rf18.md). As rotas de RF19–RF22 estão nos [Contratos S4-PO-01](./sprint04/contratos-api-rf19-rf22.md).

### Módulo D — Acompanhamento

#### RF12 — Agendar visitas para os participantes incluídos

**Perfil:** Coordenador; Pesquisador responsável pelo estudo. **Situação:** implementado e integrado.

- **Onde está:** `/coordenador/visitas` (`ScheduleVisitForm`) e `/coordenador/participantes` (`ParticipantSchedulePanel`), na web; `POST`, `GET /studies/{studyId}/scheduled-visits` (E02, E03) e `GET /studies/{studyId}/participants` (E01), na API.
- **Comportamento:** o usuário escolhe estudo, participante com participação ativa, visita prevista, data e horário. A visita é criada como **Agendada**.
- **Validações:**
  - participação ativa (`PARTICIPATION_NOT_ACTIVE`);
  - visita prevista do mesmo estudo;
  - data entre a inclusão e o término do estudo, pelo dia civil de Brasília;
  - nenhum agendamento ativo da mesma visita prevista, inclusive sob concorrência;
  - observação de até 2.000 caracteres.

  Ausências e cancelamentos permitem remarcar.
- **Limitação:** `/coordenador/visitas` lista apenas estudos em recrutamento. Estudos em execução são atendidos pela rota `/coordenador/participantes`, que usa `GET /studies/acompanhamento`.

**Figura:** Agendamento com visita prevista selecionada.
![Agendamento de visita com visita prevista](./evidencias/Agendamento_de_visita_com_visita_prevista_.png)

**Figura:** Validação do agendamento sem visita prevista.
![Agendamento de visita sem visita prevista](./evidencias/Agendamento_de_visita_sem_visita_prevista.png)

**Figura:** Visita agendada.
![Visita agendada](./evidencias/Visita_agendada.png)

#### RF13 — Registrar realização, ausência ou cancelamento de visitas

**Perfil:** Coordenador; Pesquisador responsável. **Situação:** implementado e integrado.

- **Onde está:** `VisitStatusForm` e `ParticipantSchedulePanel`, na web; `PATCH /studies/{studyId}/scheduled-visits/{id}/status` (E04), na API.
- **Comportamento:** uma visita **Agendada** passa para **Realizada**, **Ausente** ou **Cancelada**. A interface só confirma a mudança após a resposta da API. Visitas em situação final ficam somente para consulta.
- **Validações:**
  - **Realizada** exige data de realização, não futura e dentro do período (`REALIZED_AT_INVALID`);
  - situação final não pode ser alterada (`VISIT_STATUS_FINAL`);
  - participação ativa, autorização e estado do estudo.

  Atualizações concorrentes são serializadas, e falhas do banco revertem a transação.

**Figura:** Coordenador atualizando a situação da visita.
![Atualização da situação da visita](./evidencias/Coordenador_atualizando_situação_visita.png)

**Figura:** Visita cancelada pelo Coordenador.
![Visita cancelada](./evidencias/Coordenador_visita_cancelada.png)

**Figura:** Visita cancelada pelo Coordenador, vista na página do Pesquisador.
![Visita cancelada vista pelo Pesquisador](./evidencias/Pesquisador_visita_cancelada_por_coordenador.png)

#### RF14 — Registrar resultados fictícios das avaliações previstas

**Perfil:** Pesquisador responsável registra; Coordenador consulta. **Situação:** implementado e integrado.

- **Onde está:** `StudyScheduledVisitsSection` e `VisitResultsPanel`, na página de estudos do Pesquisador; consulta pelo Coordenador em `/coordenador/visitas`. Na API: `GET` e `POST /studies/{studyId}/scheduled-visits/{id}/results` (E05, E06).
- **Comportamento:** para uma visita **Realizada**, o sistema lista as atividades previstas na ordem de cadastro e permite registrar valor fictício, unidade e observação. Os campos ficam persistidos em `resultados_avaliacao`, junto com o responsável pelo registro.
- **Validações:**
  - atividade da visita prevista correspondente (`ACTIVITY_NOT_IN_VISIT`);
  - um resultado por visita e atividade (HTTP 409);
  - visita realizada e estudo não encerrado.

  Registros concorrentes são serializados.

**Figura:** Visitas previstas, visitas agendadas e histórico na página de estudos do Pesquisador.
![Página do Pesquisador com visitas](./evidencias/Tela_do_pesquisador_visitas_descrição_estudo.png)

#### RF15 — Consultar histórico de visitas e avaliações de um participante

**Perfil:** Coordenador; Pesquisador responsável. **Situação:** implementado e integrado.

- **Onde está:** `ParticipantHistoryPanel`, em `/coordenador/visitas`, `/coordenador/participantes` e na página de estudos do Pesquisador. Na API: `GET /studies/{studyId}/participants/{participationId}/history` (E07).
- **Comportamento:** exibe a participação, com situação, inclusão e retirada, e as visitas em ordem cronológica, com datas, situações e resultados. Trata histórico vazio e visitas sem resultados. Participantes retirados continuam consultáveis.

**Figura:** Visitas e avaliações do Coordenador, com o histórico por participante.
![Visitas e avaliações do Coordenador](./evidencias/coordenador_visitas_e_avaliações.png)

#### RF16 — Registrar retirada de participante do estudo

**Perfil:** Coordenador; Pesquisador responsável. **Situação:** implementado e integrado.

- **Onde está:** `WithdrawalForm` e `WithdrawalPanel`, na web; `POST /studies/{studyId}/participants/{participationId}/withdrawal` (E08), na API.
- **Comportamento:** registra data e motivo, pede confirmação e altera a participação para **Retirado**. Visitas e resultados anteriores são preservados.
- **Validações:**
  - motivo obrigatório;
  - data entre a inclusão e o dia atual;
  - somente participação ativa;
  - perfis autorizados.

  A ação não é oferecida em estudo encerrado nem para participante concluído. Retiradas concorrentes são serializadas.
- **Sprint 4 (branch `fix/s4-dv01-dv04`, DV-04):** se houver pedido RF20 pendente, a retirada direta o encerra na mesma transação com o estado `Encerrada por retirada direta`. O pedido sai da fila do Coordenador, e o histórico é preservado. A retirada é auditada uma única vez.

### Módulo E — Aplicativo do participante

#### Autenticação e sessão no Mobile

Base para RF17–RF20, concluída na Sprint 3. O login aceita somente contas ativas do perfil Participante. O token fica em `expo-secure-store` e é validado com `GET /auth/me` ao reabrir o aplicativo. O logout revoga a sessão na API. Um erro 401 numa consulta encerra a sessão local uma única vez e leva ao login.

No primeiro acesso a cada estudo, o aplicativo apresenta o **termo de consentimento do participante**. Na Sprint 3, o aceite ficava só em memória. Na Sprint 4 (S3C-PBI04), passou a ser gravado por estudo em `/me/consents`: o aceite libera apenas o estudo escolhido e não é pedido de novo para a mesma versão. O termo não substitui o consentimento simulado do RF10, registrado na web.

**Figura:** Primeiro acesso do participante.
<p><img src="./evidencias/Tela_mobile_inicial.png" alt="Primeiro acesso no aplicativo" width="300"></p>

**Figura:** Termo de consentimento no aplicativo.
<p><img src="./evidencias/Termo_de_consentimento.png" alt="Termo de consentimento no aplicativo" width="300"></p>

#### RF17 — Permitir ao participante consultar os estudos em que está incluído

**Perfil:** Participante. **Situação:** implementado e integrado. A P-01 foi resolvida na Sprint 4.

- **Onde está:** `HomeScreen`, `StudyDetailsScreen`, `useParticipantStudies` e `participantStudiesApi.ts`, no mobile; `GET /me/studies` (E09), na API.
- **Comportamento:** lista as participações próprias (Ativo, Retirado, Concluído) com código, título, objetivo, período, pesquisador e situação, e permite abrir os detalhes. Trata carregamento, lista vazia, erro com nova tentativa e sessão expirada. A resposta da API é validada antes da exibição.
- **Integração comprovada:** testes E2E do backend com PostgreSQL e uma validação manual no Expo Web contra a API real, registrada em 22/11 ([s3-mob-03-validacao.json](./Sprint03/evidencias/s3-mob-03-validacao.json)).
- **P-01 (resolvida):** na Sprint 3, o cadastro não preenchia `candidatos.id_usuario`, e o app recebia listas vazias. Na Sprint 4, o Coordenador passou a selecionar uma conta Participante obrigatória no cadastro (PR #40, D03). O fluxo real foi comprovado pela S4-QA-02 e pela S4-QA-03.

**Figura:** Tela inicial do aplicativo ao fim da Sprint 3, com a mensagem "Você ainda não participa de nenhum estudo", que era coerente com a P-01. Na Sprint 4, os estudos da conta vinculada aparecem no app (S4-QA-03 e S4-QA-05).
<p><img src="./evidencias/Tela_inicial_após_consentimento.png" alt="Tela inicial do aplicativo sem estudos" width="300"></p>

#### RF18 — Exibir próximas visitas e histórico de comparecimento

**Perfil:** Participante. **Situação:** implementado e integrado, com um problema conhecido.

- **Onde está:** `VisitsScreen`, `VisitDetailsScreen`, `VisitsContext` e `participantVisitsApi.ts`, no mobile; `GET /me/visits?scope=upcoming|history` (E10), na API.
- **Comportamento:**
  - **Próximas visitas:** visitas **Agendadas** com data futura, em ordem crescente.
  - **Histórico:** visitas **Realizadas**, **Ausentes** e **Canceladas**, em ordem decrescente.

  A resposta não inclui observação interna nem resultados de avaliação. Na Sprint 4, ela passou a trazer a confirmação de presença e o pedido de reagendamento mais recente (RF19). O aplicativo trata listas vazias, erro com nova tentativa e troca de sessão.
- **Problema conhecido (seção 8):** visitas **Agendadas** com data passada não aparecem em nenhuma das listas. O local fictício que o `VisitsContext.tsx` acrescentava às visitas de demonstração foi removido na Sprint 4.

### Módulo E — Requisitos da Sprint 4

#### RF19 — Permitir confirmar presença prevista ou solicitar reagendamento

**Perfil:** Participante, no app; Coordenador vinculado, na Web. **Situação:** implementado, aceite no app pendente.

- **Onde está:** `VisitDetailsScreen` e `VisitActionScreen`, no mobile; `/coordenador/reagendamentos` (`RequestsPanel`), na web. Na API: `PUT /me/visits/{scheduledVisitId}/confirmation`, `POST /me/visits/{scheduledVisitId}/reschedule-requests`, `GET /studies/{studyId}/reschedule-requests` e `PATCH /studies/{studyId}/reschedule-requests/{requestId}`.
- **Comportamento:**
  - a confirmação mantém a visita `Agendada`, e repeti-la preserva o instante original;
  - o pedido de reagendamento leva motivo e data sugerida;
  - enquanto o pedido está pendente, a data vigente continua valendo;
  - se o Coordenador aceita, a visita passa para a nova data e precisa de nova confirmação; se recusa, a data e a confirmação anteriores são preservadas;
  - a decisão é auditada (`DECIDIR_REAGENDAMENTO`).
- **Testes:** E2E do backend (confirmação, pedido único, decisão, bloqueios e concorrência com a atualização da visita), Vitest do `RequestsPanel`, Jest do app e a reprodução no emulador da S4-QA-05.

**Figura:** Pedido de reagendamento pendente no app (S4-QA-05, `0e2cc4a`).
<p><img src="./sprint04/testes/evidencias-s4-qa-05/capturas/m06-p1-reagendamento-pendente.png" alt="Pedido de reagendamento pendente no app" width="300"></p>

**Figura:** Pedidos decididos pelo Coordenador na Web (S4-QA-05).
![Pedidos decididos na Web](./sprint04/testes/evidencias-s4-qa-05/capturas/w03-coordenador-pedidos-decididos.png)

#### RF20 — Permitir solicitar retirada voluntária do estudo

**Perfil:** Participante, no app; Coordenador vinculado, na Web. **Situação:** implementado, aceite no app pendente.

- **Onde está:** `StudyDetailsScreen` e `WithdrawalRequestScreen`, no mobile; `RequestsPanel`, na web. Na API: `POST /me/participations/{participationId}/withdrawal-requests`, `GET /me/studies` (com `withdrawalRequest`), `GET /studies/{studyId}/withdrawal-requests` e `PUT /studies/{studyId}/withdrawal-requests/{requestId}/completion`.
- **Comportamento:**
  - o pedido não altera a participação, que continua `Ativo`, e um reenvio devolve o mesmo pedido;
  - a efetivação pelo Coordenador aplica a mesma regra da RF16: participação `Retirado`, com data e motivo, e candidato mantido como `Incluído`;
  - a efetivação grava `EFETIVAR_RETIRADA` uma única vez.
- **Estados do pedido:** `Pendente`, `Efetivada` e, na branch `fix/s4-dv01-dv04`, `Encerrada por retirada direta`. O terceiro estado aparece quando a RF16 retira a participação antes da efetivação. Nesse caso, o pedido sai da fila na mesma transação, e uma efetivação tardia devolve `200` com esse estado, em vez de `409`.
- **Testes:** E2E do backend nas duas ordens entre RF16 e RF20 e em concorrência ([evidências DV-01/DV-04](./sprint04/testes/evidencias-dv01-dv04/README.md)), Vitest e Jest do app.

**Figura:** Retirada efetivada vista no app (S4-QA-05, `0e2cc4a`).
<p><img src="./sprint04/testes/evidencias-s4-qa-05/capturas/m12-p2-retirada-efetivada.png" alt="Retirada efetivada no app" width="300"></p>

### Módulo F — Monitoramento (Sprint 4)

#### RF21 — Painel com candidatos, participantes incluídos e visitas

**Perfil:** Coordenador vinculado. O Pesquisador responsável vê os mesmos indicadores no resumo do relatório (RF22). **Situação:** implementado e integrado.

- **Onde está:** `/coordenador/painel` (`IndicatorsPanel`), na web; `GET /studies/{studyId}/dashboard`, na API.
- **Indicadores:**
  - candidatos cadastrados;
  - participantes já incluídos;
  - vagas disponíveis;
  - visitas realizadas;
  - visitas pendentes de registro;
  - taxa de retirada, com uma casa decimal.

  Com zero inclusões, a taxa não tem valor e a tela mostra “Sem participantes incluídos”.
- **Acesso:** um Coordenador sem vínculo com o estudo recebe `403` (S4-PO-08, passo 8).

**Figura:** Painel do Estudo A depois das decisões (S4-QA-05).
![Painel do Coordenador](./sprint04/testes/evidencias-s4-qa-05/capturas/w04-coordenador-painel-depois.png)

#### RF22 — Relatório simplificado de recrutamento e acompanhamento por estudo

**Perfil:** Coordenador vinculado e Pesquisador responsável. **Situação:** implementado e integrado.

- **Onde está:** `/coordenador/relatorios` e `/pesquisador/relatorios` (`ReportView`), na web; `GET /studies/{studyId}/report`, na API.
- **Comportamento:** resumo com os seis indicadores do RF21, detalhamento por situação de recrutamento e por situação da visita, além do botão **Imprimir / salvar como PDF**. Um estudo vazio também pode ser consultado e impresso. O seletor do Pesquisador recebe também estudos em planejamento e os filtra no cliente (DV-07).

**Figura:** Relatório do Estudo A (S4-QA-05).
![Relatório do estudo](./sprint04/testes/evidencias-s4-qa-05/capturas/w05-relatorio-estudo-a.png)

## 4. Tecnologias utilizadas

As versões foram conferidas nos `package.json`, nos lockfiles, nos Dockerfiles e nos workflows em 23/11/2026. A contagem de migrations foi atualizada em 11/12/2026.

| Componente | Tecnologias e versões |
|---|---|
| Backend/API | Node.js 24 (`>=24.15.0 <25`), TypeScript 6.0.3, NestJS 12.1.3, `@nestjs/swagger` 12.0.4, `class-validator` 0.15.1, `class-transformer` 0.5.1, `pg` 8.23.1, Jest 30.5.2, `ts-jest` 29.4.15 e Supertest 7.3.1. |
| Web | TypeScript 5.9.3, React 19.3.1, React Router 7.18.4, Vite 7.3.7, Vitest 3.2.7, `@vitest/coverage-v8` 3.2.7, Testing Library 16.3.3, `jest-dom` 6.9.1, Cypress 16.2.0 e `lucide-react` 0.468.0. |
| Mobile | Expo SDK 58.0.17, Expo Router 58.0.25, React Native 0.88.0, React 19.3.0, `expo-secure-store` 58.0.3, TypeScript 6.0.3, Jest 30.5.2, `jest-expo` 58.0.12 e React Native Testing Library 14.1.0. |
| Banco de dados | PostgreSQL 17 (`postgres:17-bookworm` no Compose e no CI), 26 migrations SQL na `main` (027 na branch `fix/s4-dv01-dv04`) e driver `pg`. |
| Execução e integração contínua | Docker Compose; imagens `node:24.22.0-bookworm-slim` para backend e web; GitHub Actions com Node.js 24.15.0 (backend e web) e Node.js 22 (mobile); `concurrently` 10.0.6; Azure DevOps/Boards para o acompanhamento. |

## 5. Instalação e execução

O caminho completo está na [Release 1](../release1/README.md#5-instalação-e-execução) e foi ensaiado do zero na [S4-QA-06](./sprint04/testes/relatorio-s4-qa-06-ensaio-instalacao-demonstracao.md) (`dd701be`, 08/12). O ensaio corrigiu os READMEs com as lacunas encontradas (L1 a L6).

**Pré-requisitos:**

- Docker Desktop;
- Node.js 24.15.0 ou superior na linha 24 (`engines` do backend: `>=24.15.0 <25`);
- para o app, Expo Go do SDK 58 e Android SDK com emulador, ou um celular na mesma rede.

1. **Subir banco, API e Web:**

   ```powershell
   docker compose up --build -d --wait
   ```

   O serviço do backend executa `db:migrate` (27 migrations), `db:seed:demo` e `start:dev`. A Web fica em `http://localhost:5173`, a API em `http://localhost:3000` e o PostgreSQL em `localhost:5433`. Desde `e951bac`, a porta 3000 é publicada em todas as interfaces de rede para o app alcançar a API. A Web e o banco continuam só em `127.0.0.1`.
2. **Execução local, sem o backend do Compose:** em `backend/.env`, aponte `DATABASE_URL` para a porta **5433** quando usar o banco do Compose, depois rode `npm run db:migrate` e `npm run start:dev`. Em `web/.env`, `VITE_API_URL` deve conter só a URL, por exemplo `http://localhost:3000`.
3. **Mobile:**
   - instale com `npm.cmd ci --prefix mobile` e inicie com `npm.cmd --prefix mobile run start`;
   - em `mobile/.env`, defina `EXPO_PUBLIC_API_URL`: `http://10.0.2.2:3000` no emulador Android, ou o IP da máquina num celular físico;
   - o app aceita só contas Participante. Detalhes no [README do mobile](../../../mobile/README.md).
4. **Massa para demonstrar a Release 2:** o seed de demonstração cria as quatro contas fictícias e três estudos em planejamento, mas não cria participações, vínculo do Coordenador nem visitas. Com ele, o app e o painel ficam vazios. Para demonstrar RF12–RF22:
   - rode `npm run seed:qa:rf12-rf15` no backend;
   - vincule o Coordenador ao estudo em `/administracao/coordenadores`;
   - siga a preparação da [S4-PO-08](./sprint04/S4-PO-08-roteiro-e-aceite.md#preparação).

As credenciais fictícias estão no [README principal](../../../README.md#contas-fictícias-de-demonstração) e devem ser usadas só em ambiente local.

## 6. Testes e cobertura

**Sprint 3:** [relatório de cobertura](./Sprint03/testes/relatorio-cobertura-testes-automatizados.md) e [checklist RF12–RF18](./Sprint03/testes/checklist-rf12-rf18.md).

**Sprint 4:** a rastreabilidade por requisito, PBI e evidência está na [matriz S3C-QA-02](./sprint04/testes/matriz-requisitos-evidencias-s3c-qa-02.md).

**Resultados consolidados da Sprint 4**

| Suíte | Resultado | SHA e fonte |
|---|---|---|
| Backend — unitários + E2E com PostgreSQL | 39/39 suítes, 468/468 testes | `0fcbd57` (código de backend da `main` atual), [S4-CONT-QA-01](./sprint04/testes/relatorio-s4-cont-qa-01-contingencia-coordenador.md), rodada isolada |
| Backend — cobertura global de linhas | 96,01%, com limite de 80% configurado e bloqueante | `0fcbd57`, S4-CONT-QA-01. Denominador e exclusões em [S4-QA-04](./sprint04/testes/relatorio-s4-qa-04-cobertura-global-backend.md) |
| Web — Vitest e build | 54/54 arquivos, 925/925 testes; build aprovado | `0fcbd57`, S4-CONT-QA-01 |
| Web — Cypress E2E | 13 specs, 62/62 | `0fcbd57`, S4-CONT-QA-01; fluxo completo da conta até a visita em [S4-QA-02](./sprint04/testes/relatorio-s4-qa-02-e2e-web.md) |
| Mobile — Jest, lint e typecheck | 21/21 suítes, 203/203; lint e typecheck sem erro | `e538d35` (código mobile da `main` atual), S4-CONT-QA-01 |
| Mobile — E2E Maestro em emulador | Aprovado | [S4-QA-03](./sprint04/testes/relatorio-s4-qa-03-e2e-mobile.md) e workflow S4-QA-03 na `main` |
| Integração Web–API–Mobile (RF19, RF20) | Aprovada em emulador, fora do SHA candidato | S4-QA-05 (`0e2cc4a`) e S4-CONT-QA-01 (`e538d35`) |
| Conciliação RF21/RF22 com o banco | Aprovada nas quatro fotografias | S4-QA-05 |
| Branch `fix/s4-dv01-dv04` (local, sem commit) | Backend 25/25 suítes e 292/292 unitários; 15/15 suítes e 184/184 E2E. Web 927/927. Mobile 22/22 suítes e 235/235 | [Evidências DV-01/DV-04](./sprint04/testes/evidencias-dv01-dv04/README.md), 11/12 |

**CI no GitHub Actions** (consulta pública em 11/12/2026):

| Workflow | Último resultado na `main` |
|---|---|
| Backend CI e Web CI | Sucesso em `0fcbd57` |
| Mobile CI, S4-QA-01 (pipeline e emulador) e S4-QA-03 (E2E Mobile) | Sucesso em `7c0d67c` |

O merge `181fa5f` só trouxe documentação e não disparou workflows. A S4-PO-06 exige os cinco workflows aprovados no SHA final da release (seção 8).

A cobertura de Web e Mobile não foi medida nos relatórios da Sprint 4. A meta de 80% vale para as linhas do código de negócio do backend.

## 7. Documentação da API

Com o backend em execução:

- **Swagger UI:** [http://localhost:3000/api](http://localhost:3000/api)
- **Especificação OpenAPI (JSON):** [http://localhost:3000/api-json](http://localhost:3000/api-json)

As rotas protegidas usam HTTP Bearer com o `accessToken` de `POST /auth/login`. No Swagger UI, faça o login, copie o token e informe-o em **Authorize**.

| Grupo | Principais rotas da Release 2 |
|---|---|
| Acompanhamento (Sprint 3) | E01 `GET /studies/{studyId}/participants`; E02/E03 `POST`/`GET /studies/{studyId}/scheduled-visits`; E04 `PATCH …/scheduled-visits/{id}/status`; E05/E06 `GET`/`POST …/scheduled-visits/{id}/results`; E07 `GET …/participants/{participationId}/history`; E08 `POST …/participants/{participationId}/withdrawal` |
| Participante (app) | E09 `GET /me/studies`; E10 `GET /me/visits?scope=upcoming\|history`; `GET`/`POST /me/consents`; `PUT /me/visits/{scheduledVisitId}/confirmation`; `POST /me/visits/{scheduledVisitId}/reschedule-requests`; `POST /me/participations/{participationId}/withdrawal-requests` |
| Pedidos (Coordenador) | `GET /studies/{studyId}/reschedule-requests?status=`; `PATCH /studies/{studyId}/reschedule-requests/{requestId}`; `GET /studies/{studyId}/withdrawal-requests?status=Pendente\|Efetivada\|Encerrada por retirada direta`; `PUT /studies/{studyId}/withdrawal-requests/{requestId}/completion` |
| Monitoramento | `GET /studies/{studyId}/dashboard` (RF21); `GET /studies/{studyId}/report` (RF22) |
| Administração e estudos | `GET /admin/studies`; `GET`/`DELETE /studies/{studyId}/coordinators` e `PUT /studies/{studyId}/coordinators/{coordinatorId}` (vínculo do Coordenador); `GET /studies/acompanhamento`; X02/X03 de visitas previstas; rotas da Release 1 |

Os erros seguem `{statusCode, message, error}`, com `code` nas regras de domínio. O detalhamento está nos [Contratos RF12–RF18](./Sprint03/contratos-api-rf12-rf18.md), nos [Contratos S4-PO-01](./sprint04/contratos-api-rf19-rf22.md) e no [README do backend](../../../backend/README.md).

## 8. Problemas conhecidos e pendências

### Pendências para fechar a Release 2

| ID | Pendência | Responsável sugerido | Condição de saída |
|---|---|---|---|
| R2-01 | **Aceite de RF19 e RF20 no app.** | PO e QA | Passos 1 a 4 da [S4-PO-08](./sprint04/S4-PO-08-roteiro-e-aceite.md#roteiro-da-demonstração) executados num emulador Android no SHA candidato, com capturas do app antes e depois da decisão na Web. |
| R2-02 | **Integrar DV-01 e DV-04.** A branch `fix/s4-dv01-dv04` ainda não tem commit nem PR. | PO, Mobile e Backend | PR revisado e integrado. Migration 027 aplicada. Casos listados no `NOTICE` conciliados com a [consulta de conciliação](./sprint04/testes/evidencias-dv01-dv04/README.md#critério-da-migration-027). |
| R2-03 | **S4-PO-06:** CI aprovada no SHA final da `main`. | QA / DevOps | Backend CI, Web CI, Mobile CI, S4-QA-01 e S4-QA-03 aprovados no mesmo SHA da release, com os IDs dos runs registrados. |
| R2-04 | **Tag `release2` e GitHub Release.** Só existe a tag `release1`. | PO | Tag e Release criadas sobre o commit aceito, apontando para este README. |

### Defeitos e divergências abertos

- **DF-08 (Web):** a sessão some quando a página recarrega logo depois do login. Se a navegação aborta `/auth/me`, o `AuthContext` trata o erro de rede como sessão inválida. Severidade baixa: o usuário entra de novo. Fonte: [S4-QA-05](./sprint04/testes/relatorio-s4-qa-05-regressao-final.md#9-defeitos-e-observações).
- **DF-10 (Web):** a revogação do vínculo do Coordenador durante a sessão falha. Severidade baixa, ainda sem correção nem reteste ([S4-CONT-QA-01](./sprint04/testes/relatorio-s4-cont-qa-01-contingencia-coordenador.md)).
- **DF-09 (Mobile):** o texto “Funcionalidade em desenvolvimento” aparecia numa visita sem confirmação. Corrigido na branch `fix/s4-dv01-dv04` (DV-01); aguarda integração na `main`.
- **DV-02:** a API mantém duas rotas antigas de RF19 fora do contrato e sem uso pelos clientes (`POST /me/visits/{visitId}/confirm` e `…/reschedule`).
- **DV-05:** `participacoes_estudo` aceita `Concluído`, mas nenhuma rota grava esse estado.
- **DV-06:** a auditoria é gravada, mas não há rota de consulta.
- **DV-07:** o seletor do Pesquisador filtra no cliente os estudos em planejamento.

As divergências estão detalhadas na [S4-PO-03](./sprint04/S4-PO-03-arquitetura-e-diagramas.md#8-divergências-encontradas).

### Problemas conhecidos herdados da Sprint 3

- **Visitas `Agendada` vencidas:** `GET /me/visits` só lista em `upcoming` as visitas `Agendada` com data futura, e em `history` só as `Realizada`, `Ausente` e `Cancelada`. Uma visita que continua `Agendada` depois da data não aparece no app. O painel RF21 conta essas visitas como pendentes de registro.
- **Duplicidade na web:** há dois `ParticipantHistoryPanel.tsx` e dois `scheduledVisitsApi.ts`, em `web/src/visits/` e `web/src/participants/`. Ambos funcionam e têm testes. É dívida técnica.
- **Agendamento em `/coordenador/visitas`:** a tela lista apenas estudos em recrutamento. Estudos em execução são atendidos em `/coordenador/participantes`.
- **Massa de demonstração:** o seed não cria participação para Bianca nem vínculo para Rafael (seção 5, item 4).

### Resolvidos na Sprint 4

- **P-01:** o vínculo entre usuário e candidato passou a ser obrigatório na API (PR #40). O Coordenador seleciona a conta Participante criada pelo Administrador. O fluxo real foi comprovado pela S4-QA-02 (Web) e pela S4-QA-03 (app).
- **Local fictício no `VisitsContext`:** foi removido com os adaptadores de demonstração (S4-MOB-05).
- **Export Expo no CI (DF-04):** o build do APK e o Mobile CI passam no GitHub Actions ([S4-QA-01](./sprint04/testes/relatorio-s4-qa-01-pipeline-emulador.md)).
- **E2E Mobile:** automatizado com Maestro em emulador (S4-QA-03).
- **Cobertura sem limite na CI:** o `coverageThreshold` de 80% passou a bloquear o pipeline, e o relatório está configurado como artefato do Backend CI (S4-QA-04).
- **Cypress além de RF12–RF13:** há suíte RF08–RF13 e o fluxo completo da S4-QA-02.
- **DV-03 e DV-09:** exemplos de UUID da S4-PO-01 e links da S4-PO-08 corrigidos.
- **P-02:** o workflow S4-QA-03 está na `main` e rodou no push de `7c0d67c`.

## 9. Processo de desenvolvimento

Papéis, tasks, capacidade e estimativas abaixo vêm dos planejamentos versionados e descrevem o trabalho previsto. As horas são estimativas, não horas executadas. As tabelas de contribuição registram somente resultados com evidência citada no repositório ou nos PRs.

| Item | Sprint 3 | Sprint 4 |
|---|---|---|
| Período | 10–23/11/2026 (9 dias úteis) | 24/11–07/12/2026 (10 dias úteis). Merges e regressão continuaram até 10/12 |
| Quadro planejado | 50 tasks, 192 h comprometidas, 216 h de capacidade; contingência fora do total. | 64 tasks, 228 h de tasks e 12 h de reserva, 240 h de capacidade. Pais previstos: S3C-PBI01–07, S4-PBI19–22, S4-INT, S4-QA e S4-REL. |
| Burndown | O repositório contém o gráfico abaixo, que indica aproximadamente 175h no início e 0h no fim; o planejamento declara 192h. | O [planejamento da Sprint 4](./sprint04/planejamento.md#4-organização-do-processo-cronograma-em-fases-e-burndown) contém a linha ideal de 228h até 0h. |

### Sprint 3

- **Objetivo:** implementar o acompanhamento de participantes na web (RF12–RF16) e iniciar a experiência do participante no mobile, com autenticação concluída e consulta de estudos e visitas (RF17–RF18).
- **Esforço planejado:** 192 horas em 50 tasks, sobre 216 horas de capacidade (6 integrantes × 9 dias úteis × 4 horas). O quadro-resumo atribui ao Mobile 7 tasks e 32 h, mas o detalhamento lista 8 tasks (S3-MOB-01 a S3-MOB-08) que somam 31 h. A divergência permanece no [planejamento](./Sprint03/planejamento.md); não a reconciliei por estimativa.

Os papéis e responsabilidades abaixo reproduzem a seção 3 do planejamento da Sprint 3. A coluna de execução resume somente entregas com referência a PR ou documentação versionada.

| Integrante | Papel e responsabilidade planejados | Execução com evidência |
|---|---|---|
| Zeton | Líder técnico / Gerente: arquitetura, contratos e matriz de acesso, integração, revisão de PRs, documentação e cerimônias. | Contratos, matriz e diagramas RF12–RF18 (PR #28); planejamento e contingência versionados. |
| Laryssa | Backend: persistência, endpoints e regras RF12–RF18, testes e Swagger/OpenAPI. | Endpoints E01–E10, migration 017 e testes (PR #32). |
| Marcella | Web — estudos, protocolos e usuários: lista e seleção de participantes, contexto, navegação e permissões. | Participantes incluídos e `/coordenador/participantes` (PRs #34 e #35). |
| Sonally | Web — recrutamento, visitas e relatórios: agendamento, situação, resultados, histórico e retirada. | Fluxos Web RF12–RF16 (PR #33). |
| Lethycia | Mobile: autenticação e sessão, telas de estudos/visitas e integração E09/E10. | Sessão e telas Mobile (PRs #27, #29, #30 e #37). |
| Letícia | QA / DevOps: estratégia e massa, testes de integração, E2E, regressão, CI e cobertura. | Plano de testes, Cypress RF12 → RF13 e CI/cobertura (PR #36). |

**Impedimentos:**

- PostgreSQL indisponível na primeira rodada E2E;
- imagem Docker do backend desatualizada;
- `VITE_API_URL` malformado;
- integração Mobile E09/E10 mergeada só em 23/11 (PR #37);
- falta de ferramenta de E2E Mobile;
- P-01.

**Figura:** Burndown da Sprint 3 (Azure DevOps). O trabalho restante começa em cerca de 175 horas em 10/11 e chega a zero em 23/11, acima da linha ideal durante quase todo o período. O valor inicial do gráfico difere das 192 horas do planejamento.
<p><img src="./evidencias/Grafico_Burndown_Sprint3.png" alt="Burndown da Sprint 3." width="700"></p>

### Sprint 4

- **Objetivo:** fechar o ciclo em que o Admin cria a conta Participante, o Coordenador vincula e inclui o candidato, o participante responde no app e o Coordenador processa os pedidos na web. Pesquisador e Coordenador acompanham o progresso no painel e no relatório ([planejamento](./sprint04/planejamento.md#1-objetivo-e-escopo-da-sprint)).
- **Fases:**
  - 0: contratos;
  - 1: recrutamento, termo e visitas;
  - 2: integração;
  - 3: regressão e release.

  As decisões de produto D01–D10 estão na [especificação da S3C](./sprint04/especificacao-de-contratos-e-aceite-po-sc3.md); D07 foi descartada, e P11 foi registrada como fora de escopo.
- **Contingência:** a [contingência do Coordenador](./sprint04/cont-s4-contingencia-coordenador.md) acrescentou o vínculo do Coordenador por estudo (V1–V4), validado na S4-CONT-QA-01.

As tasks abaixo são as atribuições do planejamento da Sprint 4, não uma declaração de conclusão. Os resultados na última coluna têm referências de execução.

| Integrante | Papel planejado | Tasks atribuídas no plano | Execução com evidência |
|---|---|---|---|
| Letícia | Líder técnica / gerente e PO | S3C-PO-01–02; S4-PO-01, S4-PO-03–08, S4-PO-SYNC e S4-PO-REV | Contratos e especificação (PRs #41 e #55); integração dos pedidos (PR #52); contingência Web (PR #60); documentação S4-PO-03 e S4-PO-08; correções DV-01/DV-04 documentadas. |
| Lethycia | Backend | S3C-BE-01–06; S4-BE-01–05, S4-BE-SYNC e S4-BE-REV | PRs #39/#40 (S3C-BE-01/02); contribuição de funcionalidade no PR #51; regras e auditoria de RF19–RF22, com relatórios S4-QA e evidências DV-01/DV-04. |
| Sonally | Web 1 | S3C-W1-01–03; S4-W1-01–05, S4-W1-SYNC e S4-W1-REV | Admin, protocolo, agenda e regressão (PR #57; relatórios S4-W1-01 a S4-W1-05). |
| Marcella | Web 2 | S3C-W2-01; S4-W2-01–06, S4-W2-SYNC e S4-W2-REV | Painel, pedidos e relatório (PRs #48 e #59). |
| Laryssa | Mobile | S3C-MOB-01–02; S4-MOB-01–06, S4-MOB-SYNC e S4-MOB-REV | Termo por estudo, ações do participante pela API real e testes (PRs #46, #54 e #61; S4-MOB-05/06). |
| Zeton | QA / DevOps | S3C-QA-01–03; S4-QA-01–06, S4-QA-SYNC e S4-QA-REV | Pipeline, E2E, cobertura, ensaio e regressão (S4-QA-01 a 06 e S4-CONT-QA-01; PRs #47, #58 e #62). |

**Atribuição dos PRs.** [PR #39](https://github.com/sonallycecilia/ClinicalStudyPB/pull/39) e [PR #40](https://github.com/sonallycecilia/ClinicalStudyPB/pull/40) implementam S3C-BE-01/02 e foram criados/commitados por `moon-byme`, de acordo com o plano que atribui Backend a Lethycia. [PR #51](https://github.com/sonallycecilia/ClinicalStudyPB/pull/51) é um PR de integração aberto por `daCruzZzLeticia`; ele contém uma alteração de funcionalidade de `moon-byme` e um commit de integração de Letícia. O planejamento atribui a tarefa de Backend à Lethycia; o PR de integração não é apresentado como autoria exclusiva dela.

**Impedimentos e riscos observados:**

- instabilidade da etapa do emulador no S4-QA-01, com reexecuções;
- timeouts de testes do backend com as três suítes em paralelo na mesma máquina;
- ausência de emulador na execução da S4-PO-08;
- suíte Cypress desatualizada depois do vínculo do Coordenador (DF-07, corrigido);
- extensão do trabalho além de 07/12.

## 10. Documentação complementar

### Planejamento e acompanhamento

- [Sprint 3 — Planejamento](./Sprint03/planejamento.md)
- [Sprint 4 — Planejamento](./sprint04/planejamento.md)
- [Especificação de contratos e aceite S3C](./sprint04/especificacao-de-contratos-e-aceite-po-sc3.md)
- [Contingência do Coordenador](./sprint04/cont-s4-contingencia-coordenador.md)
- [S4-PO-08 · Roteiro de demonstração e aceite](./sprint04/S4-PO-08-roteiro-e-aceite.md)
- [Plano de contingência da Release 2](./Plano_Contingencia_ClinicalStudyPB.docx)
- [Links úteis, incluindo o Plano de Trabalho](../release1/LINKS-UTEIS.md)

### Arquitetura, contratos e acesso

- [Contratos da API RF12–RF18](./Sprint03/contratos-api-rf12-rf18.md)
- [Contratos da API RF19–RF22 (S4-PO-01)](./sprint04/contratos-api-rf19-rf22.md)
- [Matriz de acesso e identificação do participante RF12–RF18](./Sprint03/matriz-acesso-e-identificacao-participante-rf12-rf18.md)
- [Diagramas de arquitetura e sequência RF12–RF18](./Sprint03/diagramas-arquitetura-sequencia-rf12-rf18.md)
- [S4-PO-03 · Arquitetura e diagramas da Release 2](./sprint04/S4-PO-03-arquitetura-e-diagramas.md)
- [Arquitetura e integração (Release 1)](../release1/arquitetura-e-integracao.md)
- [Banco de dados, migrations e seed](../release1/sprint01/banco_de_dados/README-BD.md)
- [Usuários e controle de acesso](../release1/usuarios-e-controle-de-acesso.md)

### Testes e qualidade

- [Matriz de requisitos e evidências S3C-QA-02](./sprint04/testes/matriz-requisitos-evidencias-s3c-qa-02.md)
- [S4-QA-01 · Pipeline e emulador](./sprint04/testes/relatorio-s4-qa-01-pipeline-emulador.md)
- [S4-QA-02 · E2E Web](./sprint04/testes/relatorio-s4-qa-02-e2e-web.md)
- [S4-QA-03 · E2E Mobile](./sprint04/testes/relatorio-s4-qa-03-e2e-mobile.md)
- [S4-QA-04 · Cobertura global do backend](./sprint04/testes/relatorio-s4-qa-04-cobertura-global-backend.md)
- [S4-QA-05 · Regressão final](./sprint04/testes/relatorio-s4-qa-05-regressao-final.md)
- [S4-QA-06 · Ensaio de instalação e demonstração](./sprint04/testes/relatorio-s4-qa-06-ensaio-instalacao-demonstracao.md)
- [S4-CONT-QA-01 · Contingência do Coordenador](./sprint04/testes/relatorio-s4-cont-qa-01-contingencia-coordenador.md)
- [S4-PO-08 · Evidências da demonstração e aceite](./sprint04/testes/evidencias-s4-po-08/)
- [Evidências DV-01 e DV-04](./sprint04/testes/evidencias-dv01-dv04/README.md)
- [Relatório de cobertura e qualidade — Sprint 3](./Sprint03/testes/relatorio-cobertura-testes-automatizados.md)
- [Checklist de testes funcionais RF12–RF18](./Sprint03/testes/checklist-rf12-rf18.md)
- [Plano de testes e massa de dados RF12–RF18](./Sprint03/testes/plano-testes-massa-dados-rf12-rf18.md)
- [Relatório de execução e rastreabilidade — Sprint 3](./Sprint03/testes/relatorio-execucao-testes-sprint-3.md)
- [Workflows de CI](../../../.github/workflows/)

### Release 1 e projeto

- [README da Release 1](../release1/README.md)
- [README principal](../../../README.md)
- [README do backend](../../../backend/README.md)
- [README do mobile](../../../mobile/README.md)
