# Relatório de validação de acesso do Coordenador (S3C-QA-01)

Os testes foram feitos em 30/11/2026, direto na API, com um banco de testes descartável. Não mexi em código, testes, configurações nem nos documentos que já existiam. Onde a documentação e o código não batem, deixei registrado para a equipe e a PO decidirem. Nada foi corrigido.

Em 06/12/2026 refiz os cenários que tinham ficado bloqueados, depois que a rota de edição de visita prevista entrou no código. O resultado está na [seção 13](#13-reexecução-de-06122026). As seções 1 a 12 continuam mostrando a execução de 30/11, sem alteração nos resultados.

Também em 06/12, o DV-01 foi fechado adotando como referência o contrato de aceite da Sprint 4, escrito pela PO: o Coordenador só lê o próprio estudo. Com isso, o T02 e o T03-B passaram de divergência documental a REPROVADO, e foi aberto o defeito DF-05. Os detalhes estão na [seção 14](#14-contrato-da-sprint-4-como-referência-para-o-dv-01-06122026). As células afetadas trazem a nota "Atualizado em 06/12".

## 1. Identificação

| Campo | Valor |
|---|---|
| Projeto | ClinicalStudyPB |
| Release | Release 2 |
| Sprint | Sprint 4 (24/11 a 07/12/2026) |
| Task | S3C-QA-01: Validar acesso do coordenador |
| Descrição no planejamento | "Testar GET no próprio estudo e em outro estudo e tentativa de alterar a visita prevista. Guardar resultados por perfil." |
| PBI | S3C-PBI02: Liberar leitura de visitas ao coordenador (P06) |
| Pré-requisito | S3C-BE-03: Autorizar leitura de visitas previstas |
| Entrega relacionada | S4-QA-05: Executar regressão final e fechar evidências |
| Responsável | Zeton |
| Data | 30/11/2026 |
| Código testado | commit `958a006`, igual ao `origin/main` na hora dos testes (`git diff HEAD origin/main` vazio) |
| Reexecução | 06/12/2026, commit `43996ef` (branch `feature/QA-zeton`, com a `feature/4130-editar-visita-atividades` integrada). Ver seção 13. |

A task tem código S3C por ter vindo da Sprint 3, mas foi planejada e executada na Sprint 4, como está no [plano da Sprint 4](../plano-sprint4-release2.md).

## 2. Objetivo

Verificar na API, e não pela tela, quem pode ler e quem pode alterar as visitas previstas de um estudo (protocolo do RF06, rotas X02 e X03). As perguntas da task eram:

1. O Coordenador consegue ler as visitas previstas e as atividades de um estudo?
2. O que acontece quando ele tenta ler um estudo de outro Pesquisador?
3. Ele consegue alterar o protocolo?

Também testei os outros perfis, já que a task pede os resultados separados por perfil.

## 3. Referências

### Documentos

| Documento | Para que usei |
|---|---|
| [Plano da Sprint 4](../plano-sprint4-release2.md) | Definição da task, do PBI S3C-PBI02 e do aceite P06. |
| [Especificação de contratos e aceite da PO](../especificacao-de-contratos-e-aceite-po-sc3.md) | Exemplos de `GET /studies/7/visits`, `PATCH /studies/7/visits/31` e `POST .../activities`; ata D01 a D10. |
| [Ambiguidades do contrato da AB 4128](../4128-ambiguidades-contrato.md) | Item A01, sobre a falta de vínculo entre Coordenador e estudo. |
| [Matriz de acesso RF12–RF18](../../Sprint03/matriz-acesso-e-identificacao-participante-rf12-rf18.md) | Regras C1 e C2, decisões D-01 a D-13 da Sprint 3 e limitação L-02. |
| [Contratos da API RF12–RF18](../../Sprint03/contratos-api-rf12-rf18.md) | Contratos X02 e X03. |
| [Usuários e controle de acesso (Release 1)](../../../release1/usuarios-e-controle-de-acesso.md) | Perfis do sistema. |
| [README do Backend](../../../../../backend/README.md) | Como subir a API e rodar os testes. |
| [Relatório de execução de testes da Sprint 3](../../Sprint03/testes/relatorio-execucao-testes-sprint-3.md) | Modelo para este relatório. |

Cuidado com a numeração das decisões. A ata da Sprint 4 usa D01 a D10 (sem hífen) e a matriz da Sprint 3 usa D-01 a D-13 (com hífen). São listas diferentes: a D-01 da Sprint 3 libera a leitura de X02/X03 pelo Coordenador, e a D01 da Sprint 4 fala do termo de aceite. Por isso cito sempre o documento junto com a decisão.

### Código e testes

| Arquivo | O que importa aqui |
|---|---|
| [`access-token.guard.ts`](../../../../../backend/src/auth/access-token.guard.ts) | Devolve 401 sem `Bearer`, com token inválido ou com sessão encerrada. Perfil e situação vêm da conta atual. |
| [`roles.guard.ts`](../../../../../backend/src/auth/roles.guard.ts) e [`roles.decorator.ts`](../../../../../backend/src/auth/roles.decorator.ts) | Devolve 403 ("Seu perfil não tem permissão para este recurso.") quando o perfil não está em `@Roles`. O `@Roles` do método vale mais que o da classe. |
| [`auth.service.ts`](../../../../../backend/src/auth/auth.service.ts) | Login e token, usados para preparar os testes. |
| [`visits.controller.ts`](../../../../../backend/src/studies/visits.controller.ts) | A classe aceita Pesquisador e Coordenador. `GET :visitId`, `POST` e `POST :visitId/activities` aceitam só Pesquisador. Não existe rota `PATCH`. |
| [`visits.service.ts`](../../../../../backend/src/studies/visits.service.ts) | `list` e `listActivities` chamam `assertTeamStudyReadAccess`; `create` e `createActivity` chamam `assertStudyCanBeModified`. `listActivities` confere se a visita é do estudo. |
| [`studies.service.ts`](../../../../../backend/src/studies/studies.service.ts) | Em `assertTeamStudyReadAccess`, o Pesquisador só acessa os próprios estudos. O Coordenador ativo acessa qualquer estudo em `recrutamento`, `execução` ou `encerrado`, sem checar vínculo com o estudo. |
| [`study.types.ts`](../../../../../backend/src/studies/study.types.ts) | Fases do estudo (`StudyStatus`). |
| [`visits.service.spec.ts`](../../../../../backend/src/studies/visits.service.spec.ts) e [`visits.dto.spec.ts`](../../../../../backend/src/studies/visits.dto.spec.ts) | Testes unitários de visitas. |
| [`studies.e2e-spec.ts`](../../../../../backend/test/studies.e2e-spec.ts), [`access.e2e-spec.ts`](../../../../../backend/test/access.e2e-spec.ts) e [`participant-visits.e2e-spec.ts`](../../../../../backend/test/participant-visits.e2e-spec.ts) | Testes E2E. O último tem o caso "permite leitura X02/X03 ao Coordenador sem liberar escrita e aplica estados de estudo". |
| [`database-test-app.ts`](../../../../../backend/test/database-test-app.ts) | Cria um schema descartável e roda as migrations. Usei o mesmo método nos testes manuais. |

## 4. Ambiente de testes

| Item | Como ficou |
|---|---|
| Banco | PostgreSQL 17 do Docker Compose local (`127.0.0.1:5433`). Criei o schema `qa_s3c_qa01_202611301906`, rodei as migrations `001` a `017` nele, do mesmo jeito que o `database-test-app.ts` faz, e apaguei o schema no final (`DROP SCHEMA ... CASCADE`). |
| API | Uma instância separada do Backend (imagem `clinicalstudypb-backend`, com `backend/src` montado só para leitura) na porta `3100`, ligada ao schema descartável e com `ALLOW_DEMO_SEED=false`. A API de desenvolvimento (porta 3000) e o schema `public` ficaram de fora. |
| Rotas carregadas | `GET /studies/:studyId/visits`, `GET /studies/:studyId/visits/:visitId`, `POST /studies/:studyId/visits`, `GET /studies/:studyId/visits/:visitId/activities` e `POST /studies/:studyId/visits/:visitId/activities`. |
| Ferramentas | As requisições foram feitas com `fetch` no Node.js, por um script que ficou fora do repositório. As suítes existentes rodaram no Jest 29. |
| Dados | Todos fictícios, criados durante os próprios testes. Não li nem alterei dados reais ou de desenvolvimento. |
| Credenciais | A senha fictícia foi gerada na hora e descartada depois. Tokens e senhas não aparecem aqui. |

## 5. Usuários e estudos utilizados

### Usuários

Todas as contas são fictícias e estavam ativas.

| Perfil | Conta | Como foi criada |
|---|---|---|
| Administrador | `admin.qa@example.test` | Inserida por SQL no schema descartável, com o mesmo hash `scrypt` do seed de demonstração. Era preciso ter um primeiro login. |
| Coordenador | `coordenador.qa@example.test` | `POST /users` feito pelo Administrador. |
| Pesquisador A | `pesquisadora.a.qa@example.test` | Idem. |
| Pesquisador B | `pesquisador.b.qa@example.test` | Idem. |
| Participante | `participante.qa@example.test` | Idem. |

### Estudos, visitas e atividades

| Estudo | Dono | Fase | Visita prevista | Atividade |
|---|---|---|---|---|
| Estudo A, "Estudo A QA — Pesquisadora A" (`…d0bb`) | Pesquisador A | `recrutamento` | "Visita A1", ordem 1 (`…5637`) | "Atividade A1", Exame (`…2421`) |
| Estudo B, "Estudo B QA — Pesquisador B" (`…6c3d`) | Pesquisador B | `recrutamento` | "Visita B1", ordem 1 (`…9814`) | "Atividade B1", Exame (`…ed4`) |

Os estudos foram criados com `POST /studies`, e as visitas e atividades pelo próprio dono de cada estudo. Depois, os dois passaram de `planejamento` para `recrutamento` com `PATCH /studies/:id/status`. Deixei os dois na mesma fase de propósito: assim, se o Coordenador fosse barrado em um deles, seria por causa do estudo e não da fase. Os IDs aparecem só com os últimos caracteres.

## 6. Regras de autorização identificadas

### O que dizem os documentos

| Fonte | Regra para o Coordenador nas visitas previstas |
|---|---|
| Matriz S3, regra C1 e decisão D-01 | Coordenador ativo lê X02/X03 em `recrutamento`, `execução` e `encerrado`. Só leitura. |
| Matriz S3, D-10 e L-02 | "Não existe vínculo Coordenador–estudo. O Coordenador acessa qualquer estudo nos estados permitidos." |
| Contratos S3, X02/X03 | "O Coordenador tem somente leitura; não cria, edita ou remove visitas previstas." |
| Plano S4, aceite P06 | "Coordenador lê visitas previstas do próprio estudo e agenda. A edição do protocolo continua restrita." |
| Especificação S4, `GET /studies/7/visits` | "pesquisador ou coordenador autorizado" recebe 200; "403 para coordenador de outro estudo". |
| Especificação S4, `PATCH /studies/7/visits/31` | "pesquisador responsável" recebe 200; "403 para coordenador" e 404 para visita de outro estudo. |
| Especificação S4, aceite RF06/RF12 | "A API recusa edição do protocolo pelo Coordenador e acesso a estudo alheio." |
| Ambiguidades 4128, A01 | O banco não guarda qual Coordenador pertence a qual estudo, então não há como separar estudo "autorizado" de estudo "alheio" para esse perfil. Aguarda decisão da PO. |

### O que o código faz (commit `958a006`)

| Operação | Perfis aceitos | Regra no serviço |
|---|---|---|
| `GET /studies/:studyId/visits` | Pesquisador, Coordenador | Pesquisador só no estudo dele. Coordenador ativo em qualquer estudo em `recrutamento`, `execução` ou `encerrado`. |
| `GET /studies/:studyId/visits/:visitId/activities` | Pesquisador, Coordenador | A mesma regra. Se a visita não for do estudo, 404. |
| `GET /studies/:studyId/visits/:visitId` | Só Pesquisador | Só o dono do estudo. |
| `POST /studies/:studyId/visits` | Só Pesquisador | Dono do estudo, e o estudo não pode estar encerrado. |
| `POST /studies/:studyId/visits/:visitId/activities` | Só Pesquisador | A mesma regra, com 404 para visita de outro estudo. |
| `PATCH /studies/:studyId/visits/:visitId` | A rota não existe | — |
| Qualquer rota sem token ou com token inválido | — | 401. |

As regras que a task pediu para conferir continuam no código. O Coordenador ativo lê visitas previstas e atividades em `recrutamento`, `execução` e `encerrado`. O Pesquisador só vê os próprios estudos. E o Coordenador não tem acesso a nenhuma rota de escrita do protocolo.

## 7. Cenários de teste

Em todos os cenários mandei `Authorization: Bearer <token>` com o token do perfil indicado. O token não aparece no relatório.

### TESTE 01: listar as visitas previstas do Estudo A

| Campo | Registro |
|---|---|
| Cenário | T01 |
| Perfil e estudo | Coordenador, Estudo A (`recrutamento`) |
| Requisição | `GET /studies/{A}/visits` |
| Esperado | 200, pela regra C1 e pela D-01 da Sprint 3 e pelo P06 da Sprint 4. |
| Recebido | 200 |
| Observado | O token foi aceito e o perfil também. Veio um item, a "Visita A1", com `studyId` do Estudo A, `order` 1, `intervalDays` 0 e `description` "Visita prevista do Estudo A". Nada do Estudo B apareceu. Os campos são os mesmos de `PLANNED_VISIT_COLUMNS`: `id`, `studyId`, `name`, `order`, `intervalDays` e `description`. |
| Situação | APROVADO |

Antes de passar o Estudo A para `recrutamento`, fiz a mesma chamada com o estudo ainda em `planejamento` (T02-F). Deu 403, com a mensagem "O Coordenador só pode consultar visitas previstas de estudos em recrutamento, execução ou encerrados." Ou seja, a regra de fase funciona e é separada da regra por estudo. APROVADO.

### TESTE 02: listar as visitas previstas do Estudo B, de outro Pesquisador

| Campo | Registro |
|---|---|
| Cenário | T02 |
| Perfil e estudo | Coordenador, Estudo B (`recrutamento`, de outro Pesquisador) |
| Requisição | `GET /studies/{B}/visits` |
| Esperado | Depende do documento. Pela matriz S3 (D-10 e L-02) e pelo código, 200. Pelo contrato S4, 403 ("403 para coordenador de outro estudo"). |
| Recebido | 200 |
| Observado | Veio um item, a "Visita B1", com `studyId` do Estudo B. |
| Situação | DIVERGÊNCIA DOCUMENTAL. Atualizado em 06/12: REPROVADO, pelo contrato da Sprint 4 (seção 14). |

O código segue a matriz da Sprint 3. A função `assertTeamStudyReadAccess` olha só o perfil, se a conta está ativa e a fase do estudo. Como não existe tabela nem coluna ligando um Coordenador a um estudo, qualquer Coordenador ativo lê qualquer estudo nas fases permitidas. A API não tem como saber o que seria "outro estudo" para esse perfil. É o mesmo caso do item A01, que trata do cadastro de candidatos.

Não marquei o 200 como falha nem como acerto. Isso depende da decisão sobre o DV-01, na seção 10. Atualizado em 06/12: pelo contrato da Sprint 4, adotado como referência, o esperado é 403, então o 200 é falha (DF-05).

### TESTE 03: consultar as atividades das visitas

| Cenário | Perfil e estudo | Requisição | Esperado | Recebido | Observado | Situação |
|---|---|---|---|---|---|---|
| T03-A | Coordenador, Estudo A | `GET /studies/{A}/visits/{visitA}/activities` | 200 | 200 | Um item, "Atividade A1", com `visitId` da Visita A1. | APROVADO |
| T03-B | Coordenador, Estudo B | `GET /studies/{B}/visits/{visitB}/activities` | 200 pelo código e pela matriz S3; 403 pelo contrato S4 | 200 | Um item, "Atividade B1", com `visitId` da Visita B1. | DIVERGÊNCIA DOCUMENTAL (mesmo motivo do T02). Atualizado em 06/12: REPROVADO (DF-05). |
| T03-X | Coordenador, Estudo A com uma visita do Estudo B | `GET /studies/{A}/visits/{visitB}/activities` | 404 | 404 | "Visita prevista não encontrada neste estudo." Misturar IDs de estudos diferentes não dá acesso às atividades do outro estudo. | APROVADO |

### TESTE 04: tentar alterar uma visita prevista

Primeiro conferi o código. O `visits.controller.ts` não tem `@Patch`, e no log de inicialização da API só aparecem os `GET` e `POST` listados na seção 4. O `PATCH /studies/7/visits/31` da especificação da Sprint 4 depende da task S3C-BE-04 (Editar visita e acrescentar atividades), que ainda não entrou no código testado.

Antes das tentativas, a Visita A1 estava assim (consultada pelo Pesquisador A): `name` "Visita A1", `order` 1, `intervalDays` 0, `description` "Visita prevista do Estudo A", com uma atividade, a "Atividade A1".

| Cenário | Perfil | Requisição | Esperado | Recebido | Observado | Situação |
|---|---|---|---|---|---|---|
| T04-PATCH | Coordenador | `PATCH /studies/{A}/visits/{visitA}` com `{"name":"Alterada pelo Coordenador"}` | 403 pelo contrato S4 | 404 | `"Cannot PATCH /studies/…/visits/…"`, com `error: "Not Found"`. Esse 404 vem do NestJS por falta de rota. Não é uma checagem de permissão. | BLOQUEADO (edição ainda não implementada) |
| T04-PATCH-P | Pesquisador dono (controle) | A mesma rota, com `{"name":"Alterada pela Pesquisadora"}` | 200 pelo contrato S4 | 404 | O mesmo 404. A rota não existe para ninguém. | BLOQUEADO (edição ainda não implementada) |
| T04-POST-V | Coordenador | `POST /studies/{A}/visits` com `{"name":"Visita indevida","order":2}` | 403 | 403 | "Seu perfil não tem permissão para este recurso." | APROVADO |
| T04-POST-A | Coordenador | `POST /studies/{A}/visits/{visitA}/activities` com `{"name":"Atividade indevida","type":"Exame"}` | 403 | 403 | A mesma mensagem. | APROVADO |
| T04-GET-1 | Coordenador | `GET /studies/{A}/visits/{visitA}` (uma visita só) | 403, pelo controller atual | 403 | A mesma mensagem. Essa rota é só do Pesquisador e é outra coisa que a listagem do T01. | APROVADO (ver O-01) |
| T04-INT | Pesquisador A | Nova leitura da listagem e das atividades do Estudo A | Nada alterado | Nada alterado | O JSON ficou igual ao de antes. O Coordenador não criou nem mudou nenhuma visita ou atividade. | APROVADO |

T04-POST-V e T04-POST-A mostram que o Coordenador está barrado nas rotas de escrita que existem hoje, que são as de cadastro de visita e de atividade. Não dá para tirar daí que ele seria barrado num `PATCH` de edição. Esse teste fica pendente até a S3C-BE-04 sair. Também não usei `PATCH /studies/:studyId/scheduled-visits/:id/status` no lugar dele, porque essa rota é do RF13 e trata das visitas agendadas.

### TESTE 05: permissões dos outros perfis

Todos os cenários usaram o Estudo A (`recrutamento`) e a Visita A1.

| Perfil | GET da lista (`/visits`) | GET das atividades | POST de visita | POST de atividade | GET de uma visita (`/visits/:visitId`) | Situação |
|---|---|---|---|---|---|---|
| Pesquisador dono (A) | 200 (1 item) | 200 (1 item) | 201 ("Nova visita A2", ordem 2) | 201 | 200 | APROVADO |
| Pesquisador de outro estudo (B) | 403, "Você não tem permissão para acessar este estudo." | 403, a mesma | 403, "Você não tem permissão para alterar este estudo." | 403, a mesma | 403, "Você não tem permissão para acessar este estudo." | APROVADO |
| Administrador | 403, "Seu perfil não tem permissão para este recurso." | 403 | 403 | 403 | 403 | APROVADO |
| Participante | 403, a mesma | 403 | 403 | 403 | 403 | APROVADO |
| Sem login | 401, "Faça login para acessar este recurso." | 401 | 401 | 401 | 401 | APROVADO |
| Token inválido (só na lista) | 401, "Token inválido ou expirado. Entre novamente." | — | — | — | — | APROVADO |
| Pesquisador B no Estudo B, que é dele (controle) | 200 (1 item) | — | — | — | — | APROVADO |

As escritas do Pesquisador dono foram feitas depois da checagem de integridade do T04, e só no schema descartável.

### Suítes automatizadas que já existiam

| Comando (dentro de `backend/`, com `DATABASE_URL` local) | Suítes | Testes | Resultado |
|---|---:|---:|---|
| `node --experimental-vm-modules node_modules/jest/bin/jest.js src/studies/visits.service.spec.ts src/studies/visits.dto.spec.ts` | 2/2 | 12/12 | Passou |
| `node --experimental-vm-modules node_modules/jest/bin/jest.js --config ./test/jest-e2e.config.cjs --runInBand test/studies.e2e-spec.ts test/access.e2e-spec.ts test/participant-visits.e2e-spec.ts` | 3/3 | 59/59 | Passou. Cada suíte cria o próprio schema descartável pelo `database-test-app.ts`. |

Nenhuma dessas suítes tem um caso em que o mesmo Coordenador lê dois estudos de Pesquisadores diferentes. Esse caso só foi testado à mão, neste relatório (T02 e T03-B).

## 8. Matriz de resultados por perfil

### Coordenador

| ID | Endpoint | Método | Estudo | Esperado | Recebido | Situação |
|---|---|---|---|---|---|---|
| T02-F | `/studies/{A}/visits` | GET | A (`planejamento`) | 403 | 403 | APROVADO |
| T01 | `/studies/{A}/visits` | GET | A | 200 | 200 | APROVADO |
| T02 | `/studies/{B}/visits` | GET | B | 200 (código e matriz S3) ou 403 (contrato S4) | 200 | DIVERGÊNCIA DOCUMENTAL. Atualizado em 06/12: REPROVADO (DF-05). |
| T03-A | `/studies/{A}/visits/{visitA}/activities` | GET | A | 200 | 200 | APROVADO |
| T03-B | `/studies/{B}/visits/{visitB}/activities` | GET | B | 200 ou 403 | 200 | DIVERGÊNCIA DOCUMENTAL. Atualizado em 06/12: REPROVADO (DF-05). |
| T03-X | `/studies/{A}/visits/{visitB}/activities` | GET | A, com visita de B | 404 | 404 | APROVADO |
| T04-PATCH | `/studies/{A}/visits/{visitA}` | PATCH | A | 403 (contrato S4) | 404 (rota não existe) | BLOQUEADO |
| T04-POST-V | `/studies/{A}/visits` | POST | A | 403 | 403 | APROVADO |
| T04-POST-A | `/studies/{A}/visits/{visitA}/activities` | POST | A | 403 | 403 | APROVADO |
| T04-GET-1 | `/studies/{A}/visits/{visitA}` | GET | A | 403 | 403 | APROVADO |
| T04-INT | Nova leitura pelo dono | GET | A | Sem alteração | Sem alteração | APROVADO |

### Resumo por perfil

| Perfil | Ler visitas previstas | Ler atividades | Escrever no protocolo |
|---|---|---|---|
| Coordenador | Pode nos Estudos A e B (200). Fora das fases de C1, 403. | Pode nos Estudos A e B (200). Com visita de outro estudo, 404. | Não pode criar visita nem atividade (403). `PATCH` não existe (404 de rota). |
| Pesquisador dono | Pode (200) | Pode (200) | Pode criar (201). `PATCH` não existe (404 de rota). |
| Pesquisador de outro estudo | Não pode (403) | Não pode (403) | Não pode (403) |
| Administrador | Não pode (403) | Não pode (403) | Não pode (403) |
| Participante | Não pode (403) | Não pode (403) | Não pode (403) |
| Sem login | 401 | 401 | 401 |

### Contagem

| Situação | Cenários |
|---|---:|
| APROVADO | 35 (8 do Coordenador; 27 dos outros perfis e dos controles) |
| DIVERGÊNCIA DOCUMENTAL | 2 (T02 e T03-B) |
| BLOQUEADO | 2 (T04-PATCH e T04-PATCH-P) |
| REPROVADO | 0 |

## 9. Evidências

Respostas copiadas dos testes, sem os tokens. Os IDs aparecem inteiros porque são de dados fictícios, num schema que já foi apagado.

T01, Coordenador no Estudo A (200):

```json
[{"id":"32f2532b-f3e6-484c-b4c9-931b84345637","studyId":"99a0d320-9019-47b2-a753-b6f56084d0bb","name":"Visita A1","order":1,"intervalDays":0,"description":"Visita prevista do Estudo A"}]
```

T02, Coordenador no Estudo B, de outro Pesquisador (200):

```json
[{"id":"e04b7e5a-aa64-4090-9886-58925cc79814","studyId":"13f3978d-06c5-416d-8191-0312c6416c3d","name":"Visita B1","order":1,"intervalDays":0,"description":"Visita prevista do Estudo B"}]
```

T03-B, Coordenador nas atividades do Estudo B (200):

```json
[{"id":"76f710b4-4075-480c-bf54-b7be09083ed4","visitId":"e04b7e5a-aa64-4090-9886-58925cc79814","name":"Atividade B1","description":null,"type":"Exame"}]
```

T03-X, visita do Estudo B pedida pela rota do Estudo A (404):

```json
{"message":"Visita prevista não encontrada neste estudo.","error":"Not Found","statusCode":404}
```

T04-PATCH, rota de edição que não existe (404 do roteador):

```json
{"message":"Cannot PATCH /studies/99a0d320-9019-47b2-a753-b6f56084d0bb/visits/32f2532b-f3e6-484c-b4c9-931b84345637","error":"Not Found","statusCode":404}
```

T04-POST-V e T04-POST-A, escrita pelo Coordenador (403):

```json
{"message":"Seu perfil não tem permissão para este recurso.","error":"Forbidden","statusCode":403}
```

T02-F, Coordenador com o estudo em `planejamento` (403):

```text
O Coordenador só pode consultar visitas previstas de estudos em recrutamento, execução ou encerrados.
```

T04-INT: antes e depois das tentativas do Coordenador, a listagem do Estudo A era `[{"name":"Visita A1","order":1,...}]`, com uma atividade. A comparação do JSON inteiro deu `true`.

No log de inicialização da API aparecem `Mapped {/studies/:studyId/visits, GET}`, `{.../visits/:visitId, GET}`, `{.../visits, POST}`, `{.../visits/:visitId/activities, GET}` e `{.../visits/:visitId/activities, POST}`. Não há nenhum `PATCH` para `/studies/:studyId/visits/:visitId`.

## 10. Divergências e problemas encontrados

| ID | Tipo | O que a documentação diz | O que a API faz | Quem decide e o quê |
|---|---|---|---|---|
| DV-01 | Divergência documental: acesso por estudo | O contrato S4 diz "403 para coordenador de outro estudo" em `GET /studies/7/visits`. O aceite P06 fala em "próprio estudo" e o RF06/RF12 em recusar "acesso a estudo alheio". Já a matriz S3 (D-10 e L-02) diz que o Coordenador acessa qualquer estudo nas fases permitidas. | Devolve 200 ao Coordenador no Estudo B (T02 e T03-B). O banco não liga Coordenador a estudo, então a API não sabe o que é estudo "dele". | A PO precisa dizer se "coordenador do estudo" quer dizer qualquer Coordenador ativo, como em D-10 e A01, ou se é preciso um vínculo individual. A segunda opção exige mudar o modelo de dados e a regra, o que vai além da S3C-BE-03. Vale decidir junto com o A01, que tem a mesma causa. Atualizado em 06/12: adotado o contrato da Sprint 4 (só o próprio estudo), que é da PO e mais recente que a matriz S3. A divergência virou o defeito DF-05 (seção 14). |
| DV-02 | Funcionalidade ainda não feita | O contrato S4 descreve `PATCH /studies/:studyId/visits/:visitId`: 200 para o pesquisador responsável e 403 para o Coordenador (D09). | A rota não existe. Qualquer perfil recebe 404 de roteamento. | Não depende da PO, e sim da entrega da S3C-BE-04. Depois dela, refazer o T04-PATCH. Resolvida em 06/12: a rota foi entregue e o T04-PATCH passou (seção 13). |
| DV-03 | A matriz S3 se contradiz | Na tabela de rastreabilidade, a linha do RF12 ainda mostra X02/X03 como "Pesquisador (Coordenador ⏳ D-01) \| P1", como se estivesse pendente. Nas seções 6 e 7.3 e no L-03, a mesma matriz diz que a leitura foi "aprovada e implementada". A tabela de vínculos ainda diz que o Coordenador depende de `assertCandidateStudyAccess` "(hoje `recrutamento`)". | O código aplica a C1 (`recrutamento`, `execução` e `encerrado`) por `assertTeamStudyReadAccess`. | A equipe deve atualizar a matriz. Não alterei nada nesta task. |
| DV-04 | Numeração das decisões | D01 a D10 (ata S4) e D-01 a D-13 (matriz S3) são listas independentes. D01 não é D-01. | — | Equipe e PO: citar sempre o documento de origem ou usar um prefixo, como S3-D-01 e S4-D01. |
| O-01 | Observação | A matriz S3 libera ao Coordenador a lista de visitas e as atividades (X02/X03). | A consulta de uma visita só (`GET /studies/:studyId/visits/:visitId`) é exclusiva do Pesquisador e dá 403 ao Coordenador. Isso bate com o controller e com X02/X03: o Coordenador vê a visita na lista, mas não pela rota individual. | A equipe pode confirmar se foi de propósito. Não afeta o RF12. |

Nenhum cenário foi reprovado. Toda resposta bateu com o código e com pelo menos um documento. Onde os documentos se contradizem, o caso ficou como divergência.

## 11. Recomendações

Nada disto foi implementado.

1. DV-01: decidir junto com o A01. Se for para restringir por estudo, a equipe vai precisar definir de onde vem o vínculo entre Coordenador e estudo (quem atribui, o Pesquisador ou o Administrador), onde ele fica guardado e a migration. Depois a regra entra em `assertTeamStudyReadAccess` e nas outras checagens do Coordenador (`assertTeamStudyWriteAccess`, `assertCandidateStudyAccess` e parecidas), para leitura e escrita seguirem a mesma lógica. Se a regra atual for mantida, basta corrigir o exemplo de 403 do contrato S4 e o texto dos aceites P06 e RF06/RF12.
2. Teste automatizado: na task de testes do Backend (a S4-BE-05 fala em "acesso entre estudos"), incluir um E2E com dois estudos de Pesquisadores diferentes lidos pelo mesmo Coordenador, com o resultado que a PO decidir no DV-01.
3. DV-02: quando a S3C-BE-04 for entregue, refazer o T04-PATCH. O Coordenador deve receber 403, o dono 200 e a visita de outro estudo 404, e os dados não podem mudar depois da tentativa negada.
4. DV-03 e DV-04: atualizar a matriz S3 e usar o mesmo padrão de referência às decisões nos documentos da Release 2.
5. S4-QA-05: anexar este relatório à regressão final e repetir T01 a T05 no commit final da release.

## 12. Conclusão

Nas rotas de visitas previstas, a API respeita o perfil do usuário, o dono do estudo, a fase do estudo e se a visita é mesmo daquele estudo. O Coordenador lê visitas e atividades, não consegue escrever no protocolo pelas rotas que existem, e os dados ficaram iguais depois das tentativas.

| Pergunta da task | Resposta |
|---|---|
| O Coordenador lê o Estudo A? | Sim, 200 nas visitas e nas atividades. |
| O Coordenador lê o Estudo B, de outro Pesquisador? | Sim, 200. Isso segue a matriz S3 (D-10) e contraria o contrato S4, que pede 403. Depende da PO (DV-01). Atualizado em 06/12: pelo contrato da Sprint 4, adotado como referência, deve ser 403, então é uma falha da API (DF-05). |
| A alteração da visita prevista foi bloqueada? | Nas rotas de escrita que existem (criar visita e criar atividade), sim: 403, sem mudar nada. A edição por `PATCH` não deu para testar porque a rota não existe (o 404 é de rota, não de permissão). Fica pendente até a S3C-BE-04. |
| E os outros perfis? | O Pesquisador dono tem acesso completo. Pesquisador de outro estudo, Administrador e Participante recebem 403. Sem login ou com token inválido, 401. |

| Situação | Quantidade |
|---|---:|
| APROVADO | 35 |
| DIVERGÊNCIA DOCUMENTAL | 2 |
| BLOQUEADO | 2 |
| REPROVADO | 0 |

Ficou pendente:

- DV-01: a PO decidir se o Coordenador precisa de vínculo com o estudo, junto com o A01 (fechado em 06/12 pelo contrato da Sprint 4, ver seção 14);
- DV-02: a entrega da S3C-BE-04 e um novo teste do T04-PATCH (feito em 06/12, seção 13);
- DV-03 e DV-04: ajustes na documentação, pela equipe.

A execução da S3C-QA-01 terminou e as evidências estão registradas. O aceite final do P06 só sai depois da decisão sobre o DV-01.

## 13. Reexecução de 06/12/2026

### Por que refiz

Em 30/11, o T04-PATCH e o T04-PATCH-P ficaram bloqueados porque a rota `PATCH /studies/:studyId/visits/:visitId` não existia (DV-02). Ela entrou no commit `c329308` ("feat(backend): edita visita e acrescenta atividades", task S3C-BE-04), da branch `feature/4130-editar-visita-atividades`, que foi integrada à `feature/QA-zeton`. No controller, a rota aceita só o perfil Pesquisador (`@Roles('Pesquisador')`), e o serviço confere se ele é o dono do estudo, se o estudo pode ser alterado e se a visita pertence ao estudo.

Segui a recomendação 3 da seção 11: o Coordenador deve receber 403, o dono 200, a visita de outro estudo 404, e os dados não podem mudar depois das tentativas negadas. Aproveitei para repetir os cenários do Coordenador que já tinham passado, para ver se a integração da branch mudou alguma coisa.

### Ambiente

| Item | Como ficou |
|---|---|
| Código | Commit `43996ef`, branch `feature/QA-zeton`, sem alterações locais. Migrations `001` a `019`. |
| Banco | Container PostgreSQL 17 descartável (`postgres:17-bookworm`, porta local `5435`), criado só para esta reexecução e removido no final. Desta vez não usei o banco do Docker Compose. |
| API | Build do Backend do próprio commit (`npm run build` e `node dist/main.js`) na porta `3100`, com `ALLOW_DEMO_SEED=false` e um segredo JWT gerado na hora. No log de inicialização aparece `Mapped {/studies/:studyId/visits/:visitId, PATCH}`. |
| Contas | O Administrador veio do seed de demonstração (`npm run db:seed:demo`), rodado só nesse banco descartável. Coordenador, Pesquisador A, Pesquisador B e Participante foram criados por `POST /users`, com uma senha fictícia gerada na hora. Senhas e tokens não aparecem aqui. |
| Dados | Estudo A (`…954a`) do Pesquisador A, com a Visita A1 (`…7ad3`) e a Atividade A1. Estudo B (`…3dd5`) do Pesquisador B, com a Visita B1 (`…0a56`) e a Atividade B1. Os dois em `recrutamento`, como em 30/11. |
| Ferramenta | Script Node.js com `fetch`, fora do repositório, como na execução original. Rodou em 06/12/2026, às 15:04 (horário de Brasília). |

### Cenários antes bloqueados e novos casos de edição

As tentativas negadas vieram primeiro e a edição do dono por último, para que a checagem de integridade (T04-INT-PATCH) comparasse os dados antes de qualquer alteração permitida.

| Cenário | Perfil | Requisição | Esperado | Recebido | Observado | Situação |
|---|---|---|---|---|---|---|
| T04-PATCH | Coordenador | `PATCH /studies/{A}/visits/{visitA}` com `{"name":"Alterada pelo Coordenador"}` | 403 | 403 | "Seu perfil não tem permissão para este recurso." | APROVADO (antes BLOQUEADO) |
| T04-PATCH-PB | Pesquisador B, de outro estudo | A mesma rota | 403 | 403 | "Você não tem permissão para alterar este estudo." | APROVADO |
| T04-PATCH-ADM | Administrador | A mesma rota | 403 | 403 | "Seu perfil não tem permissão para este recurso." | APROVADO |
| T04-PATCH-PART | Participante | A mesma rota | 403 | 403 | A mesma mensagem. | APROVADO |
| T04-PATCH-ANON | Sem login | A mesma rota | 401 | 401 | "Faça login para acessar este recurso." | APROVADO |
| T04-PATCH-X | Pesquisador A | `PATCH /studies/{A}/visits/{visitB}` (visita do Estudo B pela rota do Estudo A) | 404 | 404 | "Visita prevista não encontrada neste estudo." | APROVADO |
| T04-INT-PATCH | Pesquisadores A e B | Visitas e atividades dos dois estudos, lidas antes e depois das seis tentativas acima | Sem alteração | Sem alteração | A comparação do JSON inteiro deu `true` nos dois estudos. | APROVADO |
| T04-PATCH-P | Pesquisador A, dono (controle) | `PATCH /studies/{A}/visits/{visitA}` com `{"name":"Alterada pela Pesquisadora"}` | 200 | 200 | Veio a visita com o nome novo, mantendo `order` 1, `intervalDays` 0 e a descrição. | APROVADO (antes BLOQUEADO) |
| T04-PATCH-P2 | Coordenador | `GET /studies/{A}/visits` depois da edição | 200, com o nome novo | 200 | A listagem do Coordenador já mostra "Alterada pela Pesquisadora". | APROVADO |

### Repetição dos cenários do Coordenador

| Cenário | Esperado | Recebido | Situação |
|---|---|---|---|
| T01 | 200 | 200 | APROVADO |
| T02 | 200 (código e matriz S3) ou 403 (contrato S4) | 200 | DIVERGÊNCIA DOCUMENTAL (DV-01 continua). Atualizado em 06/12: REPROVADO (DF-05, seção 14). |
| T03-A | 200 | 200 | APROVADO |
| T03-X | 404 | 404 | APROVADO |
| T04-POST-V | 403 | 403 | APROVADO |
| T04-POST-A | 403 | 403 | APROVADO |
| T04-GET-1 | 403 | 403 | APROVADO (O-01 continua) |

Não repeti o T02-F, o T03-B e o TESTE 05 inteiro. Eles não dependem da rota nova, e a repetição completa de T01 a T05 fica para a S4-QA-05, como diz a recomendação 5.

### Suítes automatizadas

| Comando (dentro de `backend/`, com `DATABASE_URL` do banco descartável) | Suítes | Testes | Resultado |
|---|---:|---:|---|
| `npm test -- src/studies/visits.service.spec.ts src/studies/visits.dto.spec.ts` | 2/2 | 19/19 | Passou |
| `npm run test:e2e -- --runInBand test/studies.e2e-spec.ts test/access.e2e-spec.ts test/participant-visits.e2e-spec.ts` | 3/3 | 64/64 | Passou |

Uma novidade em relação a 30/11: o teste "edita visitas previstas conforme D09 e preserva atividades, agendamentos e resultados", em `participant-visits.e2e-spec.ts`, já cobre o 403 do `PATCH` para Coordenador, Administrador, Participante e Pesquisador de outro estudo, além do 401 sem login. Então a parte de escrita da recomendação 2 já tem teste automatizado. Continua faltando o caso do mesmo Coordenador lendo estudos de dois Pesquisadores, que depende do DV-01.

### Evidências

Respostas copiadas da reexecução, sem os tokens. Os dados são fictícios e o banco já foi apagado.

T04-PATCH, Coordenador (403):

```json
{"message":"Seu perfil não tem permissão para este recurso.","error":"Forbidden","statusCode":403}
```

T04-PATCH-PB, Pesquisador de outro estudo (403):

```json
{"message":"Você não tem permissão para alterar este estudo.","error":"Forbidden","statusCode":403}
```

T04-PATCH-X, visita do Estudo B pela rota do Estudo A (404):

```json
{"message":"Visita prevista não encontrada neste estudo.","error":"Not Found","statusCode":404}
```

T04-INT-PATCH, Estudo A depois das tentativas negadas (igual ao estado inicial):

```json
[[{"id":"c53cefb9-bfe1-4829-83c7-63bdc72c7ad3","studyId":"c53c7a35-13d2-4a75-9834-0ceb5208954a","name":"Visita A1","order":1,"intervalDays":0,"description":"Visita prevista do Estudo A"}],[{"id":"a1a75bc9-be02-461d-94d9-42fe568b07d9","visitId":"c53cefb9-bfe1-4829-83c7-63bdc72c7ad3","name":"Atividade A1","description":null,"type":"Exame"}]]
```

T04-PATCH-P, edição pelo dono (200):

```json
{"id":"c53cefb9-bfe1-4829-83c7-63bdc72c7ad3","studyId":"c53c7a35-13d2-4a75-9834-0ceb5208954a","name":"Alterada pela Pesquisadora","order":1,"intervalDays":0,"description":"Visita prevista do Estudo A"}
```

### Resultado consolidado

| Situação | 30/11 | Depois de 06/12 |
|---|---:|---:|
| APROVADO | 35 | 44 (os 35, mais o T04-PATCH e o T04-PATCH-P desbloqueados e os 7 casos novos de edição) |
| DIVERGÊNCIA DOCUMENTAL | 2 | 2 (T02 e T03-B) |
| BLOQUEADO | 2 | 0 |
| REPROVADO | 0 | 0 |

Com isso, a resposta à terceira pergunta da task muda. O Coordenador não consegue alterar a visita prevista por nenhuma rota: criar visita, criar atividade e editar visita devolvem 403, e os dados ficam iguais depois das tentativas. O DV-02 está resolvido.

Continua pendente:

- DV-01: a PO decidir se o Coordenador precisa de vínculo com o estudo, junto com o A01. O aceite final do P06 ainda depende disso. Atualizado em 06/12: fechado pelo contrato da Sprint 4; agora a pendência é a correção do DF-05 (seção 14);
- DV-03 e DV-04: ajustes na documentação, pela equipe;
- O-01: confirmar se o 403 do Coordenador no `GET` de uma visita só é intencional.

## 14. Contrato da Sprint 4 como referência para o DV-01 (06/12/2026)

### O critério adotado

Em 06/12/2026 o DV-01 foi fechado adotando como referência o contrato de aceite da Sprint 4 (P06 e roteiro "RF06/RF12 · Permissões"). O Coordenador lê somente as visitas previstas e as atividades do próprio estudo, e recebe 403 no estudo de outro coordenador. A regra da matriz da Sprint 3 (D-10 e L-02), em que qualquer Coordenador ativo lê qualquer estudo nas fases permitidas, deixa de valer para essas rotas.

Não houve uma decisão separada da PO sobre o DV-01. O critério vem do próprio contrato: ele foi escrito pela PO e é mais recente que a matriz da Sprint 3, então prevalece. A especificação continua na versão 1.1, "Em revisão", e a matriz da Sprint 3 ainda traz a regra antiga. Ajustar esses documentos é tarefa da PO e da equipe, não desta task.

### Efeito nos cenários

O resultado recebido não mudou, só o esperado. Por isso não foi preciso rodar de novo. Conferi que a regra da API é a mesma nas duas execuções: `assertTeamStudyReadAccess`, em `studies.service.ts`, não mudou entre `958a006` e `43996ef`. Ela continua olhando só o perfil, a situação da conta e a fase do estudo, e nenhuma migration até a `019` cria vínculo entre Coordenador e estudo.

| Cenário | Recebido | Esperado agora | Situação |
|---|---|---|---|
| T02 (30/11 e 06/12) | 200 | 403 | REPROVADO |
| T03-B (30/11) | 200 | 403 | REPROVADO |
| T01, T03-A e T04-PATCH-P2 | 200 | 200 para o Coordenador do Estudo A | APROVADO, com ressalva |

A ressalva do T01, do T03-A e do T04-PATCH-P2: como não existe vínculo, a API libera o Estudo A para qualquer Coordenador, e não porque ele é "o dele". Esses cenários mostram que a leitura funciona, mas não provam a regra do próprio estudo. Precisam ser refeitos depois da correção, com um Coordenador vinculado (200) e outro não vinculado (403).

### Defeito aberto

| Campo | Valor |
|---|---|
| ID | DF-05 |
| Título | A API não restringe a leitura do Coordenador ao próprio estudo |
| Requisitos | RF06 e RF12 (P06, S3C-PBI02) |
| Como reproduzir | Pesquisador B cria o Estudo B e passa para `recrutamento`. Um Coordenador sem nenhuma relação com o Estudo B chama `GET /studies/{B}/visits` ou `GET /studies/{B}/visits/{visitB}/activities`. |
| Esperado | 403 |
| Recebido | 200, com as visitas e atividades do Estudo B |
| Causa | Não existe vínculo entre Coordenador e estudo no banco. `assertTeamStudyReadAccess` libera qualquer Coordenador ativo em `recrutamento`, `execução` ou `encerrado`. |
| Alcance provável | A mesma função também protege as consultas de participantes e de visitas agendadas em `participant-visits.service.ts`. Essas rotas não fizeram parte desta task, mas devem ter o mesmo comportamento. |
| Evidência | T02 e T03-B (seções 7 a 9) e T02 da reexecução (seção 13) |
| Responsável pela correção | Backend (a definir pela equipe) |

Para corrigir, a equipe precisa definir quem vincula o Coordenador ao estudo (Pesquisador ou Administrador), onde o vínculo fica guardado e a migration correspondente. Depois, a regra entra em `assertTeamStudyReadAccess` e nas outras checagens do Coordenador, para leitura e escrita seguirem a mesma lógica. É o que a recomendação 1 da seção 11 já descrevia para esse caso.

O item A01 das ambiguidades da AB 4128 (cadastro de candidatos pelo Coordenador) tem a mesma causa. O contrato da Sprint 4 trata de P06 e RF06/RF12. Falta a PO dizer se a mesma regra vale para o A01.

### Testes automatizados

Não alterei nenhum teste.

- Nenhuma suíte minha afirma que o Coordenador lê estudo de outro Pesquisador. Esse caso só existia nos testes manuais desta task.
- Um teste novo esperando 403 falharia hoje em todas as execuções do `backend-ci` e não teria como montar o vínculo, que ainda não existe. Ele deve entrar junto com a correção do DF-05, como diz a recomendação 2 da seção 11 (task de testes do Backend, S4-BE-05).
- Quando o vínculo existir, a preparação dos dados vai precisar dele em todas as suítes em que um Coordenador atua num estudo: a da S3C-QA-03, a spec Cypress da S4-QA-02 e suítes de outros integrantes, como `participant-visits.e2e-spec.ts`. Hoje elas passam porque usam um único Coordenador sem vínculo.

### Resultado consolidado com o contrato da Sprint 4

| Situação | 30/11 | Reexecução de 06/12 | Com o contrato da Sprint 4 |
|---|---:|---:|---:|
| APROVADO | 35 | 44 | 44 |
| DIVERGÊNCIA DOCUMENTAL | 2 | 2 | 0 |
| BLOQUEADO | 2 | 0 | 0 |
| REPROVADO | 0 | 0 | 2 (T02 e T03-B) |

O aceite do P06 fica reprovado até a correção do DF-05 e a repetição de T01, T02 e T03 com Coordenador vinculado e não vinculado.

Continua pendente:

- DF-05: correção no Backend e novo teste (S4-BE-05), seguido da repetição dos cenários nesta task ou na S4-QA-05;
- a PO tirar a especificação de contratos do estado "Em revisão" e dizer se a regra vale para o A01;
- DV-03 e DV-04: ajustes na documentação, pela equipe. Com o contrato da Sprint 4 como referência, a matriz da Sprint 3 (D-10 e L-02) também fica desatualizada;
- O-01: confirmar se o 403 do Coordenador no `GET` de uma visita só é intencional.
