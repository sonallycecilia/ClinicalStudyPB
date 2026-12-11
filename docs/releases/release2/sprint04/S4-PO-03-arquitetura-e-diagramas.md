# S4-PO-03 · Arquitetura e diagramas da Release 2

| Item | Valor |
|---|---|
| **Projeto** | ClinicalStudyPB — Sistema de Gestão de Estudos Clínicos |
| **Release / Sprint** | Release 2 — Sprint 4 |
| **Task** | S4-PO-03 — Atualizar arquitetura e diagramas |
| **Responsável** | Letícia (PO) |
| **Dependência** | S4-PO-01 [`contratos-api-rf19-rf22.md`](./contratos-api-rf19-rf22.md) |
| **Libera** | S4-PO-06 |
| **Base de comparação** | Tag `release1` (`f49a484`) × `origin/main` (`181fa5f`, inclui os PRs #61 e #62) |
| **Data da conferência** | 11/12/2026 |
| **Correções DV-01 e DV-04** | Integradas à `main` pelo [PR #63](https://github.com/sonallycecilia/ClinicalStudyPB/pull/63) em 11/12/2026, merge `4a00e13` (branch `fix/s4-dv01-dv04`, head `d4931cb`). Ver [seção 8](#8-divergências-encontradas) e as [evidências](./testes/evidencias-dv01-dv04/). |

### Legenda

| Marca | Significado |
|---|---|
| **[Existente R1]** | Já existia na tag `release1`. |
| **[Novo R2]** | Incluído na Release 2 e conferido no código de `origin/main`. |
| **[Alterado R2]** | Existia na Release 1, mas a regra ou a estrutura mudou. |
| **[Pendente]** | Previsto em contrato ou requisito, mas sem aceite ou sem implementação. |

Nos `flowchart`, a borda contínua indica elemento existente na Release 1. A borda espessa indica elemento novo ou alterado na Release 2. A borda tracejada indica elemento pendente.

## Sumário

1. [Referências comparadas](#1-referências-comparadas)
2. [O que mudou desde a Release 1](#2-o-que-mudou-desde-a-release-1)
3. [Casos de uso, perfis e permissões](#3-casos-de-uso-perfis-e-permissões)
4. [Modelo de domínio](#4-modelo-de-domínio)
5. [Sequência RF19 — confirmação e reagendamento](#5-sequência-rf19--confirmação-e-reagendamento)
6. [Sequência RF20 — retirada voluntária](#6-sequência-rf20--retirada-voluntária)
7. [Arquitetura Web e Mobile → API NestJS → PostgreSQL](#7-arquitetura-web-e-mobile--api-nestjs--postgresql)
8. [Divergências encontradas](#8-divergências-encontradas)
9. [Aceite e pendências](#9-aceite-e-pendências)
10. [Validação da renderização](#10-validação-da-renderização)

## 1. Referências comparadas

| Referência | Versão | Uso nesta task |
|---|---|---|
| Release 1 | Tag `release1` → `f49a484` (10/11/2026) | Linha de base: 16 migrations, 4 controllers de estudos, [README da Release 1](../../release1/README.md) seção 2.1 e [diagrama de casos de uso](../../release1/evidencias/diagrama_cdu.svg). |
| Integração da Release 2 | `origin/main` → `181fa5f` (PR #62, sobre o PR #61) | Fonte das regras, estados e rotas. Backend e Web são idênticos aos da branch `fix/s4-po-04-integracao-mobile`. |
| Correção mobile local | `11fb6a3` (`fix/s4-po-04-integracao-mobile`, ainda fora da `main`) | Executada na S4-PO-08. Altera apenas o Mobile (retirada após RF16 e aviso residual). Ver divergência DV-01. |
| Sprint 3 | [Diagramas RF12–RF18](../Sprint03/diagramas-arquitetura-sequencia-rf12-rf18.md) (S3-PO-05) | Formato e decisões D-01 a D-13. A D-10 (sem vínculo Coordenador–estudo) foi substituída pela V1. |
| S4-PO-01 | [Contratos RF19–RF22](./contratos-api-rf19-rf22.md) | Regras aprovadas, rotas e cenários de aceite. |
| Contingência S4 | [Autorização por estudo](./cont-s4-contingencia-coordenador.md) | V1–V4, D-04 e matriz de permissões. |
| S4-PO-04 | Integração reportada para `181fa5f`. DV-01 e DV-04 integradas pelo [PR #63](https://github.com/sonallycecilia/ClinicalStudyPB/pull/63), merge `4a00e13ae7512b6852a369ed923aad1d4f54d23c` (11/12/2026) | RF21 e RF22 aprovados na Web; RF19 e RF20 verificados pela API com decisão na Web. |
| S4-PO-08 | [Roteiro e aceite](./S4-PO-08-roteiro-e-aceite.md), execução em `11fb6a3` | Resultado por cenário e pendência do aceite no app. |
| Código | `backend/migrations/001`–`026`, `backend/src/studies`, `web/src/App.tsx`, `web/src/security/access.ts`, `web/src/monitoring`, `mobile/src/app`, `mobile/src/visits`, `mobile/src/withdrawal` | Conferência de tabelas, views, triggers, guards, rotas e telas. |

## 2. O que mudou desde a Release 1

| Área | Release 1 (`release1`) | Release 2 (`origin/main`) |
|---|---|---|
| Perfis e vínculo | Coordenador operava o recrutamento de qualquer estudo em recrutamento. O Pesquisador proprietário também podia operar o recrutamento pela API. | **[Alterado R2]** O Administrador vincula zero ou um Coordenador por estudo (V1, migrations 022 e 026). Toda operação do Coordenador exige conta ativa, vínculo vigente e fase permitida (V4). RF08–RF11 ficam restritos ao Coordenador vinculado (V3). |
| Identificação do participante | `candidatos.id_usuario` opcional e não preenchido pelo cadastro. | **[Alterado R2]** O cadastro do candidato exige a conta Participante (`id_usuario`), escolhida em `GET /users/eligible-participants`. A P-01 da Sprint 3 foi resolvida para novos cadastros. |
| Acompanhamento | Tabelas `visitas` e `resultados_avaliacao` sem endpoints. | **[Novo R2]** RF12–RF16 pela Web (E01–E08), com auditoria por trigger (migration 019). |
| Aplicativo | Login e logout; sessão em memória; telas de estudos e visitas só em protótipo. | **[Novo R2]** Sessão em `expo-secure-store`, RF17–RF18, aceite de acesso por estudo (`/me/consents`, migration 018), RF19 e RF20 integrados à API. |
| Pedidos do participante | `solicitacoes_visita` criada (migration 014) e sem uso. | **[Novo R2]** Confirmação e reagendamento em `solicitacoes_visita` (+ `data_sugerida`, migration 020). Retirada voluntária em `solicitacoes_retirada` (migrations 021 e 023). Views de contrato `pedidos_reagendamento_api` e `pedidos_retirada_api` (024–025). Encerramento do pedido pela retirada direta (027, DV-04). |
| Monitoramento | Painel e relatórios com dados demonstrativos. | **[Novo R2]** `GET /studies/{id}/dashboard` (RF21) e `GET /studies/{id}/report` (RF22), consumidos por `/coordenador/painel`, `/coordenador/relatorios` e `/pesquisador/relatorios`. |
| Administração | Gestão de usuários (`/usuarios`). | **[Novo R2]** Tela `/administracao/coordenadores`, `GET /admin/studies` e `GET`/`PUT`/`DELETE /studies/{id}/coordinators` com `expectedCoordinatorId`. |
| Banco de dados | 16 migrations. | 27 migrations: 017 a 027 acrescentadas (ordem das atividades, aceites, auditoria transacional, pedidos, vínculo do Coordenador, unicidade por estudo e encerramento do pedido RF20 pela retirada direta). |

## 3. Casos de uso, perfis e permissões

O diagrama atualiza o [diagrama de casos de uso da Release 1](../../release1/evidencias/diagrama_cdu.svg). O perfil define as ações. O vínculo define em quais estudos o Coordenador pode exercê-las, e a fase do estudo limita a operação (V4).

```mermaid
flowchart LR
    ADM["👤 Administrador"]
    PESQ["👤 Pesquisador<br/>responsável pelo estudo"]
    COORD["👤 Coordenador<br/>ativo e vinculado ao estudo"]
    PART["👤 Participante<br/>conta vinculada ao candidato"]

    subgraph A["A — Usuários e vínculos"]
        UC01(["Gerenciar usuários — RF01"])
        UC01V(["Vincular, substituir ou remover<br/>o Coordenador do estudo — RF01 · V1"])
        UC02(["Autenticar e encerrar sessão — RF02"])
    end

    subgraph B["B — Estudos"]
        UC04(["Cadastrar estudo, critérios,<br/>visitas previstas e fase — RF04–RF07"])
        UC04L(["Consultar protocolo do estudo<br/>(somente leitura)"])
    end

    subgraph C["C — Recrutamento"]
        UC08(["Cadastrar, avaliar, registrar consentimento<br/>e incluir — RF08–RF11"])
    end

    subgraph D["D — Acompanhamento"]
        UC12(["Agendar e registrar situação<br/>da visita — RF12–RF13"])
        UC14(["Registrar resultado — RF14"])
        UC15(["Consultar histórico — RF15"])
        UC16(["Registrar retirada direta — RF16"])
    end

    subgraph E["E — Aplicativo do participante"]
        UC17(["Consultar estudos e visitas — RF17–RF18"])
        UC19C(["Confirmar presença — RF19"])
        UC19R(["Solicitar reagendamento — RF19"])
        UC20(["Solicitar retirada voluntária — RF20"])
    end

    subgraph F["F — Pedidos e monitoramento"]
        UC19D(["Aceitar ou recusar<br/>reagendamento — RF19"])
        UC20E(["Efetivar retirada solicitada — RF20"])
        UC21(["Consultar painel — RF21"])
        UC22(["Gerar e imprimir relatório — RF22"])
    end

    ADM --- UC01
    ADM --- UC01V
    PESQ --- UC04
    PESQ --- UC04L
    PESQ --- UC12
    PESQ --- UC14
    PESQ --- UC15
    PESQ --- UC16
    PESQ --- UC21
    PESQ --- UC22
    COORD --- UC04L
    COORD --- UC08
    COORD --- UC12
    COORD --- UC15
    COORD --- UC16
    COORD --- UC19D
    COORD --- UC20E
    COORD --- UC21
    COORD --- UC22
    PART --- UC17
    PART --- UC19C
    PART --- UC19R
    PART --- UC20

    UC19R -. "gera pedido para" .-> UC19D
    UC20 -. "gera pedido para" .-> UC20E
    UC20E -. "«include» regra de RF16" .-> UC16
    UC01V -. "habilita o Coordenador" .-> COORD

    classDef r1 fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef r2 fill:#dcfce7,stroke:#15803d,color:#14532d,stroke-width:3px
    class UC01,UC02,UC04,UC04L r1
    class UC01V,UC08,UC12,UC14,UC15,UC16,UC17,UC19C,UC19R,UC20,UC19D,UC20E,UC21,UC22 r2
```

Todos os perfis usam **Autenticar e encerrar sessão (RF02)**; as associações foram omitidas para não poluir o diagrama. O Participante entra somente pelo aplicativo, e a Web recusa esse perfil.

**Matriz por perfil e fase** (V4 e D-04, conferida em `StudiesService.assertCoordinatorStudyAccess`, `assertTeamStudyReadAccess` e `assertTeamStudyWriteAccess`):

| Operação | Administrador | Pesquisador responsável | Coordenador vinculado · fases | Participante |
|---|:---:|:---:|---|:---:|
| Gerenciar usuários e vínculo do Coordenador | Sim | Não | Não | Não |
| Cadastrar e editar estudo, critérios e visitas previstas; alterar fase (RF04–RF07) | Não | Sim | Não | Não |
| Consultar detalhes, critérios e visitas previstas | Não | Sim | Leitura em todas as fases | Não |
| RF08–RF11 | Não | Não (V3) | Recrutamento | Não |
| RF12–RF13 e retirada direta RF16 | Não | Sim (D-04), exceto estudo encerrado | Recrutamento e execução | Não |
| RF14 | Não | Sim | Não | Não |
| RF15, listas de participantes e pedidos | Não | RF15 e participantes sim; pedidos não | Recrutamento, execução e encerrado | Não |
| Decidir RF19 e efetivar RF20 | Não | Não (`403`) | Recrutamento e execução | Não |
| RF21 e RF22 | Não | Sim | Recrutamento, execução e encerrado | Não |
| RF17–RF20 no aplicativo | Não | Não | Não | Somente as próprias participações |

## 4. Modelo de domínio

### 4.1 Entidades e relações

O diagrama mostra as tabelas de estudo, coordenador, participação, visita e pedidos. Usuários, sessões, critérios e avaliações de elegibilidade seguem a [documentação do banco](../../release1/sprint01/banco_de_dados/README-BD.md).

```mermaid
erDiagram
    usuarios ||--o{ estudos : "pesquisador responsável"
    estudos ||--o| estudos_coordenadores : "0 ou 1 vigente (V1)"
    usuarios ||--o{ estudos_coordenadores : "coordena"
    estudos ||--o{ candidatos : possui
    usuarios ||--o{ candidatos : "conta do participante"
    candidatos ||--o| participacoes_estudo : "inclusão"
    estudos ||--o{ visitas_previstas : define
    visitas_previstas ||--o{ visitas : referencia
    participacoes_estudo ||--o{ visitas : agenda
    visitas ||--o{ resultados_avaliacao : registra
    visitas ||--o{ solicitacoes_visita : "confirmação ou reagendamento"
    usuarios ||--o{ solicitacoes_visita : solicita
    participacoes_estudo ||--o| solicitacoes_retirada : "um pedido por participação"
    usuarios ||--o{ aceites_participante : aceita
    estudos ||--o{ aceites_participante : "termo de acesso"
    usuarios |o--o{ auditoria : "ator"

    estudos {
        uuid id_estudo PK
        uuid id_pesquisador FK
        varchar status "planejamento | recrutamento | execução | encerrado"
        int limite_participantes
        int participantes_vinculados
    }
    estudos_coordenadores {
        uuid id_estudo PK, FK "índice único por estudo (026)"
        uuid id_coordenador PK, FK
    }
    candidatos {
        uuid id_candidato PK
        uuid id_estudo FK
        uuid id_usuario FK "obrigatório em novos cadastros"
        varchar status_recrutamento "Novo | Em avaliação | Elegível | Inelegível | Incluído | Desistiu"
    }
    participacoes_estudo {
        uuid id_participacao PK
        uuid id_candidato FK "único"
        date data_inclusao
        varchar status "Ativo | Retirado | Concluído"
        date data_retirada
        text motivo_retirada
    }
    visitas {
        uuid id_visita PK
        uuid id_participacao FK
        uuid id_visita_prevista FK
        timestamptz data_agendada "data vigente"
        timestamptz data_realizacao
        varchar status "Agendada | Realizada | Ausente | Cancelada"
    }
    solicitacoes_visita {
        uuid id_solicitacao PK
        uuid id_visita FK
        uuid id_usuario FK
        varchar tipo "Confirmação | Reagendamento"
        varchar status "Pendente | Aceita | Recusada | Cancelada"
        timestamptz solicitada_em
        text justificativa "motivo do reagendamento"
        timestamptz data_sugerida "migration 020"
    }
    solicitacoes_retirada {
        uuid id_solicitacao PK
        uuid id_participacao FK "único"
        text motivo "opcional (023)"
        timestamptz solicitada_em
        timestamptz processada_em "nulo = Pendente"
        boolean encerrada_por_retirada_direta "migration 027"
    }
    aceites_participante {
        uuid id_aceite PK
        uuid id_usuario FK
        uuid id_estudo FK
        varchar versao_termo
    }
    auditoria {
        uuid id_auditoria PK
        uuid id_usuario FK
        varchar acao
        varchar entidade
        uuid entidade_id
    }
```

**Regras de persistência conferidas:**

- A confirmação de presença não tem tabela própria: é um registro `tipo = 'Confirmação'` com `status = 'Aceita'` em `solicitacoes_visita`. Repetir a confirmação devolve o registro original.
- O estado do pedido de retirada não é uma coluna. A view `pedidos_retirada_api` o deriva de `processada_em` e `encerrada_por_retirada_direta`: `Pendente`, `Efetivada` ou `Encerrada por retirada direta` (migration 027).
- As views `pedidos_reagendamento_api` e `pedidos_retirada_api` expõem os nomes de campo do contrato S4-PO-01 (`requestId`, `requestStatus`, `scheduledDate`, `suggestedDate`, `completedAt`) e convertem datas para o dia civil de `America/Sao_Paulo`.
- Triggers da migration 019 registram em `auditoria` as mudanças de situação de estudo, candidato, participação e visita. A migration 025 acrescenta `EFETIVAR_RETIRADA`, e a 027 acrescenta `ENCERRAR_PEDIDO_RETIRADA` para o pedido encerrado pela retirada direta. A decisão de reagendamento grava `DECIDIR_REAGENDAMENTO` no próprio service.
- A unicidade do pedido pendente de reagendamento não tem índice no banco. Ela depende do bloqueio `FOR UPDATE` da participação e da visita na mesma transação.

### 4.2 Estados

```mermaid
stateDiagram-v2
    direction LR
    state "Visita agendada" as V {
        [*] --> Agendada
        Agendada --> Realizada: RF13
        Agendada --> Ausente: RF13
        Agendada --> Cancelada: RF13
        Agendada --> Agendada: reagendamento aceito altera data_agendada
    }
    state "Pedido de reagendamento" as R {
        [*] --> Pendente
        Pendente --> Aceita: Coordenador aceita
        Pendente --> Recusada: Coordenador recusa
    }
    state "Confirmação de presença" as C {
        [*] --> Confirmada
        Confirmada --> Invalidada: reagendamento aceito
    }
    state "Pedido de retirada" as W {
        [*] --> PendenteRetirada
        PendenteRetirada --> Efetivada: Coordenador efetiva
        PendenteRetirada --> EncerradaRF16: retirada direta RF16
    }
    state "Participação" as P {
        [*] --> Ativo
        Ativo --> Retirado: RF16 direta ou efetivação RF20
    }
```

| Estado no diagrama | Valor gravado |
|---|---|
| Confirmada / Invalidada | `solicitacoes_visita.status` = `Aceita` / `Cancelada`, com `tipo = 'Confirmação'` |
| PendenteRetirada / Efetivada / EncerradaRF16 | `processada_em` nulo / preenchido / preenchido com `encerrada_por_retirada_direta = true`, exposto como `Encerrada por retirada direta` |
| Participação `Concluído` | Aceito pelo `CHECK`, mas nenhuma rota grava esse estado (DV-05) |

Decisões encerradas não são invertidas: repetir a mesma decisão devolve `200` sem novo efeito, e a decisão contrária devolve `409`. A efetivação repetida devolve o resultado original.

## 5. Sequência RF19 — confirmação e reagendamento

```mermaid
sequenceDiagram
    actor Participante
    participant App as Aplicativo Mobile
    actor Coordenador
    participant Web as Aplicação Web
    participant API as API NestJS
    participant DB as PostgreSQL

    Participante->>App: Abre a visita futura e confirma presença
    App->>API: PUT /me/visits/{scheduledVisitId}/confirmation
    API->>DB: Transação — bloqueia participação e visita da conta da sessão
    Note over API,DB: Exige participação Ativo e visita Agendada futura
    API->>DB: Reutiliza ou grava solicitacoes_visita (Confirmação, Aceita)
    API-->>App: 200 — attendanceConfirmed e confirmedAt original

    Participante->>App: Informa motivo e data sugerida
    App->>API: POST /me/visits/{scheduledVisitId}/reschedule-requests
    API->>DB: Valida data futura e diferente da vigente
    alt Sem pedido pendente
        API->>DB: Grava solicitacoes_visita (Reagendamento, Pendente)
        API-->>App: 201 — pedido Pendente e data vigente preservada
    else Reenvio idêntico
        API-->>App: 200 — mesmo pedido
    else Pendente com dados diferentes
        API-->>App: 409
    end

    Coordenador->>Web: Abre Reagendamentos e escolhe o estudo
    Web->>API: GET /studies/{studyId}/reschedule-requests?status=Pendente
    API->>DB: Coordenador ativo, vínculo vigente e fase de leitura
    API->>DB: Lê pedidos_reagendamento_api do estudo
    API-->>Web: 200 — data vigente, data sugerida e motivo
    Coordenador->>Web: Aceita ou recusa
    Web->>API: PATCH /studies/{studyId}/reschedule-requests/{requestId}
    API->>DB: Transação — vínculo e fase recrutamento ou execução, bloqueia pedido e visita
    alt Aceita
        API->>DB: visitas.data_agendada recebe data_sugerida
        API->>DB: Confirmações Aceita da visita passam a Cancelada
    else Recusada
        API->>DB: Data e confirmação anteriores preservadas
    end
    API->>DB: Atualiza o pedido e grava DECIDIR_REAGENDAMENTO em auditoria
    API-->>Web: 200 — estado final e data vigente
    Note over Web,API: Mesma decisão repetida devolve 200 sem novo efeito, decisão contrária devolve 409

    Participante->>App: Volta à lista de visitas
    App->>API: GET /me/visits?scope=upcoming
    API->>DB: Visitas próprias com confirmação e último pedido
    API-->>App: scheduledDate, attendanceConfirmed e latestRescheduleRequest
    Note over App: Reflexo visual no app sem aceite formal (seção 9)
```

## 6. Sequência RF20 — retirada voluntária

```mermaid
sequenceDiagram
    actor Participante
    participant App as Aplicativo Mobile
    actor Coordenador
    participant Web as Aplicação Web
    participant API as API NestJS
    participant DB as PostgreSQL

    Participante->>App: Abre o estudo e confirma Solicitar retirada
    App->>API: POST /me/participations/{participationId}/withdrawal-requests
    API->>DB: Transação — bloqueia a participação da conta da sessão
    Note over API,DB: Exige participação Ativo e estudo não encerrado
    alt Sem pedido
        API->>DB: Grava solicitacoes_retirada com motivo opcional
        API-->>App: 201 — requestStatus Pendente e participationStatus Ativo
    else Reenvio com o mesmo motivo
        API-->>App: 200 — mesmo pedido
    else Pedido com outro motivo
        API-->>App: 409
    end
    App->>API: GET /me/studies
    API-->>App: withdrawalRequest Pendente e participação Ativo

    Coordenador->>Web: Abre Reagendamentos e escolhe o estudo
    Web->>API: GET /studies/{studyId}/withdrawal-requests?status=Pendente
    API->>DB: Coordenador ativo, vínculo vigente e fase de leitura
    API-->>Web: 200 — pedidos pendentes do estudo
    Coordenador->>Web: Efetivar retirada
    Web->>API: PUT /studies/{studyId}/withdrawal-requests/{requestId}/completion
    API->>DB: Transação — vínculo e fase, bloqueia a participação e depois o pedido
    alt Pedido pendente e participação Ativo
        API->>DB: Regra de RF16 — participação Retirado com a data de hoje
        API->>DB: Motivo informado ou texto administrativo padrão
        API->>DB: processada_em preenchido — triggers gravam a auditoria
        API-->>Web: 200 — Efetivada e Retirado
    else Já efetivado
        API-->>Web: 200 — resultado original
    else Encerrado antes pela retirada direta RF16
        API-->>Web: 200 — Encerrada por retirada direta, sem nova retirada
    end
    Note over API,DB: O candidato permanece Incluído no recrutamento

    opt Equipe registra a retirada direta RF16 com o pedido pendente (DV-04)
        Web->>API: POST /studies/{studyId}/participants/{participationId}/withdrawal
        API->>DB: Transação — bloqueia a participação e aplica RF16
        API->>DB: Encerra o pedido pendente — Encerrada por retirada direta
        API-->>Web: 201 — participação Retirado e pedido fora da fila
    end

    Participante->>App: Atualiza o estudo
    App->>API: GET /me/studies
    API-->>App: participationStatus Retirado e withdrawalRequest Efetivada ou Encerrada por retirada direta
    Note over App: Reflexo visual no app sem aceite formal (seção 9)
```

A Web lista reagendamentos e retiradas no mesmo painel de pedidos (`RequestsPanel`), na rota `/coordenador/reagendamentos`. Se a retirada já tiver sido registrada pela equipe, o painel informa o estado `Encerrada por retirada direta` e retira o pedido da lista.

## 7. Arquitetura Web e Mobile → API NestJS → PostgreSQL

```mermaid
flowchart TB
    subgraph CLIENTES["Clientes"]
        subgraph WEB["Aplicação Web — React 19 + Vite"]
            W_ADM["Administração<br/>/usuarios · /administracao/coordenadores"]
            W_EST["Estudos<br/>/estudos (Pesquisador e Coordenador)"]
            W_REC["Recrutamento e acompanhamento<br/>/coordenador/candidatos · participantes · visitas"]
            W_MON["Pedidos e monitoramento — web/src/monitoring<br/>/coordenador/painel · reagendamentos · relatorios<br/>/pesquisador/relatorios"]
        end
        subgraph MOB["Aplicativo Mobile — Expo + React Native"]
            M_AUTH["Sessão segura<br/>expo-secure-store"]
            M_EST["Estudos, aceite e retirada<br/>/estudos/[id] · /estudos/[id]/retirada"]
            M_VIS["Visitas, confirmação e reagendamento<br/>/visitas · /visitas/[id]/[action]"]
        end
    end

    subgraph API["API REST NestJS — Swagger em /api"]
        GUARD["AccessTokenGuard + RolesGuard<br/>sessão ativa e perfil"]
        C_AUTH["AuthController<br/>/auth/*"]
        C_USR["UsersController<br/>/users · /users/eligible-participants"]
        C_ADM["AdminStudiesController<br/>/admin/studies"]
        C_STU["Studies, Criteria, Visits e Candidates<br/>RF04–RF11"]
        C_PV["ParticipantVisitsController /studies/:studyId<br/>coordinators · E01–E08 · reschedule-requests<br/>withdrawal-requests · dashboard · report"]
        C_ME["ParticipantSelfService e ParticipantConsents /me<br/>studies · visits · confirmation · reschedule-requests<br/>withdrawal-requests · consents"]
        S_ACC["StudiesService<br/>vínculo, perfil e fase (V1–V4)"]
        S_PV["ParticipantVisitsService<br/>RF12–RF16, decisões, RF21–RF22"]
        S_ME["ParticipantSelfService<br/>identidade pelo token"]
    end

    subgraph DATA["PostgreSQL 17 — 27 migrations, SQL sem ORM"]
        T_CORE[("estudos · estudos_coordenadores<br/>candidatos · participacoes_estudo")]
        T_VIS[("visitas · resultados_avaliacao<br/>solicitacoes_visita · solicitacoes_retirada")]
        T_VIEW[("views pedidos_reagendamento_api<br/>e pedidos_retirada_api")]
        T_AUD[("auditoria por trigger")]
    end

    WEB -- "HTTP + Bearer" --> GUARD
    MOB -- "HTTP + Bearer" --> GUARD
    GUARD --> C_AUTH
    GUARD --> C_USR
    GUARD --> C_ADM
    GUARD --> C_STU
    GUARD --> C_PV
    GUARD --> C_ME
    C_STU --> S_ACC
    C_ADM --> S_ACC
    C_PV --> S_PV
    S_PV --> S_ACC
    C_ME --> S_ME
    S_ACC --> T_CORE
    S_PV --> T_CORE
    S_PV --> T_VIS
    S_PV --> T_VIEW
    S_ME --> T_CORE
    S_ME --> T_VIS
    S_ME --> T_VIEW
    T_VIS -. "triggers" .-> T_AUD
    T_CORE -. "triggers" .-> T_AUD

    classDef r1 fill:#dbeafe,stroke:#2563eb,color:#172554
    classDef r2 fill:#dcfce7,stroke:#15803d,color:#14532d,stroke-width:3px
    class W_EST,C_AUTH,C_USR,C_STU,GUARD,T_CORE r1
    class W_ADM,W_REC,W_MON,M_AUTH,M_EST,M_VIS,C_ADM,C_PV,C_ME,S_ACC,S_PV,S_ME,T_VIS,T_VIEW,T_AUD r2
```

**Fluxo de RF21 e RF22.** `GET /studies/{id}/dashboard` e `GET /studies/{id}/report` passam por `assertTeamStudyReadAccess`: o Pesquisador consulta o estudo próprio, e o Coordenador, o estudo vinculado em recrutamento, execução ou encerrado. O relatório reutiliza o cálculo do painel numa transação `REPEATABLE READ READ ONLY`, o que mantém resumo e detalhamento no mesmo instante. O seletor da Web usa `/studies/acompanhamento` para o Coordenador e `/studies` para o Pesquisador. O app do participante não consome essas rotas.

Web e Mobile acessam o banco somente pela API. O participante é identificado pelo token (`candidatos.id_usuario = usuário da sessão`), nunca por um ID de conta enviado pelo cliente. O modo `VITE_MONITORING_MOCK=true` troca as chamadas de monitoramento por dados locais e é usado apenas em desenvolvimento.

## 8. Divergências encontradas

| ID | Divergência | Onde | Impacto e encaminhamento |
|---|---|---|---|
| DV-01 | A correção mobile `11fb6a3` não está na `origin/main`. Na `main`, o app rejeita a resposta de retirada com pedido `Pendente` e participação `Retirado` (RF16 antes da efetivação) e ainda mostra “Funcionalidade em desenvolvimento” na visita não confirmada. | `mobile/src/withdrawal/participantWithdrawalApi.ts`, `WithdrawalRequestScreen.tsx`, `VisitDetailsScreen.tsx` | Integrar a branch à `main` antes da S4-PO-06. O aceite da S4-PO-08 foi executado em `11fb6a3`, não no SHA da `main`. **Resolvida em 11/12/2026:** `11fb6a3` aplicado na branch `fix/s4-dv01-dv04`, criada a partir de `origin/main` (`181fa5f`), e integrado pelo PR #63 (merge `4a00e13`). |
| DV-02 | A API mantém duas rotas antigas de RF19 fora do contrato: `POST /me/visits/{visitId}/confirm` e `POST /me/visits/{visitId}/reschedule`. O app usa somente as rotas do contrato. | `participant-self-service.controller.ts` | Remover ou marcar como obsoletas no OpenAPI, com acordo do Backend. |
| DV-03 | O contrato S4-PO-01 usa IDs numéricos nos exemplos (`42`, `81`, `91`). O código usa UUID em todas as chaves. | `contratos-api-rf19-rf22.md` × migrations | Ajustar os exemplos na publicação do OpenAPI. **Resolvida em 11/12/2026:** exemplos da S4-PO-01 trocados por UUIDs fictícios (`00000000-0000-4000-8000-…`). |
| DV-04 | Se o RF16 direto retira a participação com pedido RF20 pendente, a efetivação devolve `409` e o pedido continua `Pendente` sem estado final. Não há rota para encerrar ou cancelar esse pedido. | `completeWithdrawal` e `solicitacoes_retirada` | O contrato prevê o `409` e a conciliação, mas o pedido fica na lista de pendentes da Web. Definir o tratamento com o PO. **Resolvida em 11/12/2026, integrada pelo PR #63 (merge `4a00e13`):** a retirada direta (RF16) encerra o pedido pendente na mesma transação, com estado `Encerrada por retirada direta`. A migration 027 encerra só os pedidos antigos presos cuja retirada direta é comprovada pela auditoria da API (`ALTERAR_SITUACAO` para `Retirado` com ator e sem `EFETIVAR_RETIRADA`). Os casos sem essa prova continuam `Pendente` e são listados por `NOTICE` para conciliação. Há uma ambiguidade histórica: em 898129e, a RF16 marcava o pedido como processado, e esses pedidos aparecem como `Efetivada` sem `EFETIVAR_RETIRADA`. Eles não são alterados. Critério e consulta de conciliação estão em [evidencias-dv01-dv04](./testes/evidencias-dv01-dv04/README.md#critério-da-migration-027). API, Web e Mobile exibem o estado. |
| DV-05 | `participacoes_estudo` aceita `Concluído`, mas nenhuma rota grava esse estado. | Migration 011 e services | Fora do escopo de RF12–RF22. Registrar no README da R2. |
| DV-06 | O caso de uso “Consultar registros de auditoria” do diagrama da Release 1 não tem rota. A auditoria é gravada por triggers e service, mas não é consultada pela API. | `diagrama_cdu.svg` × `backend/src` | Mantido fora do diagrama atualizado e registrado como pendência. |
| DV-07 | O seletor de painel e relatório do Pesquisador vem de `GET /studies`, que inclui estudos em planejamento. O hook filtra essa fase no cliente. | `useMonitoringStudies.ts` | Sem impacto funcional; anotado para a S4-QA. |
| DV-08 | O README da Release 2 ainda descreve RF19–RF22 como telas visuais e a Sprint 4 como planejada, fora da seção 2.1 atualizada nesta task. | `docs/releases/release2/README.md`, seções 1, 2, 3, 7 a 9 | Atualização prevista na S4-PO-05. **Resolvida em 11/12/2026, sem commit:** a S4-PO-05 atualizou as seções 1 a 10 do README da Release 2 com o estado por RF, as evidências e as pendências, e o README principal passou a apontar para ele. |
| DV-09 | As referências da S4-PO-08 para o planejamento e para a S4-PO-01 apontam para arquivos externos (`chatgpt.com/library`), não para os documentos versionados. | `S4-PO-08-roteiro-e-aceite.md`, seção Referências | Trocar pelos links relativos `./planejamento.md` e `./contratos-api-rf19-rf22.md`. **Resolvida em 11/12/2026:** links trocados. A S4-PO-04 continua sem documento versionado. |

## 9. Aceite e pendências

| Requisito | Situação na API e na Web | Situação no aplicativo |
|---|---|---|
| RF19 | Cenários RF19-01 a RF19-06 aprovados pela API e pela Web na S4-PO-08 (`11fb6a3`). | **[Pendente]** Aceite visual no app não executado: não havia emulador nem `adb`. |
| RF20 | Cenários RF20-01 a RF20-05 aprovados pela API, pela Web e por E2E isolado na S4-PO-08. RF20-06 (DV-04, RF16 e RF20 nas duas ordens e em concorrência) aprovado em E2E com PostgreSQL 17 em 11/12/2026. | **[Pendente]** Mesmo motivo de RF19. A versão integrada com DV-01 e DV-04 tem só testes Jest, sem execução no app. |
| RF21 | Aprovado na S4-PO-04 e na S4-PO-08 (Estudo A, Estudo B vazio e acesso negado). | Não se aplica. |
| RF22 | Aprovado na S4-PO-04 e na S4-PO-08, com prévia de impressão. O PDF não foi salvo em arquivo. | Não se aplica. |

**Para fechar o aceite de RF19 e RF20 no app:** com a branch `fix/s4-dv01-dv04` já integrada (PR #63, `4a00e13`), aplicar a migration 027, executar os passos 1 a 4 do [roteiro da S4-PO-08](./S4-PO-08-roteiro-e-aceite.md#roteiro-da-demonstração) num emulador Android com `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000` e guardar as capturas antes e depois da decisão na Web. Até lá, as sequências das seções 5 e 6 estão confirmadas até a resposta da API, e o reflexo visual no app segue sem aceite.

## 10. Validação da renderização

Em 11/12/2026, os 6 diagramas Mermaid deste documento e os 5 da seção 2.1 (renderizados de novo após a atualização da DV-04) do [README da Release 2](../README.md#21-diagramas) foram renderizados para SVG com `@mermaid-js/mermaid-cli`, sem erros. O GitHub usa o Mermaid nos blocos `mermaid`, mas a versão dele pode ser diferente da usada aqui. Por isso, confira a visualização no PR.

Na primeira rodada, o diagrama RF12–RF13 do README, já existente antes desta task, falhou. Duas mensagens dele continham `;`, que o Mermaid interpreta como quebra de linha. O `;` foi substituído por “e”, sem mudar o sentido do texto.
