# Relatório S4-QA-02: teste E2E Web com Cypress

## Situação atual (07/12/2026)

| Item | Resultado |
|---|---|
| Última execução local | 07/12/2026, 21:08 a 21:24 (horário de Brasília), commit `867f408`, PostgreSQL 17 descartável em UTC |
| Spec `s4-qa-02-fluxo-completo.cy.ts` | Aprovada nas duas rodadas da suíte completa (1m15s e 1m48s) |
| Suíte Cypress completa (13 specs) | Rodada 1: 61/62, com a falha intermitente já conhecida em `fluxo-acesso-usuarios` (item 20.2). Rodada 2: 62/62 |
| Vitest da web | Rodada 1: 857/858 (falha intermitente em `AuthContext.test.tsx`). Rodada 2: 858/858 |
| Build da web | Concluído sem erros |
| `web-ci` no GitHub Actions | Aprovado na `main` `4140ffc` (run 47920467228, 07/12), já com esta spec |
| Defeito de fuso (item 20.1) | Corrigido no backend em `67d637a`. A spec e a rf12-rf13 passaram às 21h de Brasília com o banco em UTC |
| Pendências da task | Nenhuma |

A reexecução de 07/12 está no [item 24](#24-reexecução-de-07122026). Os itens 1 a 23 registram a entrega de 05/12/2026.

A S4-QA-02 ganhou uma spec Cypress nova, `web/cypress/e2e/s4-qa-02-fluxo-completo.cy.ts`. Ela percorre pela interface todo o caminho, da criação da conta Participante até a visita marcada como Realizada, e depois confere os dados recarregando as páginas e consultando a API só com GET. Os testes de 05/12 rodaram nesta máquina contra um PostgreSQL 17 temporário, e a última execução local da suíte completa teve 58/58. A primeira execução no `web-ci`, por volta das 23h de Brasília, falhou nesta spec e na rf12-rf13 por um defeito de fuso que já existia na aplicação (item 20.1). Esse defeito foi corrigido depois pelo backend, e o `web-ci` passou na `main` em 07/12.

## 1. Objetivo

Automatizar um teste E2E Web que use a aplicação inteira, com interface, API e banco reais, sem atalhos pela API nas escritas:

1. o Administrador cria uma conta Participante;
2. o Pesquisador cria um estudo, cadastra um critério de inclusão e um de exclusão e uma visita prevista com atividade, e passa o estudo para Recrutamento;
3. o Coordenador cadastra o candidato vinculado à conta, registra a elegibilidade (Elegível) e o consentimento simulado (Registrado), inclui o participante, agenda a visita e registra a situação Realizada;
4. a persistência é conferida depois de recarregar as telas e por consultas GET à API.

| Campo | Valor |
|---|---|
| Release / Sprint | Release 2, Sprint 4 (24/11 a 07/12/2026) |
| Task | S4-QA-02: Automatizar teste E2E Web |
| Responsável | Zeton (QA/DevOps) |
| Branch / commit base | `feature/QA-zeton` / `57a87e5` |
| Teste que não podia ser tocado | `web/cypress/e2e/rf12-rf13-agendamento-situacao.cy.ts` (S3-QA-06) |

## 2. Estado inicial da infraestrutura

| Item | Situação encontrada |
|---|---|
| Cypress | 16.2.0, `specPattern: cypress/e2e/**/*.cy.ts`, suporte em `cypress/support/e2e.ts` e helpers de API em `cypress/support/rf05-rf11.ts`. Havia 11 specs e 57 testes |
| `web-ci.yml` | Roda quando há mudança em `web/**` ou `backend/**`. O job `cypress` sobe PostgreSQL 17 em `services`, aplica migrations, roda o seed de demonstração, inicia API e Vite e executa `npm run cypress:run -- --browser electron`. Qualquer spec nova em `cypress/e2e/` entra automaticamente |
| Tela de usuários | Na primeira análise o formulário "Novo usuário" não tinha o perfil Participante, então a etapa 1 não podia ser feita pela interface. A task foi pausada. O perfil passou a existir depois do merge de `feature/web-sonally` (S3C-W1-01, commit `57a87e5`) |
| Docker | O Docker Desktop estava fechado. Os containers do `compose.yaml` (`clinicalstudypb-postgres-1`, `-backend-1`, `-web-1`) estavam parados e continuaram parados |
| Portas 3000 e 5173 | Livres. Nenhum serviço da equipe estava rodando |
| `rf12-rf13-agendamento-situacao.cy.ts` | SHA-256 `7d93d0793e930db684d96e5ce6f407dedb719005f320e1780152e6c4282a5896`, registrado antes de qualquer execução |

## 3. Configuração do ambiente de testes

O banco de desenvolvimento (volume `postgres_data`) não foi usado. Subi um ambiente local separado, em portas diferentes das do `compose.yaml` para não haver conflito:

| Peça | Como foi iniciada |
|---|---|
| PostgreSQL | `docker run --rm` com a imagem `postgres:17-bookworm`, container `qa-s4qa02-postgres`, banco `clinicalstudypb_s4qa02`, porta `127.0.0.1:5434`. Sem volume nomeado: o `--rm` apaga tudo quando o container para |
| API | `node dist/main.js` do backend, porta 3100, com `DATABASE_URL` apontando para o banco temporário e um `AUTH_JWT_SECRET` descartável |
| Web | Vite do projeto, porta 5174, `VITE_API_URL=http://localhost:3100` |
| Cypress | `npm run cypress:run -- --browser electron --config baseUrl=http://localhost:5174 --expose apiUrl=http://localhost:3100`. Os valores vão pela linha de comando, sem mudar `cypress.config.ts` |

Para o fuso do banco temporário, ver o item 20.1. No fim, parei só o que eu tinha iniciado: os processos do Cypress, a API, o Vite e o container `qa-s4qa02-postgres`, que foi removido pelo `--rm`. As portas 3100, 5174 e 5434 ficaram livres. O Docker Desktop foi aberto por mim e continua aberto; os containers de desenvolvimento não foram iniciados nem alterados.

Na CI não há configuração nova: a spec usa o banco, o seed, a API e o Vite que o `web-ci.yml` já prepara. Não criei workflow, banco de CI nem outro mecanismo de seed.

## 4. Estratégia do seed isolado

- Migrations (18 arquivos) e seed aplicados com os scripts do próprio backend (`npm run db:migrate` e `npm run db:seed:demo` com `ALLOW_DEMO_SEED=true`), no banco temporário e antes de qualquer teste. É o mesmo caminho que o `web-ci` segue.
- O seed cria as 4 contas fictícias e os estudos EST-001 a EST-003. A spec usa só as contas de Administrador, Pesquisador e Coordenador. Estudo, conta, candidato e visita são todos criados pelo próprio teste.
- Todo dado criado leva um sufixo `Date.now()` mais um número aleatório (por exemplo, `S4-QA-02 Estudo 1764984...`). Por isso a spec pode rodar várias vezes no mesmo banco e junto com as outras specs sem colidir com elas.
- Nenhum SQL de escrita foi usado para criar ou corrigir dados. O único comando SQL fora dos scripts foi o ajuste de fuso do banco temporário (item 20.1), que não mexe em dados.

## 5. Cenário E2E implementado

Um único `it` em `s4-qa-02-fluxo-completo.cy.ts`, porque cada etapa depende da anterior. Todas as escritas passam por formulários da interface. Cada envio é observado com `cy.intercept` e `cy.wait('@alias')`, que confere o status HTTP, o corpo da requisição e o da resposta e guarda os ids gerados. Não há `cy.wait(tempo fixo)` nem `data-testid` novo: os seletores usam rótulos, `aria-label`, `id` e textos que já existem nos componentes.

Helpers locais da spec:

- `uiLogin(perfil)`: limpa a sessão e faz login pela tela `/login`;
- `openStudyDetails(título)`: busca o estudo e abre os detalhes;
- `openCandidateDetails(estudo, nome)`: filtra a tabela de candidatos e abre o modal de detalhes;
- `recentPastDateTime()`: gera data e hora dois minutos no passado, sem voltar para o dia anterior.

Do `rf05-rf11.ts` a spec importa `accounts`, `login` e `api`, e usa esses dois últimos só para obter tokens e fazer os GET de conferência.

## 6. Contas fictícias por perfil

| Perfil | Conta | Origem |
|---|---|---|
| Administrador | `ana.souza@clinicalstudypb.test` | seed de demonstração |
| Pesquisador | `marina.costa@clinicalstudypb.test` | seed de demonstração |
| Coordenador | `rafael.lima@clinicalstudypb.test` | seed de demonstração |
| Participante | `s4qa02.<sufixo>@example.test` | criada pelo teste na etapa 1 |

As senhas das contas do seed vêm de `accounts` em `rf05-rf11.ts`. Não foram copiadas para a spec nem para este relatório. Na spec, o campo de senha é digitado com `{ log: false }`, então a senha não aparece no log do Cypress.

## 7. Fluxo de cadastro do estudo

Logado como Pesquisador, em `/estudos`:

1. "Cadastrar estudo": título e objetivo com sufixo, início hoje, término 31/12/2099, limite de 5 participantes, 0 vinculados;
2. no mesmo formulário, um critério de inclusão e um de exclusão ("+ Adicionar critério");
3. o teste espera `POST /studies` com 201 e depois as duas chamadas `POST /studies/:id/criteria`, ambas com 201, e guarda o id de cada critério pelo tipo;
4. aparece "Estudo cadastrado com sucesso!" e o teste volta para a lista;
5. nos detalhes do estudo: "+ Cadastrar visita" com nome, descrição e uma atividade do tipo Exame. `POST /studies/:id/visits` responde 201 com `order: 1`;
6. "Alterar estado" e "Confirmar alteração": `PATCH /studies/:id/status` responde 200 com `recrutamento`, e o cabeçalho mostra "Recrutamento";
7. depois de `cy.reload()`, os dois critérios, a visita e a atividade continuam na tela.

## 8. Fluxo de criação da conta

Logado como Administrador, em `/usuarios`:

1. "Novo usuário": nome, e-mail, telefone `(83) 91234-5678`, senha e perfil **Participante**;
2. `POST /users` envia `role: 'Participante'` e responde 201 com `status: 'Ativo'`. O id da conta fica guardado;
3. aparece "Usuário cadastrado com sucesso." e a linha surge na tabela;
4. depois de recarregar e buscar pelo e-mail, a conta aparece como Ativo.

## 9. Fluxo de cadastro do candidato

Logado como Coordenador, em `/coordenador/candidatos`:

1. "Novo candidato": em `#candidate-userId` o teste escolhe a conta da etapa 1 pelo id e confere que a opção mostra o nome e o e-mail certos; depois preenche nome, estudo e e-mail;
2. `POST /studies/:id/candidates` envia `id_usuario` igual ao id da conta e responde 201 com `status: 'Em avaliação'`;
3. aparece "Candidato cadastrado com sucesso!". Depois de recarregar e filtrar pelo estudo, a linha mostra "Em avaliação".

## 10. Avaliação de elegibilidade

No modal de detalhes do candidato, "Avaliar elegibilidade": o critério de inclusão recebe "Atende" e o de exclusão, "Não atende". `POST /candidates/:id/eligibility-assessments` responde 201 com resultado Elegível e duas respostas. O modal mostra "Avaliação registrada com sucesso!" e "Elegível".

## 11. Registro do consentimento

"Registrar consentimento": situação Registrado, versão `termo-simulado-s4-qa-02-v1` e uma observação. `POST /candidates/:id/consents` responde 201 com `status: 'Registrado'`, a versão enviada e `registrarId` igual ao id do Coordenador logado. O modal mostra "Consentimento simulado registrado com sucesso!".

## 12. Inclusão do participante

"Incluir participante" e "Confirmar inclusão". `POST /candidates/:id/include` responde 201 com `participationStatus: 'Ativo'`, `participantsLinked: 1` e `participantLimit: 5`. O modal mostra "Participante incluído com sucesso!" e a situação "Incluído", e o botão de inclusão fica desabilitado. Depois de fechar o modal e recarregar, a linha do candidato mostra "Incluído".

## 13. Agendamento

Pelo menu do Coordenador, em "Visitas e avaliações", "Agendar visita": o estudo, o participante, a visita prevista `1. <nome>` e a data e hora de `recentPastDateTime()`. `POST /studies/:id/scheduled-visits` responde 201 com o estudo, a participação, a visita prevista e `status: 'Agendada'`. Aparece "Visita agendada com sucesso!" e a agenda mostra a linha como "Agendada".

## 14. Registro da realização

Na linha da agenda, "Atualizar situação": Realizada, com data e hora de realização iguais às do agendamento (no passado e no mesmo dia da inclusão). `PATCH /scheduled-visits/:id/status` responde 200 com `status: 'Realizada'` e `realizedAt` preenchido. Aparece "Situação atualizada para “Realizada”: <participante> · <visita>". Depois de recarregar, a linha continua "Realizada".

## 15. Verificações de persistência

**Pela interface, depois de `cy.reload()`:** conta Ativa na lista de usuários; critérios, visita e atividade nos detalhes do estudo; candidato "Em avaliação" e depois "Incluído"; visita "Realizada" na agenda.

**Pela API, só com GET, no fim do teste:**

| Perfil | Consulta | O que é conferido |
|---|---|---|
| Administrador | `GET /users/:id` | e-mail, perfil Participante e situação Ativo |
| Pesquisador | `GET /studies/:id` | `recrutamento`, 1 participante de 5 |
| Pesquisador | `GET /studies/:id/criteria` | um critério de Inclusão e um de Exclusão |
| Pesquisador | `GET /studies/:id/visits` | só a visita prevista criada |
| Coordenador | `GET /studies/:id/candidates` | candidato com `id_usuario` da conta e situação Incluído |
| Coordenador | `GET .../eligibility-assessments` | Atende no critério de inclusão e Não atende no de exclusão |
| Coordenador | `GET .../consents` | Registrado, versão do termo e Coordenador que registrou |
| Coordenador | `GET /studies/:id/participants?status=Ativo` | participação Ativa ligada ao candidato |
| Coordenador | `GET /studies/:id/scheduled-visits` | Realizada, participação e visita prevista certas, `realizedAt` igual ao enviado |

No `GET .../eligibility-assessments`, o campo `status` traz a situação atual do candidato ("Incluído" depois da inclusão), e não o resultado da avaliação. Por isso a avaliação é conferida pela resposta dada a cada critério.

## 16. Arquivos novos criados

| Arquivo | Conteúdo |
|---|---|
| `web/cypress/e2e/s4-qa-02-fluxo-completo.cy.ts` | spec da S4-QA-02 (373 linhas) |
| `docs/releases/release2/sprint04/testes/relatorio-s4-qa-02-e2e-web.md` | este relatório |
| `docs/releases/release2/sprint04/testes/evidencias-s4-qa-02/` | 13 arquivos de log (item 21) |

Nenhum arquivo existente foi modificado. O `git status` mostra só esses itens como novos.

## 17. Testes executados

Todos em 05/12/2026, nesta máquina (Windows 11, Node 24.13.1, Cypress 16.2.0 com Electron 146).

| Horário | Execução | Resultado |
|---|---|---|
| 21:37 | Suíte Cypress completa antes da spec nova (linha de base) | 11 specs, 57 testes: 56 passaram, 1 falhou (rf12-rf13, fuso, item 20.1) |
| 21:41 | rf12-rf13 sozinha, banco em UTC | falhou do mesmo jeito |
| 21:41 | rf12-rf13 sozinha, banco em America/Sao_Paulo | passou |
| 21:45 a 21:48 | spec nova sozinha, três rodadas de ajuste | falharam em asserções da própria spec, corrigidas (item 20.4) |
| 21:49 | spec nova sozinha | passou, 1m22s |
| 21:50 a 21:59 | Suíte completa, rodada 1 | 12 specs, 58 testes: 56 passaram, 2 falharam em `fluxo-acesso-usuarios.cy.ts` (item 20.2) |
| 22:00 e 22:01 | `fluxo-acesso-usuarios.cy.ts` sozinha, duas vezes | 7 de 7 nas duas |
| 22:02 | Suíte completa, rodada 2 | specs 1 a 11 passaram (57 testes); a spec nova travou sem saída e a execução foi interrompida (item 20.3) |
| 22:18 | spec nova sozinha | passou, 2m25s |
| 22:20 a 22:40 | Suíte completa, rodada 3 | 12 specs, 58 testes, todos passaram, 18m33s |
| 22:40 | `npm test` (Vitest) | 46 arquivos, 775 testes, todos passaram, 70,8 s |
| 22:41 | `npm run build` | concluído sem erros |

## 18. Resultados da suíte completa

Última execução (rodada 3), `10-cypress-suite-depois-rodada-3-log.txt`:

| Spec | Testes | Passaram | Falharam | Tempo |
|---|---|---|---|---|
| `fluxo-acesso-usuarios.cy.ts` | 7 | 7 | 0 | 00:42 |
| `fluxo-cadastro-estudo.cy.ts` | 4 | 4 | 0 | 07:34 |
| `fluxo-criterios-visitas.cy.ts` | 3 | 3 | 0 | 06:21 |
| `rf05-criterios.cy.ts` | 5 | 5 | 0 | 00:01 |
| `rf06-visitas.cy.ts` | 5 | 5 | 0 | 00:01 |
| `rf07-estados.cy.ts` | 5 | 5 | 0 | 00:01 |
| `rf08-candidatos.cy.ts` | 6 | 6 | 0 | 00:02 |
| `rf09-elegibilidade.cy.ts` | 6 | 6 | 0 | 00:04 |
| `rf10-consentimento.cy.ts` | 4 | 4 | 0 | 00:02 |
| `rf11-inclusao.cy.ts` | 11 | 11 | 0 | 00:10 |
| `rf12-rf13-agendamento-situacao.cy.ts` | 1 | 1 | 0 | 00:08 |
| `s4-qa-02-fluxo-completo.cy.ts` | 1 | 1 | 0 | 03:22 |
| **Total** | **58** | **58** | **0** | **18:33** |

Comparação com a linha de base: antes eram 57 testes, com 1 falha por causa do fuso; agora são 58, todos passando. A spec nova acrescentou 1 teste e não quebrou nenhum dos antigos. O tempo total subiu bastante (de 3 para 18 minutos) porque as specs de interface antigas ficaram mais lentas nessa rodada. A `fluxo-cadastro-estudo` levou 7m34s (59s na linha de base) e a `fluxo-criterios-visitas`, 6m21s (51s na linha de base). Atribuo isso à carga da máquina, que estava rodando Docker, API, Vite e Cypress ao mesmo tempo, e não à spec nova, que roda por último.

## 19. Resultado do build Web

`npm run build` (`tsc --noEmit && vite build`, Vite 7.3.7): 1644 módulos, `index.html` 0,65 kB, CSS 71,81 kB, JS 498,57 kB (141,50 kB gzip). Sem erros de tipo e sem avisos. A pasta `web/dist/` está no `.gitignore`.

## 20. Falhas e impedimentos

### 20.1 Data de inclusão gravada no fuso do banco (defeito existente, fora da S4-QA-02)

- **Sintoma:** entre 21h e meia-noite (horário de Brasília), o agendamento é recusado no formulário Web com "A data não pode ser anterior à inclusão do participante (06/12/2026)", mesmo para um participante incluído minutos antes. O `cy.wait('@scheduleVisit')` da rf12-rf13 expira porque a requisição nunca chega a ser enviada.
- **Causa:** a inclusão (`INSERT INTO participacoes_estudo` em `candidates.service.ts`) grava `data_inclusao` pelo `DEFAULT CURRENT_DATE` ([011_participacoes_estudo.sql:4](../../../../../backend/migrations/011_participacoes_estudo.sql)), que usa o fuso da sessão do banco. O container PostgreSQL roda em UTC, onde às 21h de Brasília já é o dia seguinte. Já o formulário ([ScheduleVisitForm.tsx:73](../../../../../web/src/visits/ScheduleVisitForm.tsx)) e a API (`participant-visits.service.ts`, no agendamento e na realização) comparam essa data com o dia civil de `America/Sao_Paulo`, como pede o contrato (`contratos-api-rf12-rf18.md`). Nessa faixa de horário, qualquer data não futura fica "antes" da inclusão. Por isso a situação Realizada também não pode ser registrada, já que ela não aceita data futura.
- **Efeito na S4-QA-02:** a linha de base falhou na rf12-rf13 por esse motivo, e a spec nova falharia do mesmo jeito no mesmo horário.
- **O que fiz:** só no banco temporário, `ALTER DATABASE clinicalstudypb_s4qa02 SET timezone TO 'America/Sao_Paulo'` e reinício da API. Com isso, a rf12-rf13 passou sem nenhuma mudança no arquivo. Iniciar o Cypress com `TZ=UTC` não resolveu, porque o Electron no Windows não respeitou a variável. Não alterei migration, serviço nem componente.
- **Na CI:** a falha também acontece. Na primeira versão deste relatório escrevi que não, porque o runner roda em UTC, mas a comparação usa o dia de São Paulo e não o fuso da máquina. O `web-ci` executado depois do push de 05/12, por volta das 23h de Brasília (02h UTC de 06/12), falhou nas duas specs (`rf12-rf13-agendamento-situacao.cy.ts` e `s4-qa-02-fluxo-completo.cy.ts`) com o mesmo erro: `cy.wait()` esperando o agendamento e "No request ever occurred". As outras 56 passaram. Fora da faixa de 00h a 03h UTC, as duas specs devem passar na CI.
- **Recomendação:** registrar como defeito para o responsável pelo backend de participações. A correção provável é gravar a data de inclusão no dia civil de `America/Sao_Paulo`, como o contrato prevê.
- **Evidência:** `01-cypress-suite-antes-log.txt`, `02-rf12-banco-utc-log.txt` e `03-rf12-banco-sao-paulo-log.txt`.

### 20.2 Falha intermitente em `fluxo-acesso-usuarios.cy.ts` (spec existente)

Na rodada 1, CYP-RF03-01 e CYP-RF02-03 ficaram presos em `/login` depois de `cy.visit`/`cy.reload`: a sessão não estava lá, e as asserções esperavam `/403` e `/usuarios`. A mesma spec passou 7 de 7 sozinha duas vezes logo depois, e também passou nas rodadas 2 e 3 da suíte completa. As duas falhas ocorreram na primeira spec da execução, antes de a S4-QA-02 rodar, então a spec nova não pode ter causado isso. Não alterei a spec. Fica registrada como instável, para análise de quem a mantém. Evidência: `05-...-rodada-1-log.txt`, `06-...` e `07-...`.

### 20.3 Travamento da spec nova na rodada 2

Na rodada 2, as specs 1 a 11 passaram, mas a S4-QA-02 ficou mais de 10 minutos sem nenhuma saída. A API e o Vite continuavam respondendo. Interrompi a execução e encerrei os quatro processos do Cypress que tinham sobrado dessa rodada. Logo depois, a spec passou sozinha (2m25s), e na rodada 3 passou dentro da suíte completa (3m22s). Não consegui reproduzir o travamento e o log não mostra erro, só o início da spec. Pela lentidão geral da máquina naquele momento, suspeito do Electron headless no Windows, mas não tenho prova disso. O ponto fica em observação no `web-ci`. Evidência: `08-cypress-suite-depois-rodada-2-interrompida-log.txt`.

### 20.4 Ajustes da própria spec durante o desenvolvimento

As três primeiras execuções da spec nova falharam por suposições erradas minhas, não por defeitos da aplicação:

- o id do Coordenador não está no `localStorage`, então passou a vir do `login()` da API;
- a contagem "1 / 5" não aparece no modal de detalhes, então a asserção passou a usar o aviso de sucesso e a situação "Incluído";
- o botão de fechar o modal é `button[aria-label="Fechar"]`;
- o `GET .../eligibility-assessments` devolve a situação atual do candidato no campo `status`;
- faltava guardar os ids dos critérios para conferir as respostas.

### 20.5 Impedimento resolvido: perfil Participante na tela de usuários

No início, a tela "Novo usuário" não oferecia o perfil Participante, e a etapa 1 não podia ser feita pela interface sem alterar o código de outra pessoa. A task foi pausada. Ela foi retomada depois do merge de `feature/web-sonally` (S3C-W1-01).

## 21. Evidências disponíveis

Pasta `evidencias-s4-qa-02/`. Os logs foram salvos como `-log.txt` porque o `.gitignore` da raiz ignora `*.log`. Antes de copiar, tirei os códigos de cor do terminal, o caminho do diretório pessoal e as credenciais do banco temporário.

| Arquivo | Conteúdo |
|---|---|
| `01-cypress-suite-antes-log.txt` | suíte completa antes da spec nova |
| `02-rf12-banco-utc-log.txt` | rf12-rf13 falhando com o banco em UTC |
| `03-rf12-banco-sao-paulo-log.txt` | rf12-rf13 passando com o banco em America/Sao_Paulo |
| `04-s4-qa-02-isolada-1-log.txt` | spec nova sozinha, 21:49 |
| `05-cypress-suite-depois-rodada-1-log.txt` | suíte completa, rodada 1 (56/58) |
| `06-fluxo-acesso-usuarios-isolada-1-log.txt` e `07-...-isolada-2-log.txt` | `fluxo-acesso-usuarios` sozinha, 7/7 nas duas vezes |
| `08-cypress-suite-depois-rodada-2-interrompida-log.txt` | rodada 2, interrompida no travamento |
| `09-s4-qa-02-isolada-2-log.txt` | spec nova sozinha, 22:18 |
| `10-cypress-suite-depois-rodada-3-log.txt` | suíte completa, rodada 3 (58/58) |
| `11-web-vitest-log.txt` | `npm test` |
| `12-web-build-log.txt` | `npm run build` |
| `13-preservacao-rf12-log.txt` | SHA-256 antes e depois, `git diff` vazio e `git status` |

Os prints que o Cypress gera nas falhas ficaram em `web/cypress/screenshots/`, que está no `.gitignore`. Não foram versionados.

## 22. Critérios de aceite

| Critério | Situação |
|---|---|
| Ambiente com PostgreSQL descartável | Atendido. Container `--rm` sem volume, removido no fim |
| Seed executado antes dos testes | Atendido |
| Migrations aplicadas | Atendido. 18 migrations |
| Web e API inicializam corretamente | Atendido |
| Nova conta Participante criada | Atendido |
| Novo estudo criado | Atendido |
| Critérios cadastrados | Atendido. Um de inclusão e um de exclusão |
| Visita prevista criada | Atendido. Com uma atividade |
| Candidato criado e vinculado à conta | Atendido. `id_usuario` conferido na requisição, na resposta e no GET |
| Avaliação de elegibilidade registrada | Atendido. Elegível |
| Consentimento simulado registrado | Atendido |
| Participante incluído | Atendido |
| Visita agendada | Atendido |
| Execução registrada como Realizada | Atendido |
| Persistência verificada após recarregar | Atendido |
| Persistência verificada por leitura na API | Atendido. 9 consultas GET |
| Novo cenário funciona individualmente | Atendido. Passou às 21:49 e às 22:18 |
| Suíte Cypress completa executada | Atendido. Três rodadas; a última com 58/58 |
| Testes unitários e de componentes executados | Atendido. 775/775 |
| Build Web executado | Atendido |
| Falhas documentadas | Atendido. Item 20 |
| Relatório criado | Atendido |
| `rf12-rf13-agendamento-situacao.cy.ts` inalterado | Atendido. Item 23 |
| Nenhum código dos colegas alterado | Atendido |

Os pontos que ficaram em acompanhamento em 05/12 foram resolvidos assim (detalhes no item 24):

- execução aprovada na CI: o `web-ci` passou na `main` `4140ffc` (run 47920467228);
- defeito de fuso (20.1): corrigido em `67d637a` e verificado às 21h de Brasília;
- vínculo do Coordenador (DF-05): corrigido no backend. A spec já foi ajustada por colegas em `650061d` para vincular o Coordenador ao estudo, e passou.

Observações que não são pendências desta task: a falha intermitente de `fluxo-acesso-usuarios` (20.2) apareceu de novo em 07/12 e é da spec de outra pessoa; o travamento único (20.3) não voltou a acontecer.

## 23. Preservação de `rf12-rf13-agendamento-situacao.cy.ts`

O arquivo não foi aberto para edição, renomeado, movido nem substituído. A spec nova não o importa e não depende dele.

| Momento | SHA-256 |
|---|---|
| Antes da S4-QA-02 (21:19) | `7d93d0793e930db684d96e5ce6f407dedb719005f320e1780152e6c4282a5896` |
| Depois da S4-QA-02 (22:42) | `7d93d0793e930db684d96e5ce6f407dedb719005f320e1780152e6c4282a5896` |

`git diff -- web/cypress/e2e/rf12-rf13-agendamento-situacao.cy.ts` não mostrou nenhuma diferença. O teste falhou na linha de base pelo motivo do item 20.1 e passou nas rodadas 1, 2 e 3 da suíte completa, sem nenhuma mudança no arquivo.

## 24. Reexecução de 07/12/2026

Depois do pull da `main`, da `mobile-integracao` e da `feature/web-sonally`, rodei de novo a suíte web no commit `867f408`. API em `http://localhost:3100` (`node dist/main.js`), Vite em `http://localhost:5174`, PostgreSQL 17 descartável em UTC, migrations 001 a 025 e seed de demonstração.

### 24.1 Mudanças feitas por colegas na spec desta task

A spec foi alterada depois da entrega, sem participação minha:

| Commit | Autor | Mudança |
|---|---|---|
| `7d2278a` | Marcella | Campos de nome e e-mail passam a ser só leitura no cadastro do candidato |
| `67d637a` | Lethycia | Ajustes junto com a conclusão do fluxo de visitas e solicitações |
| `650061d` | Letícia | Vínculo do Coordenador ao estudo (`assignDemoCoordinator`) e datas padronizadas (`visitDateTimeToday`), também na rf12-rf13 |

Não alterei a spec nesta reexecução. Os SHA-256 atuais das duas specs e o histórico estão em `21-sha256-specs-07-12.txt`. O SHA da rf12-rf13 registrado no item 23 vale para 05/12; ela também foi alterada depois por `650061d`.

### 24.2 Resultados

| Horário | Execução | Resultado |
|---|---|---|
| 21:08 a 21:13 | Suíte Cypress completa, rodada 1 | 13 specs, 62 testes: 61 passaram. CYP-RF03-01 em `fluxo-acesso-usuarios` esperou `/403` e ficou em `/login` (item 20.2) |
| entre 21:13 e 21:15 | `fluxo-acesso-usuarios.cy.ts` sozinha, duas vezes | 7/7 nas duas |
| 21:15 a 21:24 | Suíte Cypress completa, rodada 2 | 13 specs, 62/62, 7m48s |
| — | `npm test` (Vitest), rodada 1 | 51 arquivos, 857/858. `src/auth/AuthContext.test.tsx` esperava `/auth/logout` e recebeu `/auth/me`; o arquivo passou 17/17 sozinho duas vezes |
| — | `npm test` (Vitest), rodada 2 | 51 arquivos, 858/858 |
| — | `npm run build` | Sem erros. CSS 73,16 kB, JS 513,02 kB (145,41 kB gzip). O Vite avisa que o pacote JS passou de 500 kB; é um aviso, não um erro |

Rodada 2 por spec:

| Spec | Testes | Tempo |
|---|---|---|
| `fluxo-acesso-usuarios.cy.ts` | 7/7 | 00:34 |
| `fluxo-cadastro-estudo.cy.ts` | 4/4 | 02:02 |
| `fluxo-criterios-visitas.cy.ts` | 4/4 | 02:53 |
| `rf05` a `rf07` | 15/15 | 00:03 |
| `rf08` a `rf11` | 27/27 | 00:15 |
| `rf12-rf13-agendamento-situacao.cy.ts` | 1/1 | 00:07 |
| `s4-qa-02-fluxo-completo.cy.ts` | 1/1 | 01:48 |
| `s4-rf20-rf21.cy.ts` (nova, de outra task) | 3/3 | 00:01 |
| **Total** | **62/62** | **07:48** |

A suíte cresceu de 58 para 62 testes: a `fluxo-criterios-visitas` ganhou um teste e a `s4-rf20-rf21` chegou com três.

### 24.3 Defeito de fuso

As duas rodadas rodaram entre 21h e 21h30 de Brasília com o banco em UTC, a faixa em que a falha aparecia em 05/12. A rf12-rf13 e a spec desta task passaram sem nenhum ajuste no banco. A data de inclusão agora é calculada no fuso `America/Sao_Paulo` (`67d637a`).

### 24.4 CI

O `web-ci` da `main` no commit `4140ffc` (run 47920467228, 07/12) terminou com sucesso, com o job Cypress incluindo esta spec. Consultei pela API pública do GitHub; os logs detalhados exigem login.

### 24.5 Evidências

| Arquivo | Conteúdo |
|---|---|
| `14-cypress-suite-07-12-rodada-1-log.txt` | suíte completa, rodada 1 (61/62) |
| `15-fluxo-acesso-usuarios-07-12-isolada-1-log.txt` e `16-...-isolada-2-log.txt` | spec instável sozinha, 7/7 nas duas vezes |
| `17-cypress-suite-07-12-rodada-2-log.txt` | suíte completa, rodada 2 (62/62) |
| `18-web-vitest-07-12-rodada-1-log.txt` e `19-...-rodada-2-log.txt` | Vitest |
| `20-web-build-07-12-log.txt` | build |
| `21-sha256-specs-07-12.txt` | SHA-256 das duas specs e histórico Git da spec desta task |

Os logs passaram pela mesma limpeza do item 21: sem códigos de cor, sem caminho pessoal e sem credenciais.
