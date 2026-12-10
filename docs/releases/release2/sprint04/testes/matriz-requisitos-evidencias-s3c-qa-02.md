# Matriz de requisitos e evidências (S3C-QA-02)

Esta matriz liga cada requisito da Release 2 ao PBI, à implementação, aos cenários de teste, à execução e à evidência que comprova o resultado. Ela foi aberta em 30/11/2026, a partir do commit `958a006` (igual ao `origin/main` nessa data). Usei somente o que está no repositório, no histórico Git e numa rodada de testes do backend feita para esta matriz. O que não encontrei aparece como lacuna. Não inventei nada para fechar as colunas.

Em 06/12/2026 atualizei as linhas afetadas pela reexecução da S3C-QA-01 e pelo commit dos documentos de 30/11. Cada célula alterada traz a nota "Atualizado em 06/12", e o resumo está na [seção 13](#13-atualização-de-06122026). No mesmo dia, o DV-01 foi fechado adotando como referência o contrato da Sprint 4, escrito pela PO, e o resultado virou o defeito DF-05 ([seção 14](#14-contrato-da-sprint-4-como-referência-para-o-dv-01-06122026)). Em 07/12/2026, depois do pull da `main`, da `mobile-integracao` e da `feature/web-sonally`, rodei de novo os testes das minhas tasks no commit `867f408` e atualizei as linhas afetadas. Essas células trazem a nota "Atualizado em 07/12", e o resumo está na [seção 15](#15-atualização-de-07122026). Em 09/12/2026, a S4-QA-05 fez a regressão final no candidato `0e2cc4a` e rodou o E2E mobile no GitHub Actions; as células afetadas trazem a nota "Atualizado em 09/12", e o resumo está na [seção 16](#16-atualização-de-09122026-s4-qa-05). O resto da matriz continua com o retrato de 30/11.

## 1. Identificação

| Campo | Valor |
|---|---|
| Projeto | ClinicalStudyPB |
| Release | Release 2 |
| Sprint | Sprint 4 (24/11 a 07/12/2026) |
| Task | S3C-QA-02: Abrir matriz de requisitos e evidências |
| Descrição no planejamento | "Criar linhas para RF, PBI, defeito, cenário, responsável, resultado e evidência versionada. Identificar P11 como decisão de escopo." |
| PBI pai | S3C-PBI05: Auditar transições e rastrear testes (P03) |
| Libera | S4-PO-05: Montar registro das duas sprints |
| Responsável | Zeton (QA/DevOps na Sprint 4) |
| Data de abertura | 30/11/2026 |
| Commit de referência | `958a006` (branch local `feature/documentação_Sprint3`, sem diferença para `origin/main`) |
| Atualização | 06/12/2026, a partir do relatório S3C-QA-01 reexecutado sobre `43996ef` (branch `feature/QA-zeton`). Ver seção 13. 07/12/2026, reexecução sobre `867f408`. Ver seção 15. 09/12/2026, regressão final da S4-QA-05 sobre `0e2cc4a`. Ver seção 16. |

Fonte da task: [plano da Sprint 4](../planejamento.md), anexo operacional, tabela de Zeton.

## 2. Objetivo da matriz

Permitir que qualquer pessoa da equipe saia de um RF e chegue à prova concreta de que ele foi implementado e testado, ou descubra exatamente qual elo está faltando. A S4-QA-05 (regressão final) vai completar esta matriz com os resultados do fechamento, como pede a seção 6 do plano ("anexar log, captura e resultado à matriz").

## 3. Contexto da Release 2 e da Sprint 4

- A Release 2 tem duas sprints. Na Sprint 3 (10 a 23/11) entraram RF12 a RF18 e o login mobile; na Sprint 4 (24/11 a 07/12) entram RF19 a RF22 e a integração ([plano da Sprint 4](../planejamento.md), seção 1).
- A Sprint 4 também absorve sete PBIs de contingência da Sprint 3 (S3C-PBI01 a S3C-PBI07), que corrigem problemas chamados P01 a P11. A lista original de P01 a P11 não está no repositório; ver a seção 10.
- Os papéis mudaram de uma sprint para a outra. Na Sprint 3, Zeton era líder técnico e Letícia era QA ([planejamento da Sprint 3](../../Sprint03/planejamento.md), seção 3). Na Sprint 4, Letícia é líder técnica e PO, Zeton é QA/DevOps, Lethycia é backend, Sonally é Web 1, Marcella é Web 2 e Laryssa é mobile ([plano da Sprint 4](../planejamento.md), seção 2). Nesta matriz, o responsável é sempre o da task citada, na sprint dela.
- No dia 30/11, a Sprint 4 tinha estes itens integrados à `main`:
  - PR #39 (`30506c7`), consulta de contas elegíveis (S3C-BE-01);
  - PR #40 (`594a497`), vínculo obrigatório do candidato (S3C-BE-02);
  - PR #41 (`21ffc2a`), documentos da PO e plano da sprint;
  - commits `110b38f` e `958a006`, que revertem o PR #39.

## 4. Fontes documentais utilizadas

| Fonte | Caminho | O que forneceu |
|---|---|---|
| Plano da Sprint 4 | [planejamento.md](../planejamento.md) | PBIs, tasks, responsáveis, critérios de aceite (seção 6) e P11. |
| Especificação de contratos e aceite da PO, v1.1 | [especificacao-de-contratos-e-aceite-po-sc3.md](../especificacao-de-contratos-e-aceite-po-sc3.md) | Ata D01 a D10, contratos corretivos e roteiro de aceite. Estado do documento: "Em revisão". |
| Ambiguidades da AB 4128 | [4128-ambiguidades-contrato.md](../4128-ambiguidades-contrato.md) | Itens A01 a A04 sobre o vínculo obrigatório. |
| Relatório S3C-QA-01 | [relatorio-validacao-acesso-coordenador-s3c-qa-01.md](./relatorio-validacao-acesso-coordenador-s3c-qa-01.md) | Cenários T01 a T05 e divergências DV-01 a DV-04. Ainda não versionado (ver EV-12). Atualizado em 06/12: versionado em `0c58e5c`, com a reexecução registrada em `a385130`. |
| README da Release 2 | [README.md](../../README.md) | Nome dos RFs, situação por RF (seção 3) e problemas conhecidos (seção 8). |
| Planejamento da Sprint 3 | [planejamento.md](../../Sprint03/planejamento.md) | Papéis e entregas da Sprint 3. |
| Contratos da API RF12–RF18 | [contratos-api-rf12-rf18.md](../../Sprint03/contratos-api-rf12-rf18.md) | Descrição de RF12 a RF18 (seção 4), tasks por RF, endpoints E01 a E10, X02/X03 e responsáveis (seção 10.2). |
| Matriz de acesso RF12–RF18 | [matriz-acesso-e-identificacao-participante-rf12-rf18.md](../../Sprint03/matriz-acesso-e-identificacao-participante-rf12-rf18.md) | Regras de acesso e P-01. |
| Checklist RF12–RF18 | [checklist-rf12-rf18.md](../../Sprint03/testes/checklist-rf12-rf18.md) | Cenários CT-RF12-01 a CT-RF18-12 e CT-P01, com resultado. |
| Relatório de execução da Sprint 3 (QA) | [relatorio-execucao-testes-sprint-3.md](../../Sprint03/testes/relatorio-execucao-testes-sprint-3.md) | Execuções de 22/11 no commit `6af58f6`. |
| Relatório de cobertura RF12–RF18 | [relatorio-cobertura-testes-automatizados.md](../../Sprint03/testes/relatorio-cobertura-testes-automatizados.md) | Execuções de 23/11 nos commits `aff8634` e `7e48a5b`. |
| Validação mobile contra a API real | [s3-mob-03-validacao.json](../../Sprint03/evidencias/s3-mob-03-validacao.json) | Execução de 22/11 no Expo Web. |
| Capturas de tela | [release2/evidencias](../../evidencias/) | 37 imagens dos fluxos web e mobile. |
| Código e testes | `backend/src`, `backend/test`, `web/src`, `web/cypress/e2e`, `mobile/src` | Implementação por RF e testes. |
| Histórico Git | `git log`, `git show --stat`, PRs #27 a #41 | Commits e merges de cada implementação. |

## 5. Critérios de rastreabilidade

A cadeia usada é RF → PBI → implementação → cenário → execução → resultado → evidência versionada. Cada elo foi conferido em pelo menos uma fonte, citada na linha.

Nível de comprovação de cada linha:

| Estado | Quando uso |
|---|---|
| COMPROVADO | Há fonte verificável para o elo ou para a linha inteira. |
| PARCIALMENTE COMPROVADO | Há informação, mas falta algum elo. A coluna de observação diz qual. |
| NÃO COMPROVADO | Não encontrei fonte que confirme a relação. |
| PENDENTE | A atividade ainda não foi executada ou documentada. |
| NÃO APLICÁVEL | O elo não se aplica à linha. |

Resultado dos cenários: APROVADO, REPROVADO, PENDENTE, EM ANDAMENTO, BLOQUEADO e NÃO APLICÁVEL, com o sentido definido na task.

Regras aplicadas:

1. Arquivo de teste não é prova de execução. Só conto como executado o que tem data, commit e resultado registrados.
2. Implementação integrada não é teste aprovado. As duas coisas ficam em colunas separadas.
3. Evidência versionada é a que tem commit, tag ou identificador de execução verificável. Arquivo sem commit fica como "não versionado".
4. Defeitos têm o ID da fonte de origem. O único defeito novo (DF-01) foi observado na execução desta matriz e está marcado assim.
5. Para a Sprint 3, o repositório não tem ID de PBI. Os documentos só citam entregas e tasks (S3-BE-02, S3-W2-02 etc.). Nesses casos, a coluna PBI traz as tasks e o elo PBI fica NÃO COMPROVADO.

## 6. Matriz de requisitos, PBIs, defeitos e cenários

### Bloco A: requisitos funcionais

Requisitos no escopo da Release 2 (RF12 a RF22, conforme o [README da Release 2](../../README.md), seção "Escopo funcional"). Nas linhas de RF12 a RF18, a descrição vem da seção 4 dos [contratos RF12–RF18](../../Sprint03/contratos-api-rf12-rf18.md); nas de RF19 a RF22, dos títulos da seção 3 do README.

| ID | RF | PBI / tasks | Implementação (camada, local, versão) | Cenários | Defeito | Resultado atual | Evidência | Comprovação |
|---|---|---|---|---|---|---|---|---|
| MR-A01 | RF12: Agendar visitas para os participantes incluídos. | Sprint 3: S3-BE-02, S3-W1-02/03/04, S3-W2-02 (sem ID de PBI no repositório). | API: `participant-visits.controller.ts`, E01 `GET .../participants`, E02 `POST .../scheduled-visits` e E03 `GET .../scheduled-visits` (PR #32, `f3a9132`). Web: `ScheduleVisitForm` (PR #33, `6f7e51c`) e `ParticipantSchedulePanel` (PR #34, `fa7390b`). | B-01 a B-04 | Nenhum identificado | APROVADO na Sprint 3. Regressão da Sprint 4 PENDENTE. | EV-07, EV-08, EV-09, EV-11 | PARCIAL: falta ID de PBI |
| MR-A02 | RF12 (leitura do protocolo para agendar) | S3C-PBI02 (P06). Tasks S3C-BE-03 e S3C-QA-01. Ligação com RF12: [contratos](../../Sprint03/contratos-api-rf12-rf18.md), seção 10.3 ("Impacta RF12"), e [especificação da PO](../especificacao-de-contratos-e-aceite-po-sc3.md), roteiro "RF06/RF12 · Permissões". | API: `visits.controller.ts`, `GET /studies/:studyId/visits` e `.../activities`, com `assertTeamStudyReadAccess` em `studies.service.ts`. Leitura do Coordenador já presente na Sprint 3 (D-01). Nenhum commit da Sprint 4 associado à S3C-BE-03 foi encontrado; o único commit da Sprint 4 nesses testes é `050beff` (testes de autorização). | B-20 a B-26 | DV-01, DV-02 | APROVADO em 30/11, com 2 divergências documentais e 2 cenários bloqueados (S3C-QA-01). Atualizado em 06/12: os 2 bloqueados passaram na reexecução; DV-02 resolvida. | EV-12 (não versionado), EV-13. Atualizado em 06/12: ambas versionadas. | PARCIAL: evidência ainda não versionada; aceite de P06 depende de DV-01. Atualizado em 06/12: com o contrato da Sprint 4 como referência, o DV-01 virou o DF-05; P06 reprovado até a correção. Atualizado em 07/12: DF-05 corrigido em `1db9513`; P06 atendido nas visitas e atividades (S3C-QA-01, 54/54). |
| MR-A03 | RF12 (regressão da Sprint 3) | S4-W1-04 (Sonally) e S4-QA-05 (Zeton), pai S4-INT/S4-REL. Plano, seção 6, linha "Regressão S3 · RF12–RF18". | Sem mudança de código na Sprint 4 até `958a006`. | B-40 | Não há | PENDENTE. Atualizado em 09/12: APROVADO na regressão final sobre `0e2cc4a` (B-40). | Evidência pendente. Atualizado em 09/12: EV-19. | PENDENTE. Atualizado em 09/12: PARCIAL; falta o ID de PBI da Sprint 3. |
| MR-A04 | RF13: Registrar a realização, ausência ou cancelamento de visitas. | Sprint 3: S3-BE-03, S3-W2-03. | API: E04 `PATCH /studies/:studyId/scheduled-visits/:id/status` (PR #32, `f3a9132`). Web: `VisitStatusForm` (PR #33, `6f7e51c`). | B-05 a B-07 | Nenhum identificado | APROVADO na Sprint 3. Regressão PENDENTE. | EV-07, EV-08, EV-09, EV-11 | PARCIAL: falta ID de PBI |
| MR-A05 | RF14: Registrar resultados fictícios das avaliações previstas. | Sprint 3: S3-BE-04, S3-W2-04. | API: E05 e E06 `.../scheduled-visits/:id/results` (PR #32). Web: `VisitResultsPanel` e `StudyScheduledVisitsSection` (PR #33). | B-08 a B-10 | Nenhum identificado | APROVADO na API e nos componentes. Sem spec Cypress. Regressão PENDENTE. | EV-08, EV-09, EV-11 | PARCIAL: falta ID de PBI e E2E web |
| MR-A06 | RF15: Consultar o histórico de visitas e avaliações de um participante. | Sprint 3: S3-BE-05, S3-W2-05. | API: E07 `GET .../participants/:participationId/history` (PR #32). Web: `ParticipantHistoryPanel` em `web/src/visits` (PR #33) e em `web/src/participants` (PR #34). | B-11 a B-13 | Duplicidade de implementação web (README, seção 8) | APROVADO na API e nos componentes. CT-RF15-08 (E2E web) não verificado. | EV-08, EV-09, EV-11 | PARCIAL: falta ID de PBI e E2E web |
| MR-A07 | RF16: Registrar a retirada de um participante do estudo. | Sprint 3: S3-BE-06, S3-W2-06. | API: E08 `POST .../participants/:participationId/withdrawal` (PR #32). Web: `WithdrawalForm` (PR #33) e `WithdrawalPanel` (PR #34). | B-14 a B-16 | Nenhum identificado | APROVADO na API e nos componentes. CT-RF16-09 (E2E web) não verificado. | EV-08, EV-09, EV-11 | PARCIAL: falta ID de PBI e E2E web |
| MR-A08 | RF17: Permitir ao participante consultar os estudos em que está incluído. | Sprint 3: S3-BE-07, S3-MOB-03, S3-MOB-05. | API: E09 `GET /me/studies` em `participant-self-service.controller.ts` (PR #32). Mobile: `HomeScreen` e `participantStudiesApi.ts` (PRs #29 `e2d83d2` e #37 `7e48a5b`); sessão em `AuthContext` (PR #27 `43da786`). | B-17, B-18 | P-01 | APROVADO na API, em testes mobile com API simulada e numa validação manual. E2E mobile indisponível. Atualizado em 09/12: E2E mobile (S4-QA-03) aprovado no GitHub Actions, run 48445813535 (EV-20); estudos consultados no app na S4-QA-05 (EV-19). | EV-08, EV-09, EV-10 | PARCIAL: falta ID de PBI, E2E mobile e fluxo real (P-01) |
| MR-A09 | RF17 e RF18 (vínculo da conta) | S3C-PBI01 (P07 a P09). Tasks S3C-BE-01, S3C-BE-02, S3C-W2-01, S3C-W1-01 e S3C-QA-03. Ligação: [contratos](../../Sprint03/contratos-api-rf12-rf18.md), seção 10.3 ("Impacta RF17–RF18"). | API: S3C-BE-02 integrada (PR #40, `594a497`; `assertLinkedCandidate` em `candidates.service.ts`). S3C-BE-01 integrada no PR #39 e revertida em `110b38f`/`958a006`. Web e mobile: nenhum commit da Sprint 4 encontrado. | B-30, B-31, B-41 | P-01, DF-01, A01 a A04 | EM ANDAMENTO. Teste E2E do vínculo REPROVADO em 30/11 (DF-01). | EV-13 | PARCIAL. Atualizado em 07/12: `candidate-link` 23/23 e DF-01 fechado; jornada pela interface aprovada (B-46). |
| MR-A10 | RF18: Exibir as próximas visitas e seu histórico de comparecimento. | Sprint 3: S3-BE-07, S3-MOB-04, S3-MOB-05. | API: E10 `GET /me/visits?scope=upcoming\|history` (PR #32). Mobile: `VisitsScreen` e `participantVisitsApi.ts` (PRs #30 `12c7f0f` e #37 `7e48a5b`). | B-19 | P-01, DF-02, DF-03 | APROVADO na API e nos testes mobile com API simulada. CT-RF18-10 a CT-RF18-12 em aberto. Atualizado em 09/12: E2E mobile (S4-QA-03) aprovado no run 48445813535 (EV-20); visitas, confirmação e decisões conferidas no app na S4-QA-05 (EV-19). | EV-08, EV-09, EV-10 | PARCIAL |
| MR-A11 | RF19: Permitir confirmar presença prevista ou solicitar reagendamento. | S4-PBI19. Tasks S4-BE-01, S4-MOB-01, S4-MOB-02, S4-PO-07, S4-W2-03. | NÃO IDENTIFICADA. Não há endpoint em `backend/src` (só a tabela `solicitacoes_visita`, migration `014`). Telas visuais no mobile e na web, segundo o README, seção 3. | B-42 | Não há | PENDENTE. Atualizado em 07/12: API implementada (`67d637a`, `1db9513`, `f1bcc1f`): `PUT /me/visits/:id/confirmation` e `POST /me/visits/:id/reschedule-requests`; mobile em `11385b5` e `0bc89aa`. Testes de outras tasks aprovados em `participant-self-service.e2e-spec.ts`. Atualizado em 09/12: roteiro B-42 APROVADO na S4-QA-05 sobre `0e2cc4a`. | Evidência pendente. Atualizado em 07/12: EV-17. Atualizado em 09/12: EV-19. | PARCIAL: só RF → PBI. Atualizado em 07/12: implementação e teste automatizado identificados; roteiro B-42 não executado. Atualizado em 09/12: cadeia completa quando a EV-19 for versionada. |
| MR-A12 | RF20: Permitir solicitar retirada voluntária do estudo. | S4-PBI20. Tasks S4-BE-02, S4-MOB-03, S4-PO-07. | NÃO IDENTIFICADA. Não há endpoint. | B-43 | Não há | PENDENTE. Atualizado em 07/12: API implementada (`POST /me/participations/:id/withdrawal-requests` e processamento em `participant-visits.controller.ts`); mobile em `0476fb6`. Testes de outras tasks aprovados (backend e Cypress `s4-rf20-rf21.cy.ts`). Atualizado em 09/12: roteiro B-43 APROVADO na S4-QA-05 sobre `0e2cc4a`. | Evidência pendente. Atualizado em 07/12: EV-17. Atualizado em 09/12: EV-19. | PARCIAL: só RF → PBI. Atualizado em 07/12: implementação e teste automatizado identificados; roteiro B-43 não executado. Atualizado em 09/12: cadeia completa quando a EV-19 for versionada. |
| MR-A13 | RF21: Painel com candidatos, participantes incluídos e visitas. | S4-PBI21. Tasks S4-BE-03, S4-W2-01, S4-W2-05. | API de indicadores NÃO IDENTIFICADA. Existe `GET /studies/acompanhamento`, que lista estudos e não calcula indicadores. Web parcial, segundo o README. | B-44 | Não há | PENDENTE. Atualizado em 07/12: indicadores calculados na API (teste "RF21 agrega contagens") e painel web em `web/src/monitoring`. Cypress `s4-rf20-rf21.cy.ts` aprovado (estudo vazio e permissões). Atualizado em 09/12: roteiro B-44 APROVADO na S4-QA-05 sobre `0e2cc4a`. | Evidência pendente. Atualizado em 07/12: EV-17. Atualizado em 09/12: EV-19. | PARCIAL: só RF → PBI. Atualizado em 07/12: implementação e teste automatizado identificados; roteiro B-44 não executado. Atualizado em 09/12: cadeia completa quando a EV-19 for versionada. |
| MR-A14 | RF22: Relatório simplificado de recrutamento e acompanhamento por estudo. | S4-PBI22. Tasks S4-BE-04, S4-W2-02. | NÃO IDENTIFICADA. Tela web com dados fixos, segundo o README. | B-45 | Não há | PENDENTE. Atualizado em 07/12: `GET .../report` na API e `ReportView` na web; o Cypress cobre só o 404 com estudo inexistente. Atualizado em 09/12: roteiro B-45 APROVADO na S4-QA-05 sobre `0e2cc4a`. | Evidência pendente. Atualizado em 07/12: EV-17. Atualizado em 09/12: EV-19. | PARCIAL: só RF → PBI. Atualizado em 07/12: implementação identificada; roteiro B-45 não executado. Atualizado em 09/12: cadeia completa quando a EV-19 for versionada. |

#### Requisitos herdados da Release 1 tocados pela Sprint 4

O plano diz que a Sprint 4 "preserva RF01–RF11" e que os PBIs S3C mexem em alguns deles. Ficam aqui, separados, e não entram no indicador da seção 11.

| ID | RF | PBI / tasks | Implementação | Cenários | Defeito | Resultado atual | Evidência | Comprovação |
|---|---|---|---|---|---|---|---|---|
| MR-A15 | RF01 (conta Participante criada pelo Administrador) | S3C-PBI01, task S3C-W1-01 (Sonally). Ligação: especificação da PO, seção b ("O Administrador cria e ativa a conta de Participante em RF01"). | API: `POST /users` já aceita o perfil Participante (testado em `access.e2e-spec.ts`). Web: em `UsersPage.tsx`, a opção Participante só aparece na edição de uma conta que já é Participante; não há commit da S3C-W1-01. | B-46 | Não há | PENDENTE. Atualizado em 07/12: APROVADO pela interface (B-46). | Evidência pendente. Atualizado em 07/12: EV-17. | PARCIAL |
| MR-A16 | RF06 (visitas previstas: leitura pelo Coordenador) | S3C-PBI02. Ligação: roteiro "RF06/RF12 · Permissões" da especificação. | Igual a MR-A02. | B-20 a B-26 | DV-01, DV-02 | APROVADO com divergências (S3C-QA-01). Atualizado em 06/12: DV-02 resolvida; DV-01 continua. | EV-12 (não versionado). Atualizado em 06/12: versionada. | PARCIAL: evidência não versionada. Atualizado em 06/12: B-21 e T03-B reprovados pelo DF-05, com o contrato da Sprint 4 como referência. Atualizado em 07/12: DF-05 corrigido; B-21 e T03-B aprovados. |
| MR-A17 | RF06 (edição de visita prevista, D09) | S3C-PBI03 (P04 e P05). Tasks S3C-BE-04, S3C-W1-02, S3C-W1-03. O plano não cita o RF; a ligação com RF06 foi deduzida pelo tema (visitas previstas e atividades). | NÃO IDENTIFICADA: não existe `PATCH /studies/:studyId/visits/:visitId` (confirmado em S3C-QA-01, T04-PATCH). Atualizado em 06/12: API implementada em `c329308` (S3C-BE-04), `visits.controller.ts` e `visits.service.ts`, integrada na `feature/QA-zeton` em `43996ef`. Web (S3C-W1-02/03) não conferida. | B-25, B-47 | DV-02 | BLOQUEADO até a S3C-BE-04. Atualizado em 06/12: permissões da API APROVADAS (B-25); roteiro D09 completo (B-47) PENDENTE. | Evidência pendente. Atualizado em 06/12: EV-12, seção 13. | NÃO COMPROVADO (RF ↔ PBI) |
| MR-A18 | RF08 a RF11 (recrutamento com vínculo obrigatório) | S3C-PBI01 (S3C-BE-02, S3C-W2-01) e S3C-PBI07 (S3C-QA-03). Ligação: plano, seção 6 ("RF08–RF11 passam com vínculo obrigatório"). | API: PR #40 (`594a497`), commits `4ac3d92` e `f34bce2`. Web: o formulário já tinha `id_usuario` desde `e9ec648` (08/11); não há commit da S3C-W2-01. | B-31, B-32, B-48 | P-01, DF-01, A01 a A04 | EM ANDAMENTO. Suítes E2E de consentimento, elegibilidade e inclusão APROVADAS em 30/11. `candidate-link` REPROVADA. Atualizado em 07/12: todas as suítes RF08–RF11 aprovadas (65/65), Cypress 27/27 e bloqueios B-48 aprovados (S3C-QA-03). | EV-13. Atualizado em 07/12: EV-16. | PARCIAL |

#### PBIs da Sprint 4 sem RF associado nos documentos

| PBI | Origem | Tasks | Situação em 30/11 | Observação |
|---|---|---|---|---|
| S3C-PBI04: Aceitar termo no primeiro acesso | P01, P02; decisões D01, D02, D08 | S3C-PO-02, S3C-BE-05, S3C-MOB-01 | Especificação publicada (`a746fdb`). Não existe `/me/consents` em `backend/src`. O mobile tem um termo com aceite só em memória (README, seção 3). | A especificação separa este aceite do consentimento RF10, então não o associo ao RF10. |
| S3C-PBI05: Auditar transições e rastrear testes | P03; decisões D04, D05 | S3C-BE-06, S3C-QA-02 | Tabela `auditoria` existe (migration `015`). Nenhuma gravação em `backend/src`. Esta matriz é a S3C-QA-02. | Transversal. |
| S3C-PBI06: Harmonizar dados demonstrativos | P10 | S3C-MOB-02 | Nenhum commit identificado. | Relacionado a DF-03. |
| S3C-PBI07: Registrar decisões e regredir recrutamento | P01 a P11, incluindo a decisão P11 | S3C-PO-01, S3C-QA-03 | Ata publicada na v1.1, ainda "Em revisão". S3C-QA-03 não executada. | Ver a seção 9 (P11). |

### Bloco B: cenários de validação

O tipo de teste segue a sigla do checklist: E2E-BE é Jest/Supertest com PostgreSQL; UNIT-BE e WEB são testes unitários e de componente; CYP é Cypress com Web, API e banco reais; MOB é Jest mobile com API simulada; MOB-REAL é a validação manual do mobile contra a API real; CAP são as capturas de tela; HTTP é requisição manual à API.

| ID | Cenário | RF / PBI | Tipo e local | Execução (data, commit, ambiente) | Responsável | Resultado | Evidência |
|---|---|---|---|---|---|---|---|
| B-01 | CT-RF12-01 a CT-RF12-09: listar participantes, agendar, validar vínculo, limite, datas e concorrência | RF12 | E2E-BE: `backend/test/participant-visits.e2e-spec.ts` | 23/11, `7e48a5b`, PostgreSQL do Compose (10 suítes, 108 testes) | Análise de 23/11 (registrada no relatório de cobertura) | APROVADO (9 de 9 itens marcados) | EV-08, EV-09 |
| B-02 | Mesmas regras de RF12 na suíte completa | RF12 | E2E-BE + UNIT-BE (`test:coverage:all`) | 22/11, `6af58f6` (33 suítes, 348 testes) | Letícia (QA da Sprint 3) | APROVADO | EV-07 |
| B-03 | Fluxo web de agendamento até a atualização de situação | RF12, RF13 | CYP: `web/cypress/e2e/rf12-rf13-agendamento-situacao.cy.ts` (commit `d432843`) | 22/11, `6af58f6`, Web + API + PostgreSQL locais (11 specs, 54 testes) | Letícia (S3-QA-06) | APROVADO | EV-07 |
| B-04 | Agendamento pela interface, com e sem visita prevista | RF12 | CAP: `Agendamento_de_visita_com_visita_prevista_.png`, `Agendamento_de_visita_sem_visita_prevista.png`, `Visita_agendada.png` | Datas das capturas não registradas nos arquivos; versionadas em `fb8f689` | Não identificado | Comportamento exibido, sem resultado esperado registrado | EV-11 |
| B-05 | CT-RF13-01 a CT-RF13-08: transições, autorização, concorrência e rollback | RF13 | E2E-BE: `participant-visits.e2e-spec.ts` | 23/11, `7e48a5b` | Análise de 23/11 | APROVADO (8 de 8) | EV-08, EV-09 |
| B-06 | RF13 no Cypress | RF13 | CYP (igual a B-03) | 22/11, `6af58f6` | Letícia | APROVADO | EV-07 |
| B-07 | Visita marcada como Realizada e como Cancelada pela interface | RF13 | CAP: `Coordenador_registrando_visita_realizada.png`, `Coordenador_visita_realizada_na_agenda.png`, `Coordenador_visita_cancelada.png`, `Pesquisador_visita_cancelada_por_coordenador.png`, `Coordenador_atualizando_situação_visita.png` | Imagens versionadas em `fb8f689` (24/11). O commit do código capturado não está registrado nas imagens. | Não identificado nos artefatos | Comportamento exibido | EV-11 |
| B-08 | CT-RF14-01 a CT-RF14-08: atividades, registro, autorização, duplicidade e rollback | RF14 | E2E-BE: `participant-visits.e2e-spec.ts`; UNIT-BE: `assessment-results.service.spec.ts`; WEB: `VisitResultsPanel.test.tsx` | 23/11, `7e48a5b` e `aff8634` | Análise de 23/11 | APROVADO (8 de 8) | EV-08, EV-09 |
| B-09 | RF14 de ponta a ponta na web | RF14 | Não existe spec Cypress | Não há | Não há | PENDENTE | Evidência pendente |
| B-10 | Registro de resultado pela interface | RF14 | CAP: `Pesquisador_registrando_resultado.png`, `Pesquisador_resultado_registrado.png` | Versionadas em `fb8f689` | Não identificado nos artefatos | Comportamento exibido | EV-11 |
| B-11 | CT-RF15-01 a CT-RF15-07: histórico cronológico, sem visitas, sem resultados e isolamento | RF15 | E2E-BE + WEB | 23/11, `7e48a5b` e `aff8634` | Análise de 23/11 | APROVADO (7 de 7) | EV-08, EV-09 |
| B-12 | CT-RF15-08: histórico pela web de ponta a ponta | RF15 | Não existe spec Cypress | Não há | Não há | PENDENTE | Checklist, item em aberto |
| B-13 | Histórico com resultado pela interface | RF15 | CAP: `Pesquisador_historico_com_resultado.png` | Versionada em `fb8f689` | Não identificado nos artefatos | Comportamento exibido | EV-11 |
| B-14 | CT-RF16-01 a CT-RF16-08: retirada, preservação do histórico, permissões e rollback | RF16 | E2E-BE + WEB | 23/11, `7e48a5b` e `aff8634` | Análise de 23/11 | APROVADO (8 de 8) | EV-08, EV-09 |
| B-15 | CT-RF16-09: retirada pela web de ponta a ponta | RF16 | Não existe spec Cypress | Não há | Não há | PENDENTE | Checklist, item em aberto |
| B-16 | Retirada pela interface | RF16 | CAP: `Coordenador_formulario_retirada.png`, `Coordenador_confirmacao_retirada.png`, `Coordenador_participante_retirada_historico_preservado.png` | Versionadas em `fb8f689` | Não identificado nos artefatos | Comportamento exibido | EV-11 |
| B-17 | CT-RF17-01 a CT-RF17-08: estudos próprios, lista vazia e autorização (API); telas com API simulada (mobile) | RF17 | E2E-BE: `participant-self-service.e2e-spec.ts`; MOB: `HomeScreen.test.tsx`, `participantStudiesApi.test.ts` | 23/11, `7e48a5b` e `aff8634` (mobile: 14 suítes, 127 testes) | Análise de 23/11 | APROVADO (8 de 8). CT-RF17-09 (E2E mobile) indisponível. | EV-08, EV-09 |
| B-18 | Consulta autenticada a `/me/studies` no Expo Web contra a API real | RF17 | MOB-REAL | 22/11, 21:31 UTC (`checkedAt`); o commit não está no arquivo | Não identificado no artefato | APROVADO (`"result": "passed"`) | EV-10 |
| B-19 | CT-RF18-01 a CT-RF18-09: escopos `upcoming`/`history`, ordenação e isolamento | RF18 | E2E-BE + MOB | 23/11, `7e48a5b` e `aff8634` | Análise de 23/11 | APROVADO (9 de 9). CT-RF18-10 divergente; CT-RF18-11 e CT-RF18-12 não verificados. | EV-08, EV-09 |
| B-20 | T01: Coordenador lista as visitas previstas do próprio estudo | RF12, RF06 / S3C-PBI02 | HTTP com API isolada | 30/11, `958a006`, schema descartável | Zeton | APROVADO (200) | EV-12 |
| B-21 | T02: Coordenador lista as visitas de estudo de outro Pesquisador | RF12, RF06 / S3C-PBI02 | HTTP | 30/11, `958a006` | Zeton | DIVERGÊNCIA DOCUMENTAL (200; o contrato da Sprint 4 pede 403). Atualizado em 06/12: REPROVADO pelo contrato da Sprint 4 (DF-05); 200 também na reexecução sobre `43996ef`. Atualizado em 07/12: APROVADO (403 para Coordenador sem vínculo; 200 para o vinculado), sobre `867f408`. | EV-12 |
| B-22 | T02-F: Coordenador em estudo em planejamento | RF06 / S3C-PBI02 | HTTP | 30/11, `958a006` | Zeton | APROVADO (403) | EV-12 |
| B-23 | T03-A, T03-B e T03-X: atividades no próprio estudo, em outro estudo e com IDs cruzados | RF06 / S3C-PBI02 | HTTP | 30/11, `958a006` | Zeton | T03-A APROVADO; T03-B DIVERGÊNCIA DOCUMENTAL; T03-X APROVADO (404). Atualizado em 06/12: T03-B REPROVADO (DF-05). Atualizado em 07/12: os três APROVADOS. | EV-12 |
| B-24 | T04-POST-V, T04-POST-A e T04-INT: Coordenador tenta cadastrar visita e atividade; integridade depois | RF06 / S3C-PBI02 | HTTP | 30/11, `958a006` | Zeton | APROVADO (403; dados preservados) | EV-12 |
| B-25 | T04-PATCH: Coordenador tenta editar visita prevista | RF06 / S3C-PBI02, S3C-PBI03 | HTTP | 30/11, `958a006`. Atualizado em 06/12: reexecutado sobre `43996ef`, banco descartável. | Zeton | BLOQUEADO (rota inexistente, 404 de roteamento). Atualizado em 06/12: APROVADO. Coordenador, Administrador, Participante e Pesquisador de outro estudo recebem 403; sem login, 401; visita de outro estudo, 404; dados preservados; dono edita com 200. | EV-12 |
| B-26 | T05: Pesquisador dono, Pesquisador de outro estudo, Administrador, Participante e sem login | RF06 / S3C-PBI02 | HTTP | 30/11, `958a006` | Zeton | APROVADO (26 verificações) | EV-12 |
| B-30 | Vínculo do candidato usando o ID retornado por `GET /users/eligible-participants` | RF17, RF18, RF08 / S3C-PBI01 | E2E-BE: `backend/test/candidate-link.e2e-spec.ts` (commit `f34bce2`) | 30/11, `958a006`, PostgreSQL local em schema descartável | Zeton (rodada desta matriz) | REPROVADO: 1 de 23 testes falhou (`expected 200, got 403` na linha 64). Atualizado em 07/12: APROVADO, 23/23 em `4e05dda` e em `867f408`. | EV-13, EV-16 |
| B-31 | Demais regras do vínculo obrigatório, legado D10 e bloqueios RF09 a RF11 | RF08 a RF11 / S3C-PBI01 | E2E-BE: `candidate-link`, `consent`, `eligibility`, `inclusion` e `studies` | 30/11, `958a006` | Zeton (rodada desta matriz) | APROVADO (os outros 22 testes de `candidate-link` e as demais suítes passaram) | EV-13 |
| B-32 | Cadastro de candidato no Cypress com conta vinculada | RF08 / S3C-PBI01 | CYP: `web/cypress/e2e/rf08-candidatos.cy.ts` (ajustado em `f34bce2`) | Não há execução registrada depois de `f34bce2`. Atualizado em 07/12: 05/12 (`4e05dda`) e 07/12 (`867f408`), Web + API + PostgreSQL locais. | Não há. Atualizado em 07/12: Zeton (S3C-QA-03). | PENDENTE. Atualizado em 07/12: APROVADO, 6/6. | Evidência pendente. Atualizado em 07/12: EV-16. |
| B-40 | Regressão de RF12 a RF18 no candidato integrado | RF12 a RF18 | Plano: S4-W1-04, S4-MOB-04, S4-QA-05 | Não executada Atualizado em 09/12: 09/12, `0e2cc4a`, PostgreSQL 17 descartável; backend 461/461, Vitest 886/886, Jest mobile 198/198, Cypress 61/62 (a falha é do DF-08, fora de RF12–RF18). | Sonally, Laryssa, Zeton Atualizado em 09/12: Zeton (S4-QA-05). | PENDENTE Atualizado em 09/12: APROVADO. RF14 e RF15 só nas suítes de backend e de componentes. | Evidência pendente Atualizado em 09/12: EV-19. |
| B-41 | Isolamento entre duas contas no mesmo aparelho e identidades do roteiro | RF17, RF18 / S3C-PBI01, S3C-PBI06 | Roteiro de aceite da PO ("RF17–RF18 · Isolamento") | Não executado Atualizado em 09/12: na S4-QA-05, P1 e P2 entraram em sequência no mesmo emulador, mas o roteiro de isolamento não foi executado por completo. | A definir (S4-MOB-04, S4-QA-05) | PENDENTE Atualizado em 09/12: continua PENDENTE. | Evidência pendente |
| B-42 | Confirmar presença; pedido com motivo e data chega ao coordenador; a visita só muda depois da aprovação | RF19 / S4-PBI19 | Plano, seção 6 (S4-QA-03, S4-QA-05) | Não executado Atualizado em 09/12: 09/12, `0e2cc4a`, app no emulador + web + API + PostgreSQL; mais 5 cenários de borda pela API. | Zeton Atualizado em 09/12: Zeton (S4-QA-05). | PENDENTE Atualizado em 09/12: APROVADO. Confirmação persistida sem duplicar; pedido chegou ao Coordenador; X só mudou para 21/12 depois do aceite; Y recusado manteve 17/12. | Evidência pendente Atualizado em 09/12: EV-19 (seções 5 e 6; capturas m03 a m08, m14 a m16, w02 e w03). |
| B-43 | Pedido de retirada pendente visível na web; processamento atualiza participação e app; reenvio não duplica | RF20 / S4-PBI20 | Plano, seção 6 (S4-BE-02, S4-PO-07, S4-QA-05) | Não executado Atualizado em 09/12: 09/12, `0e2cc4a`, app + web + API + PostgreSQL; mais 3 cenários pela API. | Lethycia, Letícia, Zeton Atualizado em 09/12: Zeton (S4-QA-05). | PENDENTE Atualizado em 09/12: APROVADO. Pedido pendente na web; a efetivação levou a participação a Retirado e o app mostrou Retirado; o candidato continuou Incluído; o reenvio devolveu o mesmo pedido. | Evidência pendente Atualizado em 09/12: EV-19 (seções 5 e 6; capturas m09 a m13 e w03). |
| B-44 | Seis indicadores iguais a uma contagem conhecida, inclusive estudo vazio, só em estudos autorizados | RF21 / S4-PBI21 | Plano, seção 6 (S4-W2-04, S4-W2-05) | Não executado Atualizado em 09/12: 09/12, `0e2cc4a`, quatro fotografias da massa. | Marcella Atualizado em 09/12: Zeton (S4-QA-05). | PENDENTE Atualizado em 09/12: APROVADO. Banco, painel e relatório iguais para Pesquisador e Coordenador, inclusive no estudo vazio; 403 para Coordenador sem vínculo e Pesquisador de outro estudo; 401 sem sessão. | Evidência pendente Atualizado em 09/12: EV-19 (seção 7; arquivos 20 a 23; capturas w01, w04 e w11). |
| B-45 | Resumo, detalhe e impressão ou exportação com o estudo e os totais corretos | RF22 / S4-PBI22 | Plano, seção 6 (S4-W2-02, S4-W2-04) | Não executado Atualizado em 09/12: 09/12, `0e2cc4a`, web no Chrome headless. | Marcella Atualizado em 09/12: Zeton (S4-QA-05). | PENDENTE Atualizado em 09/12: APROVADO. Tela e PDF dos estudos A e B com código, título e totais da contagem. | Evidência pendente Atualizado em 09/12: EV-19 (capturas w05 a w10). |
| B-46 | Admin cria conta Participante; Coordenador seleciona a conta obrigatória (D03) | RF01, RF08 / S3C-PBI01 | Roteiro "D03 · Cadastro e inclusão" | Não executado. Atualizado em 07/12: executado pela spec `s4-qa-02-fluxo-completo.cy.ts` em 07/12 (`867f408`), duas rodadas. | A definir (S3C-QA-03). Atualizado em 07/12: Zeton (S4-QA-02). | PENDENTE. Atualizado em 07/12: APROVADO. | Evidência pendente. Atualizado em 07/12: EV-18. |
| B-47 | Editar nome, intervalo e descrição de visita já agendada; tentar reordenar ou mudar atividades (D09) | RF06 / S3C-PBI03 | Roteiro "D09 · Edição" | Bloqueado: rota não implementada. Atualizado em 06/12: a rota existe, mas o roteiro ainda não foi executado. | A definir (S4-W1-05) | BLOQUEADO. Atualizado em 06/12: PENDENTE. | Evidência pendente |
| B-48 | Rejeição sem conta, sem consentimento e sem vaga | RF08 a RF11 / S3C-PBI07 | S3C-QA-03 e roteiro "RF08–RF11 · Bloqueios" | Não executado como task. Parte das regras passou na API em B-31. Atualizado em 07/12: executado na S3C-QA-03 em 05/12 e 07/12. | Zeton | PENDENTE. Atualizado em 07/12: APROVADO (sem conta 422 `CONTA_PARTICIPANTE_INVALIDA`, sem consentimento 400 `CONSENT_MISSING`, sem vaga 400 `STUDY_FULL`; banco sem alteração). | Evidência pendente. Atualizado em 07/12: EV-16. |
| B-49 | Um evento de auditoria por mudança de situação; edição descritiva sem evento; rollback (D04, D05) | S3C-PBI05 | Roteiro "D04–D05 · Auditoria" | Não executado; sem implementação Atualizado em 09/12: 09/12, `0e2cc4a`, pela API e no banco. | A definir Atualizado em 09/12: Zeton (S4-QA-05). | PENDENTE Atualizado em 09/12: APROVADO. Um evento por mudança de situação (RF19-06, RF20-04), edição descritiva sem evento (D05: 45 → 45) e rollback coberto pelo teste 4137 do backend. | Evidência pendente Atualizado em 09/12: EV-19 (seção 6). |
| B-50 | Retirada deixa a participação Retirada e o recrutamento Incluído (D06) | RF16, RF20 | Roteiro "D06 · Retirada" | Não executado como cenário de aceite Atualizado em 09/12: 09/12, `0e2cc4a`, retirada pedida no app e efetivada na web. | A definir Atualizado em 09/12: Zeton (S4-QA-05). | PENDENTE Atualizado em 09/12: APROVADO. Participação Retirado e candidato Incluído. | Evidência pendente Atualizado em 09/12: EV-19 (seção 5). |
| B-51 | Termo no primeiro acesso, por estudo, sem pedir dados complementares (D01, D02, D08 e P11) | S3C-PBI04, S3C-PBI07 | Plano, seção 6; casos de aceite da especificação, seção "Termo simulado" | Não executado Atualizado em 09/12: 09/12, manual no emulador (P1) e fluxo 1 do E2E S4-QA-03 no run 48445813535. | A definir (S4-MOB-06, S4-QA-03) Atualizado em 09/12: Zeton (S4-QA-05 e S4-QA-03). | PENDENTE Atualizado em 09/12: APROVADO. Depois do aceite, o app liberou o estudo sem pedir dados complementares (m01, m02). Do run, só o estado das etapas foi lido. | Evidência pendente Atualizado em 09/12: EV-19 e EV-20. |

## 7. Responsáveis e resultados

### Responsáveis por elo

| Elo | Sprint 3 (fonte: contratos, seção 10.2) | Sprint 4 (fonte: plano, anexo operacional) |
|---|---|---|
| Backend | Laryssa: S3-BE-02 a S3-BE-08 | Lethycia: S3C-BE-01 a 06, S4-BE-01 a 05 |
| Web | Marcella: S3-W1-02 a 04. Sonally: S3-W2-02 a 06 | Sonally: S3C-W1-01 a 03, S4-W1-01 a 05. Marcella: S3C-W2-01, S4-W2-01 a 06 |
| Mobile | Lethycia: S3-MOB-02 a 05 | Laryssa: S3C-MOB-01 e 02, S4-MOB-01 a 06 |
| QA | Letícia: S3-QA-03 e S3-QA-06 | Zeton: S3C-QA-01 a 03, S4-QA-01 a 06 |
| PO e decisões | Sem task de PO no planejamento da Sprint 3 | Letícia: S3C-PO-01 e 02, S4-PO-01 a 08 |

O Git mostra que os commits do usuário `moon-byme` em backend e mobile pertencem à Lethycia (identidade do autor no commit `050beff`).

### Resultados consolidados por RF

| RF | Implementação | Teste executado | Último resultado registrado | Pendência principal |
|---|---|---|---|---|
| RF12 | API e Web integradas | Sim (E2E-BE, CYP, HTTP) | APROVADO; divergência DV-01 no acesso do Coordenador. Atualizado em 06/12: REPROVADO no acesso do Coordenador a estudo alheio (DF-05). | Regressão da Sprint 4 e decisão sobre DV-01. Atualizado em 06/12: correção do DF-05. |
| RF13 | API e Web integradas | Sim (E2E-BE, CYP) | APROVADO | Regressão da Sprint 4 |
| RF14 | API e Web integradas | Sim (E2E-BE, WEB) | APROVADO | E2E web |
| RF15 | API e Web integradas | Sim (E2E-BE, WEB) | APROVADO | E2E web (CT-RF15-08) |
| RF16 | API e Web integradas | Sim (E2E-BE, WEB) | APROVADO | E2E web (CT-RF16-09) |
| RF17 | API e mobile integrados | Sim (E2E-BE, MOB, MOB-REAL) | APROVADO, com API simulada no mobile | P-01, DF-01, E2E mobile |
| RF18 | API e mobile integrados | Sim (E2E-BE, MOB) | APROVADO, com itens em aberto | DF-02, P-01, E2E mobile |
| RF19 | Não identificada | Não | PENDENTE Atualizado em 09/12: APROVADO na S4-QA-05. | Implementação Atualizado em 09/12: nenhuma; ver DF-08 e DF-09 no Bloco C. |
| RF20 | Não identificada | Não | PENDENTE Atualizado em 09/12: APROVADO na S4-QA-05. | Implementação Atualizado em 09/12: nenhuma; ver DF-08 e DF-09 no Bloco C. |
| RF21 | Web parcial; API de indicadores não identificada | Não | PENDENTE Atualizado em 09/12: APROVADO na S4-QA-05. | Implementação Atualizado em 09/12: nenhuma; ver DF-08 e DF-09 no Bloco C. |
| RF22 | Tela com dados fixos | Não | PENDENTE Atualizado em 09/12: APROVADO na S4-QA-05. | Implementação Atualizado em 09/12: nenhuma; ver DF-08 e DF-09 no Bloco C. |

## 8. Controle de evidências versionadas

| ID | Artefato | Local | Versão | Data | Vínculos | O que comprova |
|---|---|---|---|---|---|---|
| EV-01 | Plano da Sprint 4 | [planejamento.md](../planejamento.md) | `f0e96b9`, integrado em `21ffc2a` (PR #41) | 26/11 | Todos os PBIs, tasks e P11 | Planejamento: PBIs, responsáveis e critérios. Não é resultado de teste. |
| EV-02 | Especificação de contratos e aceite da PO | [especificacao-de-contratos-e-aceite-po-sc3.md](../especificacao-de-contratos-e-aceite-po-sc3.md) | Versão 1.1, estado "Em revisão"; commits `3c084d9` e `a746fdb`, integrados em `21ffc2a` | 26/11 | D01 a D10, roteiro de aceite, P11 (D08) | Decisões registradas, ainda sem aprovação final. |
| EV-03 | Ambiguidades da AB 4128 | [4128-ambiguidades-contrato.md](../4128-ambiguidades-contrato.md) | `4ac3d92`, integrado em `594a497` (PR #40) | 27/11 | S3C-PBI01, A01 a A04 | Interpretações da implementação do vínculo. |
| EV-04 | Contratos da API RF12–RF18 | [contratos-api-rf12-rf18.md](../../Sprint03/contratos-api-rf12-rf18.md) | `b9321e4` | 20/11 | RF12 a RF18, tasks, responsáveis | Definição dos RFs e endpoints. |
| EV-05 | Matriz de acesso RF12–RF18 | [matriz-acesso-e-identificacao-participante-rf12-rf18.md](../../Sprint03/matriz-acesso-e-identificacao-participante-rf12-rf18.md) | `b9321e4` | 20/11 | RF12 a RF18, P-01, D-01 a D-13 | Regras de acesso. |
| EV-06 | Diagramas RF12–RF18 | [diagramas-arquitetura-sequencia-rf12-rf18.md](../../Sprint03/diagramas-arquitetura-sequencia-rf12-rf18.md) | `b9321e4` | 20/11 | RF12 a RF18 | Arquitetura e sequência. |
| EV-07 | Relatório de execução da Sprint 3 | [relatorio-execucao-testes-sprint-3.md](../../Sprint03/testes/relatorio-execucao-testes-sprint-3.md) | Documento em `fb8f689`; execuções sobre `6af58f6` | Execuções de 22/11 | B-02, B-03, B-06 | Backend 33/33 suítes e 348/348 testes; Web 45/45 arquivos e 755/755 testes; Cypress 11/11 specs e 54/54 testes; Mobile 10/10 suítes e 72/72 testes. |
| EV-08 | Relatório de cobertura RF12–RF18 | [relatorio-cobertura-testes-automatizados.md](../../Sprint03/testes/relatorio-cobertura-testes-automatizados.md) | Documento em `fb8f689`; execuções sobre `aff8634` e `7e48a5b` | Execuções de 23/11 | B-01, B-05, B-08, B-11, B-14, B-17, B-19 | Backend unitário 23 suítes e 240 testes; E2E 10 suítes e 108 testes; Web 755 testes; Mobile 14 suítes e 127 testes; cobertura de linhas do backend. |
| EV-09 | Checklist RF12–RF18 | [checklist-rf12-rf18.md](../../Sprint03/testes/checklist-rf12-rf18.md) | `fb8f689` | 23/11 | Cenários CT-RF12-01 a CT-RF18-12 e CT-P01 | 62 itens com execução aprovada e 9 em aberto, cada um com motivo. |
| EV-10 | Validação mobile contra a API real | [s3-mob-03-validacao.json](../../Sprint03/evidencias/s3-mob-03-validacao.json) | `d3e5c30` | 22/11 | B-18 | Consulta autenticada a `/me/studies` e `/me/visits?scope=upcoming`, com `result: passed`. O commit do app testado não está registrado. |
| EV-11 | Capturas de tela da Release 2 | [release2/evidencias](../../evidencias/) (37 imagens) | `fb8f689`, integrado em `baf5f4d` (PR #38) | Versionadas em 24/11 | B-04, B-07, B-10, B-13, B-16 e fluxos de RF08 a RF11 | Comportamento visível na interface. Os arquivos não registram o commit do código nem o resultado esperado. As capturas de RF08 são anteriores ao vínculo obrigatório. |
| EV-12 | Relatório S3C-QA-01 | [relatorio-validacao-acesso-coordenador-s3c-qa-01.md](./relatorio-validacao-acesso-coordenador-s3c-qa-01.md) | NÃO VERSIONADO: arquivo sem commit em 30/11. Execução sobre `958a006`. Atualizado em 06/12: versionado em `0c58e5c`; reexecução sobre `43996ef` registrada em `a385130`. | 30/11 e 06/12 | B-20 a B-26 | 35 aprovados, 2 divergências documentais, 2 bloqueados, 0 reprovados. Atualizado em 06/12: 44 aprovados, 2 divergências documentais, 0 bloqueados, 0 reprovados. |
| EV-13 | Rodada de regressão do backend desta matriz | Este documento, seção 8.1 | Execução sobre `958a006`. A versão do registro será o commit que adicionar este arquivo. Atualizado em 06/12: versionado em `0c58e5c`. | 30/11 | B-30, B-31, DF-01 | Ver a seção 8.1. |
| EV-14 | Código das implementações | Merges na `main` | PR #27 `43da786`, #29 `e2d83d2`, #30 `12c7f0f`, #32 `f3a9132`, #33 `6f7e51c`, #34 `fa7390b`, #36 `6036dda`, #37 `7e48a5b`, #39 `30506c7` (revertido em `958a006`), #40 `594a497` | 16/11 a 30/11 | Coluna de implementação do Bloco A | O código existe naquela versão. Não é prova de teste. |
| EV-15 | Execuções do GitHub Actions | `.github/workflows/backend-ci.yml`, `web-ci.yml`, `mobile-ci.yml` | Não verificado: os resultados das execuções não estavam acessíveis nesta análise. Atualizado em 07/12: consultadas pela API pública do GitHub. Na `main` `4140ffc`: Backend CI, Web CI e S4-QA-01 (run 47920467338) aprovados. | Não há. Atualizado em 07/12: 07/12. | Todos | PENDENTE. Atualizado em 07/12: VERIFICADO; os logs detalhados exigem login. |
| EV-16 | Reexecução da S3C-QA-03 | [relatório S3C-QA-03, seção 17](./relatorio-regressao-rf08-rf11-s3c-qa-03.md#17-reexecução-de-07122026) e [evidencias-s3c-qa-03/](./evidencias-s3c-qa-03/) | `867f408` | 07/12 | B-30, B-31, B-32, B-48, DF-01, DF-06 | RF08–RF11 65/65 no backend, 172/172 no E2E completo, Vitest 125/125, Cypress 27/27. |
| EV-17 | Suítes de outras tasks rodadas na reexecução | `backend/test/participant-self-service.e2e-spec.ts`, `web/cypress/e2e/s4-rf20-rf21.cy.ts`, `web/src/monitoring/*.test.ts(x)` | `867f408` | 07/12 | B-42 a B-45 | As suítes passaram. São testes das tasks de RF19 a RF22, não os roteiros de aceite do plano. |
| EV-18 | Reexecução da S4-QA-02 | [relatório S4-QA-02](./relatorio-s4-qa-02-e2e-web.md) e [evidencias-s4-qa-02/](./evidencias-s4-qa-02/) (arquivos 14 a 21) | `867f408` | 07/12 | B-46, P-01, DF-06 | Cypress 61/62 na primeira rodada (falha intermitente de outra spec) e 62/62 na segunda; Vitest 858/858; build da web aprovado. |
| EV-19 | Regressão final da S4-QA-05 | [relatório S4-QA-05](./relatorio-s4-qa-05-regressao-final.md) e [evidencias-s4-qa-05/](./evidencias-s4-qa-05/) | Candidato `0e2cc4a`; specs Cypress e fixture corrigidas em `e9ad45f` e `3425706`. Os documentos passam a ser versionados no commit que os adicionar. | 09/12 | B-40 a B-45, B-49 a B-51, DF-07 a DF-09 | Backend 461/461 e cobertura 95,95%; Vitest 886/886; Jest mobile 198/198; Cypress 61/62; integração app + web + banco de RF19 e RF20; 9/9 cenários de borda; conciliação RF21/RF22 nas quatro fotografias; 16 capturas do app e 11 da web. |
| EV-20 | E2E mobile S4-QA-03 no GitHub Actions | [run 48445813535](https://github.com/sonallycecilia/ClinicalStudyPB/actions/runs/48445813535); artefatos `s4-qa-03-evidencias-48445813535-1` e `s4-qa-03-apk-48445813535-1` | `14cf9c8` (código da aplicação igual ao de `0e2cc4a`), evento push em `feature/QA-zeton` | 09/12, 22:08 a 22:28 de Brasília | B-51, MR-A08, MR-A10, DF-07 | Run `success`, todas as etapas com sucesso, Hermes conferido no prebuild. Os artefatos não foram abertos (o download exige login) e expiram em 24/12/2026; o resultado por fluxo está em `e2e-resultado.txt`, ainda não anexado. |
| EV-21 | Mobile CI e Web CI na branch | [run 48444736517](https://github.com/sonallycecilia/ClinicalStudyPB/actions/runs/48444736517) e [run 48444736442](https://github.com/sonallycecilia/ClinicalStudyPB/actions/runs/48444736442) | `e9ad45f`, push em `feature/QA-zeton` | 09/12 | B-40, DF-08 | Os dois `success`. O Web CI inclui a suíte Cypress completa (job 148805292475), que passou sem falhas em Linux; a contagem por teste está no log, que exige login. O Backend CI não roda em push nesta branch. |

### 8.1 Registro da rodada de 30/11 (EV-13)

| Item | Valor |
|---|---|
| Commit | `958a006` |
| Ambiente | Windows 11, Node local, PostgreSQL 17 do Docker Compose em `127.0.0.1:5433`. Cada suíte E2E cria e apaga o próprio schema descartável (`database-test-app.ts`). |
| Unitários | `node --experimental-vm-modules node_modules/jest/bin/jest.js` (em `backend/`): 24/24 suítes, 265/265 testes aprovados. |
| E2E | `node --experimental-vm-modules node_modules/jest/bin/jest.js --config ./test/jest-e2e.config.cjs --runInBand`: 10 de 11 suítes e 130 de 131 testes aprovados. |
| Falha | `test/candidate-link.e2e-spec.ts`, caso "usa o id da BE-01, persiste UUID/estudo no PostgreSQL e reconsulta após reiniciar": `expected 200 "OK", got 403 "Forbidden"` em `GET /users/eligible-participants` (linha 64). |
| Não executado | Web (Vitest e Cypress) e mobile (Jest) não foram rodados nesta matriz. |

## 9. Decisão de escopo P11

P11 é uma decisão de escopo e fica separada das linhas de RF, PBI, defeito e cenário.

| Campo | Registro |
|---|---|
| Identificador | P11 |
| Classificação | DECISÃO DE ESCOPO |
| Documentos de origem | [Plano da Sprint 4](../planejamento.md): seção 1, seção 3 (linha de S3C-PBI07), seção 6 (linha "P11 e regressão") e a task S3C-PO-01. [Especificação da PO](../especificacao-de-contratos-e-aceite-po-sc3.md): ata, item D08. |
| Texto do plano | "P11 tem tratamento explícito no registro de decisões: o anexo descartou o pedido de campos complementares. A Fase 0 publica essa decisão (D08)." |
| Texto da decisão (D08) | "O fluxo após o aceite dispensa coleta de dados complementares, como data de nascimento e escolaridade." |
| Justificativa registrada | O plano diz apenas que "o anexo descartou o pedido de campos complementares". O anexo não está no repositório, e a ata não traz justificativa própria para D08. A task S3C-PO-01 pede "Registrar a decisão de P11 e sua justificativa". A justificativa formal está PENDENTE. |
| O que fica no escopo | O aceite do termo no mobile libera o estudo sem pedir mais nada (plano, seção 6, linha de S3C-PBI04; especificação, "Termo simulado": "Após o aceite, o aplicativo libera o estudo diretamente, sem solicitar dados complementares"). |
| O que sai do escopo | A coleta de dados complementares depois do aceite, como data de nascimento e escolaridade (D08). |
| Condição de reabertura | "Se a professora solicitar implementação, o PO detalha campos, validações e impacto, reestima e registra a troca de escopo antes de assumir o trabalho" (plano, seção 1). |
| RFs afetados | Nenhum RF é associado a P11 nos documentos. A linha do plano "P11 e regressão · S3C-PBI07" junta P11 com a regressão de RF08 a RF11, mas a regressão é outra entrega do mesmo PBI. Não liguei P11 a RF08 a RF11 por isso. |
| PBIs afetados | S3C-PBI07 (registro da decisão, citado diretamente) e S3C-PBI04 (o aceite "sem coleta de dados complementares" é critério dele). |
| Cenários que precisam considerar P11 | B-51 (termo sem dados complementares). Marco da Fase 1 do plano: "aceitar o termo no Mobile libera apenas o estudo escolhido, sem pedir dados complementares (D01, D02, D08)". Verificação indicada no plano: S3C-PO-01 e S3C-QA-03. |
| Evidência necessária | (1) Ata com D08 aprovada, sem o estado "Em revisão". (2) Execução de S4-MOB-06 ou S4-QA-03 mostrando que nenhum campo é pedido depois do aceite. (3) Registro da decisão no README da Release 2, como pede a Fase 3 ("registra o descarte de D07" e as decisões aplicáveis). |
| Responsável | Letícia (PO), pela task S3C-PO-01. |
| Situação atual | Registrada na ata v1.1 (EV-02, commit `3c084d9`), ainda "Em revisão". O plano pede a decisão "registrada e confirmada"; a confirmação está PENDENTE. |
| Divergências | (1) O plano liga a ata a um endereço fora do repositório (`chatgpt.com/library/...`), em vez do arquivo da especificação. (2) A lista original de P01 a P11 (o "anexo" e os arquivos `ProjetoES2.md` e `planejamento-sprint4-clinicalstudypb.md`) não está no repositório, então não dá para conferir o texto original de P11. (3) D07 também é chamada de "descartada" no plano e na ata, mas é uma decisão de priorização, não de escopo funcional; não a tratei como P11. |

## 10. Pendências e lacunas identificadas

### Bloco C: defeitos e pendências

| ID | Descrição | RF | PBI | Cenário | Responsável | Status | Evidência |
|---|---|---|---|---|---|---|---|
| DF-01 | `GET /users/eligible-participants` não existe em `958a006`: o PR #39 foi revertido em `110b38f` e `958a006`, sem explicação no commit. A suíte `candidate-link.e2e-spec.ts`, que usa esse endpoint, falha com 403. O Swagger ainda cita a rota (`api.models.ts`, linha 940). ID atribuído nesta matriz; não há registro no Azure conferido. | RF08, RF17, RF18 | S3C-PBI01 (S3C-BE-01) | B-30 | Lethycia (S3C-BE-01) | ABERTO. Atualizado em 07/12: FECHADO. A rota existe e `candidate-link` passou 23/23 em `4e05dda` e em `867f408`. | EV-13, EV-14, EV-16 |
| P-01 | O cadastro web não preenchia `candidatos.id_usuario`, e por isso o app recebia `200 []` (README, seção 8; checklist CT-P01). A API passou a exigir o vínculo (PR #40), mas a seleção da conta depende de DF-01 e da S3C-W2-01, e o fluxo real (CT-P01-07) não foi executado. | RF17, RF18 | S3C-PBI01 | B-30, B-41, B-46 | Lethycia, Marcella, Sonally | EM ANDAMENTO. Atualizado em 07/12: RESOLVIDO: a spec da S4-QA-02 cria a conta, seleciona a conta no cadastro e conclui a inclusão, e o E2E mobile da S4-QA-03 mostra os estudos e as visitas dessa conta no app. | EV-09, EV-13, EV-18 |
| DF-02 | Uma visita Agendada com data passada não aparece em `upcoming` nem em `history` (README, seção 8; CT-RF18-10). | RF18 | Não identificado | B-19 | Não identificado | ABERTO | EV-09 |
| DF-03 | Dado inventado no app: no modo de desenvolvimento, o `VisitsContext.tsx` dá um local fictício às visitas da conta do seed, identificada pelo e-mail (README, seção 8). | RF18 | S3C-PBI06 (relação provável, não confirmada) | Não há | Não identificado | ABERTO | README, seção 8 |
| DF-04 | O export Expo falha no CI mobile porque a configuração não declara plataformas (EV-07, seção 9). | Transversal | S4-QA (S4-QA-01) | Não há | Zeton | ABERTO. Atualizado em 07/12: RESOLVIDO. O build Android do workflow S4-QA-01 e o Mobile CI passaram no GitHub Actions. | EV-07, EV-15 |
| DV-01 | Coordenador lê visitas de estudo de outro Pesquisador (200); o contrato da Sprint 4 pede 403. Mesma causa de A01. | RF12, RF06 | S3C-PBI02 | B-21, B-23 | Letícia (decisão da PO) | AGUARDA DECISÃO. Atualizado em 06/12: FECHADO, adotando o contrato da Sprint 4 (da PO e mais recente); segue como DF-05. | EV-12 |
| DF-05 | Aberto em 06/12. A API não restringe a leitura do Coordenador ao próprio estudo: um Coordenador sem relação com o estudo recebe 200 em `GET /studies/:id/visits` e `.../activities`, e o esperado pelo contrato da Sprint 4 é 403. Causa: não existe vínculo Coordenador–estudo, e `assertTeamStudyReadAccess` só confere perfil, situação e fase. | RF12, RF06 | S3C-PBI02 | B-21, B-23 | Backend (a definir) | ABERTO. Atualizado em 07/12: CORRIGIDO em `1db9513` (tabela `estudos_coordenadores` e `assertAssignedTeamStudyReadAccess`), verificado na S3C-QA-01 sobre `867f408`. | EV-12 (seção 14) |
| DF-06 | Aberto e fechado em 07/12. A data de inclusão era gravada com `CURRENT_DATE` do banco (UTC): inclusões depois das 21h de Brasília ficavam com o dia seguinte. Era a lacuna 10. | RF11, RF12 | Não identificado | B-31 | Backend | CORRIGIDO em `67d637a` (data calculada em `America/Sao_Paulo`). O Cypress `rf12-rf13` passou às 21h de Brasília com o banco em UTC. | EV-16, EV-18 |
| DV-02 | Não existe `PATCH /studies/:studyId/visits/:visitId`. | RF06 | S3C-PBI03 | B-25, B-47 | Lethycia (S3C-BE-04) | PENDENTE. Atualizado em 06/12: RESOLVIDO. A rota entrou em `c329308` e o B-25 passou. | EV-12 |
| DV-03 e DV-04 | A matriz da Sprint 3 se contradiz sobre a leitura do Coordenador, e as decisões D01–D10 e D-01–D-13 se confundem. | RF12 | S3C-PBI07 | Não há | Equipe | PENDENTE | EV-12 |
| A01 a A04 | Interpretações da implementação do vínculo à espera de decisão da PO: Coordenador do estudo, cadastro pelo Pesquisador, alcance de D10 e código 409. | RF08 a RF11 | S3C-PBI01 | B-31 | Letícia | AGUARDA DECISÃO | EV-03 |
| DF-07 | Aberto e fechado em 09/12. Depois de `b88197b` (RF08–RF11 só para o Coordenador vinculado; vínculo devolvendo `coordinator`), a suíte Cypress RF08–RF13 e a massa do S4-QA-03 ainda usavam o token da Pesquisadora e esperavam `coordinatorId`. 28 falhas no Cypress em `0e2cc4a`. Defeito da suíte, não do produto. | RF08 a RF13 | S3C-PBI07 | B-32, B-40, B-48 | Zeton | CORRIGIDO em `3425706` e `e9ad45f`; verificado no Cypress (61/62, sem falhas de RF08 a RF13) e no run 48445813535. | EV-19, EV-20 |
| DF-08 | Aberto em 09/12. A sessão da web some quando a página recarrega logo depois do login: em `web/src/auth/AuthContext.tsx`, o `catch` de `validate()` trata a chamada a `/auth/me` cancelada pela navegação como sessão inválida e apaga o token. É a causa provável da instabilidade de `fluxo-acesso-usuarios` registrada na S4-QA-02 (item 20.2). | RF02, RF03 (Release 1) | Não identificado | B-40 | Autor do arquivo (`170a4da`) | ABERTO | EV-18, EV-19 |
| DF-09 | Aberto em 09/12. O app mostra "Funcionalidade em desenvolvimento" em visita sem confirmação, embora a confirmação esteja integrada (`mobile/src/screens/VisitDetailsScreen.tsx:61`, sobra de `11385b5`). | RF19 | S4-PBI19 | B-42 | Laryssa | ABERTO | EV-19 (captura m07) |
| P-02 | Aberto em 09/12. O `workflow_dispatch` do S4-QA-03 não aparece na interface do GitHub enquanto o workflow não estiver na `main`. Até lá, ele roda por push na `feature/QA-zeton` (`14cf9c8`). | Transversal | S4-QA | Não há | Zeton e Letícia | PENDENTE | EV-20 |

### Lacunas de rastreabilidade

1. A Sprint 3 não tem ID de PBI no repositório. Por isso nenhum RF de RF12 a RF18 fecha a cadeia completa. Se existirem PBIs no Azure Boards, basta acrescentar o ID na coluna PBI do Bloco A.
2. A lista original de problemas P01 a P11 e os arquivos `ProjetoES2.md` e `planejamento-sprint4-clinicalstudypb.md`, citados no plano, não estão versionados.
3. A ata D01 a D10 está "Em revisão" (v1.1). Nenhuma decisão aparece como aprovada.
4. Os resultados do GitHub Actions não foram consultados (EV-15). Nenhuma execução de CI entra como evidência. Atualizado em 07/12: consultados; ver EV-15.
5. As capturas de tela (EV-11) e a validação mobile (EV-10) não dizem qual commit do código foi testado.
6. O relatório S3C-QA-01 (EV-12) ainda não foi commitado. Atualizado em 06/12: resolvida, commit `0c58e5c`.
7. Não há execução do Cypress depois do ajuste de `f34bce2` (B-32), nem dos testes web e mobile no commit `958a006`. Atualizado em 07/12: resolvida; Cypress, Vitest e Jest mobile rodados em `867f408`.
8. Não existe E2E mobile automatizado (CT-RF17-09, CT-RF18-12) nem spec Cypress para RF14, RF15 e RF16.
9. Nenhum commit da Sprint 4 foi encontrado para S3C-BE-03 a S3C-BE-06, S3C-W1-01 a 03, S3C-W2-01, S3C-MOB-01 e 02, S4-BE-*, S4-W1-*, S4-W2-* e S4-MOB-* até `958a006`. Com isso, RF19 a RF22 continuam sem implementação. Atualizado em 07/12: RF19 a RF22 têm implementação na API, na web e no mobile (EV-17).
10. Observação sem registro no repositório: durante as capturas de 23/11, a data de inclusão do participante foi gravada em UTC (`DEFAULT CURRENT_DATE` com o banco em UTC). Inclusões depois das 21h de Brasília ficam com o dia seguinte, o que contraria o fuso `America/Sao_Paulo` definido nos contratos da Sprint 3. Recomenda-se abrir um defeito com reprodução antes de incluí-lo no Bloco C. Atualizado em 07/12: registrado como DF-06, já corrigido.

## 11. Indicadores de rastreabilidade

Base: os 11 RFs do escopo da Release 2 (RF12 a RF22). Os herdados (MR-A15 a MR-A18) ficam fora do denominador.

### Elos por RF

| RF | RF identificado | PBI | Implementação | Cenário | Execução | Resultado | Evidência versionada | Cadeia |
|---|---|---|---|---|---|---|---|---|
| RF12 | Sim | Não (só tasks) | Sim | Sim | Sim | Sim (atualizado em 06/12: com REPROVADO em B-21, DF-05) | Sim (EV-07, EV-08, EV-09) | Parcial |
| RF13 | Sim | Não | Sim | Sim | Sim | Sim | Sim | Parcial |
| RF14 | Sim | Não | Sim | Sim | Sim | Sim | Sim | Parcial |
| RF15 | Sim | Não | Sim | Sim | Sim | Sim | Sim | Parcial |
| RF16 | Sim | Não | Sim | Sim | Sim | Sim | Sim | Parcial |
| RF17 | Sim | Sim (S3C-PBI01, via P-01) | Sim | Sim | Sim | Sim, com REPROVADO em B-30 | Sim (EV-08, EV-09, EV-10) | Parcial |
| RF18 | Sim | Sim (S3C-PBI01, via P-01) | Sim | Sim | Sim | Sim, com itens em aberto | Sim | Parcial |
| RF19 | Sim | Sim (S4-PBI19) | Não | Só planejado | Não | Não | Não | Parcial |
| RF20 | Sim | Sim (S4-PBI20) | Não | Só planejado | Não | Não | Não | Parcial |
| RF21 | Sim | Sim (S4-PBI21) | Parcial | Só planejado | Não | Não | Não | Parcial |
| RF22 | Sim | Sim (S4-PBI22) | Não | Só planejado | Não | Não | Não | Parcial |

Em RF17 e RF18, o PBI S3C-PBI01 é corretivo e está em andamento. A cadeia original desses RFs na Sprint 3 também não tem ID de PBI. E a execução que liga S3C-PBI01 ao RF (B-30) falhou. Por isso não considerei esses dois RFs como completos.

### Totais

| Indicador | Valor | Como contei |
|---|---:|---|
| RFs no escopo | 11 | RF12 a RF22 |
| RFs herdados tocados pela Sprint 4 | 6 | RF01, RF06, RF08, RF09, RF10, RF11 |
| PBIs da Sprint 4 | 11 | S3C-PBI01 a 07 e S4-PBI19 a 22; S4-INT, S4-QA e S4-REL são pais transversais e não entram |
| PBIs com relação comprovada a RF do escopo | 6 | S3C-PBI01, S3C-PBI02 e S4-PBI19 a 22 |
| Cenários no Bloco B | 41 | B-01 a B-26, B-30 a B-32 e B-40 a B-51 (os números B-27 a B-29 e B-33 a B-39 não foram usados) |
| Cenários executados | 25 | B-01 a B-08, B-10, B-11, B-13, B-14, B-16 a B-26, B-30 e B-31 |
| Cenários aprovados | 17 (atualizado em 06/12: 18, com o B-25) | Executados, menos 5 capturas de tela sem resultado esperado registrado (B-04, B-07, B-10, B-13, B-16), B-21 (divergência), B-25 (bloqueado) e B-30 (reprovado). Em B-19 e B-23, que têm partes em aberto ou divergentes, conta o resultado da parte executada e aprovada. |
| Cenários reprovados | 1 (atualizado em 06/12: 2) | B-30. Em 06/12, também B-21 (o T03-B, reprovado, está dentro de B-23). |
| Com divergência documental | 1 (atualizado em 06/12: 0) | B-21 (o T03-B está dentro de B-23). Em 06/12 os dois viraram reprovados. |
| Pendentes ou bloqueados | 17 (atualizado em 06/12: 16, todos pendentes) | 16 não executados (B-09, B-12, B-15, B-32 e B-40 a B-51, dos quais B-47 está bloqueado) e B-25, tentado e bloqueado. Em 06/12 o B-25 foi aprovado e o B-47 passou de bloqueado a pendente. |
| Defeitos e pendências no Bloco C | 9 linhas (atualizado em 06/12: 10) | DF-01, P-01, DF-02, DF-03, DF-04, DV-01, DV-02, DV-03/04 e A01 a A04. Em 06/12, mais o DF-05. |
| Evidências versionadas | 12 de 15 (atualizado em 06/12: 14 de 15) | EV-01 a EV-11 e EV-14 têm commit. EV-13 passa a ter quando este arquivo for commitado. EV-12 e EV-15 não têm. Em 06/12, EV-12 e EV-13 já estão em `0c58e5c`; só EV-15 continua sem. |
| Linhas do Bloco A sem evidência | 7 de 18 (atualizado em 06/12: 6 de 18) | MR-A03, MR-A11 a MR-A15, MR-A17. Em 06/12 o MR-A17 passou a ter a EV-12. |

### Percentual de rastreabilidade completa

Fórmula:

> Rastreabilidade completa = (RFs com os 7 elos comprovados ÷ RFs no escopo) × 100

Os 7 elos são RF, PBI, implementação, cenário, execução, resultado e evidência versionada.

Resultado: 0 ÷ 11 × 100 = 0%.

- Completos: 0.
- Parciais: 11.
- Sem rastreabilidade: 0. Todos têm pelo menos o elo RF → PBI ou RF → implementação.

Indicador auxiliar, que ignora só o elo PBI: (RFs com implementação, execução aprovada e evidência versionada ÷ 11) × 100 = 7 ÷ 11 = 63,6% (RF12 a RF18). Esse número mostra quanto já foi validado tecnicamente. O indicador oficial continua sendo o de 0%. Em RF17 e RF18 ainda há o reprovado de B-30 e a pendência P-01.

## 12. Conclusão

A matriz está aberta. A S4-PO-05 e a S4-QA-05 partem dela. Ela não está completa, e pelos critérios da task não pode ser declarada assim:

- nenhum RF do escopo tem a cadeia completa, porque a Sprint 3 não tem ID de PBI no repositório e RF19 a RF22 ainda não têm implementação nem teste;
- RF12 a RF16 têm implementação, testes executados e evidência versionada;
- RF17 e RF18 têm o mesmo, com P-01 em andamento e um teste E2E reprovado em 30/11 (DF-01);
- P11 ficou registrado como decisão de escopo na seção 9: descarta a coleta de dados complementares depois do aceite (D08). A confirmação da PO e a justificativa formal estão pendentes.

Antes da S4-QA-05:

1. Resolver DF-01 (restaurar ou substituir a consulta de contas elegíveis) e rodar `candidate-link.e2e-spec.ts` de novo.
2. Ligar os IDs de PBI da Sprint 3, se existirem no Azure, às linhas MR-A01 a MR-A10.
3. Fazer o commit do relatório S3C-QA-01 e desta matriz, para que EV-12 e EV-13 fiquem versionadas. Atualizado em 06/12: feito em `0c58e5c`.
4. Conferir as execuções do GitHub Actions no commit avaliado e registrar o identificador de cada uma.
5. Atualizar as linhas de RF19 a RF22 conforme as tasks forem integradas.

Esta atividade faz parte da Sprint 4 da Release 2. A única alteração feita no repositório foi a criação deste documento.

## 13. Atualização de 06/12/2026

### O que motivou

A branch `feature/4130-editar-visita-atividades` foi integrada à `feature/QA-zeton` e trouxe a rota `PATCH /studies/:studyId/visits/:visitId` (commit `c329308`, S3C-BE-04). Com isso, refiz na S3C-QA-01 os cenários que estavam bloqueados ([relatório S3C-QA-01, seção 13](./relatorio-validacao-acesso-coordenador-s3c-qa-01.md#13-reexecução-de-06122026)). Além disso, o relatório S3C-QA-01 e esta matriz já tinham sido commitados em `0c58e5c`, o que a matriz ainda não registrava.

Nenhum teste novo foi rodado para esta atualização. Tudo vem do relatório S3C-QA-01 e do histórico Git.

### Linhas alteradas

| Linha | Em 30/11 | Em 06/12 | Fonte |
|---|---|---|---|
| MR-A02 e MR-A16 | 2 cenários bloqueados; EV-12 não versionada | Bloqueados aprovados; EV-12 versionada; continuam PARCIAL pelo DV-01 | EV-12 |
| MR-A17 | Implementação não identificada; BLOQUEADO | API implementada (`c329308`); permissões da API aprovadas; roteiro D09 completo ainda pendente | EV-12, `git log` |
| B-25 | BLOQUEADO (404 de roteamento) | APROVADO sobre `43996ef` | EV-12, seção 13 |
| B-47 | BLOQUEADO | PENDENTE: a rota existe, mas o roteiro "D09 · Edição" não foi executado | `c329308` |
| DV-02 | PENDENTE | RESOLVIDO | EV-12 |
| EV-12 e EV-13 | Não versionadas | Versionadas em `0c58e5c` (EV-12 também em `a385130`) | `git log` |
| Lacuna 6 e item 3 da conclusão | Commit pendente | Feito | `git log` |
| Totais da seção 11 | 17 aprovados, 17 pendentes ou bloqueados, 12 de 15 evidências versionadas, 7 linhas do Bloco A sem evidência | 18 aprovados, 16 pendentes, 14 de 15 evidências versionadas, 6 linhas sem evidência | Contagem refeita |

O percentual de rastreabilidade completa continua em 0%, e o indicador auxiliar continua em 63,6%. O RF06 é herdado e fica fora do denominador, e as mudanças não alteram nenhum dos RFs de RF12 a RF22.

### O que não foi alterado

- DF-01 e B-30: na S3C-QA-03, a `candidate-link.e2e-spec.ts` passou em `4e05dda`. Mas o [relatório S3C-QA-03](./relatorio-regressao-rf08-rf11-s3c-qa-03.md) deixou registrado que a matriz só seria atualizada na S4-QA-05, depois de uma nova rodada no candidato integrado. Mantive essa decisão.
- DV-01, DV-03 e DV-04: nada mudou. O DV-01 continua aguardando a PO. (Depois desta atualização, o DV-01 foi fechado pelo contrato da Sprint 4; ver seção 14.)
- RF19 a RF22, B-40 a B-51 (fora o B-47) e EV-15: não foram conferidos nesta atualização e ficam para a S4-QA-05.
- Lacuna 10 (data de inclusão em UTC): o defeito apareceu na CI da S4-QA-02 (item 20.1 do relatório) e já foi comunicado ao responsável pelo Backend, mas ainda não tem ID no Bloco C. Fica para a S4-QA-05 incluí-lo.

## 14. Contrato da Sprint 4 como referência para o DV-01 (06/12/2026)

O DV-01 foi fechado adotando como referência o contrato de aceite da Sprint 4 (P06 e roteiro "RF06/RF12 · Permissões"): o Coordenador lê somente o próprio estudo e recebe 403 no estudo de outro coordenador. Não houve decisão separada da PO. O contrato foi escrito por ela e é mais recente que a matriz da Sprint 3 (D-10 e L-02), então prevalece. A especificação (EV-02) continua "Em revisão".

Nenhum teste foi rodado de novo para isto. O recebido (200) continua o mesmo, e a regra da API não mudou entre `958a006` e `43996ef`. O que mudou foi o esperado, que passou a ser 403. Os detalhes estão no [relatório S3C-QA-01, seção 14](./relatorio-validacao-acesso-coordenador-s3c-qa-01.md#14-contrato-da-sprint-4-como-referência-para-o-dv-01-06122026).

| Linha | Antes | Com o contrato da Sprint 4 |
|---|---|---|
| B-21 (T02) | DIVERGÊNCIA DOCUMENTAL | REPROVADO |
| B-23 (T03-B) | DIVERGÊNCIA DOCUMENTAL | REPROVADO (T03-A e T03-X continuam aprovados) |
| DV-01 | AGUARDA DECISÃO | FECHADO; segue como DF-05 |
| DF-05 | Não existia | ABERTO: a API não restringe a leitura do Coordenador ao próprio estudo |
| MR-A02, MR-A16 e RF12 na seção 7 | Aprovados com divergência | Reprovados no acesso a estudo alheio; P06 sem aceite até a correção |
| Totais da seção 11 | 1 reprovado, 1 com divergência, 9 linhas no Bloco C | 2 reprovados, 0 com divergência, 10 linhas no Bloco C |

Os percentuais da seção 11 não mudam. A cadeia de RF12 já era parcial, e o indicador auxiliar já contava RF17 com um reprovado (B-30).

Pendências que saem deste critério:

- corrigir o DF-05 no Backend, com o vínculo entre Coordenador e estudo, e criar o teste automatizado (S4-BE-05). Depois, repetir B-20, B-21 e B-23 com um Coordenador vinculado e outro não;
- a PO tirar a especificação do estado "Em revisão" e dizer se a mesma regra vale para o A01, que tem a mesma causa;
- atualizar a matriz da Sprint 3 (D-10 e L-02), que passa a contradizer o contrato da Sprint 4.

## 15. Atualização de 07/12/2026

### O que motivou

Fiz pull da `main`, da `mobile-integracao` e da `feature/web-sonally` na `feature/QA-zeton` (HEAD `867f408`) e rodei de novo os testes das minhas tasks, com PostgreSQL 17 descartável. Entre `43996ef` e `867f408` entraram o vínculo Coordenador–estudo (migração 022), a correção do DF-05 (`1db9513`), a data de inclusão no fuso de Brasília (`67d637a`), a API de RF19 a RF22 (`67d637a`, `1db9513`, `f1bcc1f`), as telas de acompanhamento na web e as tasks S4-MOB-01 a S4-MOB-04 no mobile.

Resultados usados nesta atualização, todos sobre `867f408`:

| Execução | Resultado | Onde está |
|---|---|---|
| Backend completo (`test:coverage:all`) | 39/39 suítes, 453/453 testes, cobertura de linhas 96,03% | [relatório S4-QA-04](./relatorio-s4-qa-04-cobertura-global-backend.md), seção 9.1 |
| S3C-QA-01, cenários HTTP | 54/54 aprovados | [relatório S3C-QA-01](./relatorio-validacao-acesso-coordenador-s3c-qa-01.md) |
| S3C-QA-03, RF08–RF11 | 65/65 no backend, Vitest 125/125, Cypress 27/27 | EV-16 |
| Cypress completo (13 specs) | 61/62 e 62/62 | EV-18 |
| Vitest da web | 857/858 e 858/858 (falha intermitente em `AuthContext.test.tsx`, que passou 17/17 sozinho duas vezes) | EV-18 |
| Mobile (Jest, lint e typecheck) | 22/22 suítes, 214/214 testes; lint e typecheck sem erros | [relatório S4-QA-01](./relatorio-s4-qa-01-pipeline-emulador.md) |
| E2E mobile (S4-QA-03), APK release no emulador com API e banco reais | Aprovado: login, estudos, termo, aceite, visitas e reabertura com sessão restaurada | [relatório S4-QA-03](./relatorio-s4-qa-03-e2e-mobile.md), seção 27 |
| GitHub Actions na `main` `4140ffc` | Backend CI, Web CI e S4-QA-01 aprovados | EV-15 |

### Linhas alteradas

| Linha | Em 06/12 | Em 07/12 |
|---|---|---|
| B-21 e B-23 (T02, T03-B) | REPROVADOS (DF-05) | APROVADOS |
| B-30 | REPROVADO | APROVADO (23/23) |
| B-32 | PENDENTE | APROVADO (6/6) |
| B-46 | PENDENTE | APROVADO pela spec da S4-QA-02 |
| B-48 | PENDENTE | APROVADO (S3C-QA-03) |
| B-42 a B-45 | PENDENTES, sem implementação | Implementação e testes automatizados de outras tasks aprovados; roteiros de aceite ainda não executados |
| DF-01 | ABERTO | FECHADO |
| P-01 | EM ANDAMENTO | RESOLVIDO na web, na API e no app |
| DF-04 | ABERTO | RESOLVIDO |
| DF-05 | ABERTO | CORRIGIDO e verificado |
| DF-06 | Não existia (lacuna 10) | Registrado e CORRIGIDO |
| EV-15 | Não verificada | Verificada |
| EV-16 a EV-18 | Não existiam | Novas |
| MR-A02, MR-A09, MR-A11 a MR-A16 e MR-A18 | Ver as notas de 06/12 | Notas de 07/12 nas células |

### Totais refeitos

| Indicador | 06/12 | 07/12 |
|---|---:|---:|
| Cenários no Bloco B | 41 | 41 |
| Executados por completo | 25 | 28 (mais B-32, B-46 e B-48) |
| Aprovados | 18 | 23 (mais B-21, B-30, B-32, B-46 e B-48; B-23 já contava pela parte aprovada) |
| Reprovados | 2 | 0 |
| Com testes automatizados de outras tasks, sem o roteiro de aceite | 0 | 4 (B-42 a B-45) |
| Pendentes | 16 | 9 (B-09, B-12, B-15, B-40, B-41, B-47, B-49, B-50, B-51) |
| Linhas no Bloco C | 10 | 11 (mais DF-06) |
| Abertos no Bloco C | DF-01, P-01, DF-02, DF-03, DF-04, DF-05, DV-03/04, A01–A04 | DF-02, DF-03, DV-03/04, A01–A04 |
| Evidências | 14 de 15 versionadas | 18 linhas; EV-15 verificada; EV-16 a EV-18 passam a ser versionadas quando estes arquivos forem commitados |

O percentual de rastreabilidade completa continua em 0%. RF12 a RF18 ainda não têm ID de PBI no repositório, e RF19 a RF22 ainda não tiveram os roteiros de aceite (B-42 a B-45) executados. O indicador auxiliar (implementação, execução aprovada e evidência versionada) sobe de 7 ÷ 11 (63,6%) para 11 ÷ 11 (100%) depois do commit das evidências: RF17 e RF18 deixam de ter reprovado e RF19 a RF22 passam a ter implementação e testes automatizados aprovados.

### Situação dos itens ainda abertos no Bloco C

São defeitos e decisões do produto, cada um com seu responsável. Não são pendências da S3C-QA-02.

- DF-02 (visita Agendada no passado fora de `upcoming` e `history`): não foi verificado de novo nesta rodada.
- DF-03 (local fictício no modo de desenvolvimento): continua em `mobile/src/visits/VisitsContext.tsx`, linhas 85 a 89. Pertence ao mobile.
- DV-03, DV-04 e A01 a A04: dependem da PO.

### Situação da task S3C-QA-02

A matriz está aberta e atualizada até `867f408`. Os cinco itens da conclusão (seção 12) que dependiam de outras pessoas ficaram assim: DF-01 resolvido (item 1); IDs de PBI da Sprint 3 ainda não localizados no repositório (item 2); commit da matriz e do relatório feito em `0c58e5c` (item 3); GitHub Actions consultado (item 4); linhas de RF19 a RF22 atualizadas (item 5). A S3C-QA-02 não tem pendências próprias.

## 16. Atualização de 09/12/2026 (S4-QA-05)

### O que motivou

A S4-QA-05 fez a regressão final no candidato `0e2cc4a`, com todas as branches remotas integradas à `feature/QA-zeton`, e pede para "anexar log, captura e resultado à matriz". Os detalhes estão no [relatório S4-QA-05](./relatorio-s4-qa-05-regressao-final.md), e as evidências em [evidencias-s4-qa-05/](./evidencias-s4-qa-05/).

| Execução | Resultado | Onde está |
|---|---|---|
| Backend completo | 39/39 suítes, 461/461 testes (rodada 2; a rodada 1 teve dois timeouts com carga paralela), cobertura de linhas 95,95% | EV-19, arquivos 01 a 08 |
| Mobile (Jest, lint, typecheck) | 20/20 suítes, 198/198 testes; sem erros | EV-19, arquivos 09 a 11 |
| Web (Vitest e build) | 51/51 arquivos, 886/886 testes; build aprovado | EV-19, arquivos 12 e 13 |
| Cypress completo (13 specs, 62 testes) | Local: 34/62 antes da correção do DF-07; 61/62 nas duas rodadas depois dela (falha intermitente: DF-08). Web CI em Linux: suíte completa aprovada | EV-19, arquivos 14 a 18; EV-21 |
| Integração app + web + banco (RF19, RF20) | Aprovada | EV-19, seção 5 do relatório |
| Cenários de borda pela API | 9/9 | EV-19, arquivo 24 |
| Conciliação RF21/RF22 | Quatro fotografias com `"ok": true` | EV-19, arquivos 20 a 23 |
| E2E mobile S4-QA-03 | Run 48445813535 `success`; artefatos não abertos | EV-20 |
| Mobile CI e Web CI | `success` em `e9ad45f` | EV-21 |

### Linhas alteradas

| Linha | Em 07/12 | Em 09/12 |
|---|---|---|
| MR-A03 e B-40 | PENDENTE | APROVADO |
| MR-A08 e MR-A10 | E2E mobile local (S4-QA-03, 07/12) | Também no GitHub Actions (EV-20) |
| MR-A11 a MR-A14 e B-42 a B-45 | Testes de outras tasks aprovados; roteiros não executados | Roteiros APROVADOS |
| B-49, B-50 e B-51 | PENDENTE | APROVADO |
| B-41 | PENDENTE | Continua PENDENTE (roteiro de isolamento não executado por completo) |
| Seção 7, RF19 a RF22 | Notas de 07/12 | APROVADO na S4-QA-05 |
| DF-07 | Não existia | Registrado e CORRIGIDO |
| DF-08, DF-09 e P-02 | Não existiam | ABERTOS |
| EV-19 a EV-21 | Não existiam | Novas |

Não mudaram: B-09, B-12 e B-15 (não existe spec Cypress para RF14, RF15 e RF16), B-47 (roteiro D09 não executado), DF-02, DF-03, DV-03/04, A01 a A04 e a seção 9. P11 continua registrada como decisão de escopo, com a confirmação da PO e a justificativa formal pendentes.

### Totais refeitos

| Indicador | 07/12 | 09/12 |
|---|---:|---:|
| Cenários no Bloco B | 41 | 41 |
| Executados por completo | 28 | 36 (mais B-40, B-42 a B-45 e B-49 a B-51) |
| Aprovados | 23 | 31 |
| Reprovados | 0 | 0 |
| Com testes automatizados de outras tasks, sem o roteiro | 4 | 0 |
| Pendentes | 9 | 5 (B-09, B-12, B-15, B-41, B-47) |
| Linhas no Bloco C | 11 | 15 (mais DF-07, DF-08, DF-09 e P-02) |
| Abertos no Bloco C | DF-02, DF-03, DV-03/04, A01–A04 | DF-02, DF-03, DF-08, DF-09, P-02, DV-03/04, A01–A04 |
| Evidências | 18 linhas | 21 linhas (EV-19 a EV-21) |

### Rastreabilidade

RF19 a RF22 passam a ter os sete elos: RF, PBI (S4-PBI19 a 22), implementação, cenário (B-42 a B-45), execução, resultado aprovado e evidência. O último elo depende do commit desta matriz, do relatório e da pasta de evidências da S4-QA-05 (EV-19). Depois desse commit, a rastreabilidade completa fica em 4 ÷ 11 = 36,4%. Até lá, o indicador oficial continua em 0%. RF12 a RF18 continuam parciais só pela falta do ID de PBI da Sprint 3 no repositório. O indicador auxiliar continua em 11 ÷ 11 (100%).

### Limitações desta atualização

- Os artefatos do run 48445813535 não foram abertos. A EV-20 registra o estado das etapas, não o conteúdo de `e2e-resultado.txt`. O ZIP de evidências expira em 24/12/2026.
- O Backend CI não roda em push na `feature/QA-zeton`; o backend entrou pela execução local.
- A CI no SHA que for para a `main` ainda precisa ser conferida (S4-PO-06). É condição do aceite formal (plano, seção 6, "Qualidade e release").
