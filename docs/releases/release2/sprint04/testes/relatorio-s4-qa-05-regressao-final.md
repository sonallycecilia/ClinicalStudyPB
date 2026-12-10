# S4-QA-05 — Regressão final e fechamento das evidências

Release 2 · Sprint 4 · responsável: Zeton (QA/DevOps)

| Campo | Valor |
|---|---|
| Projeto | ClinicalStudyPB |
| Task | S4-QA-05 · Executar regressão final e fechar evidências |
| Descrição no plano | "Rodar suítes no candidato integrado, reproduzir decisão web refletida no mobile, reconciliar RF21/RF22 e anexar log, captura e resultado à matriz. Reabrir defeitos bloqueadores." |
| Pai | S4-REL |
| Libera | S4-PO-06, S4-PO-REV e as reviews de cada integrante |
| Branch | `feature/QA-zeton` |
| Candidato testado | `0e2cc4adb25fcbb21db1ed5b924623cb052d3d5e` (todas as branches remotas já integradas; 31 commits à frente de `origin/main`) |
| Commits feitos nesta task | `3425706` (fixture do S4-QA-03), `e9ad45f` (Cypress RF08–RF13) e `14cf9c8` (gatilho do workflow S4-QA-03). Os três mexem só em `web/cypress/` e `.github/`; o código da aplicação em `14cf9c8` é igual ao de `0e2cc4a` (`git diff --name-only 0e2cc4a 14cf9c8`) |
| Data | 09/12/2026, das 20:17 às 22:50 (horário de Brasília) |

## Situação atual (09/12/2026)

| Item | Resultado |
|---|---|
| Backend: lint, build, testes e cobertura | Lint e build sem erro. Rodada 1: 459/461 (dois timeouts com carga paralela); a suíte que falhou passou 28/28 sozinha duas vezes; rodada 2 completa: 39/39 suítes, 461/461 testes. Cobertura de linhas 95,95% (1.445 de 1.506) |
| Mobile: Jest, lint e typecheck | 20/20 suítes, 198/198 testes; lint e typecheck sem erro |
| Web: Vitest e build | 51/51 arquivos, 886/886 testes; build aprovado (aviso de chunk acima de 500 kB) |
| Cypress, 13 specs, 62 testes | Local, Windows: rodada 1 em `0e2cc4a` com 34/62 (28 falhas da suíte desatualizada, DF-07); depois da correção, 61/62 nas rodadas 2 e 3, com a falha intermitente de `fluxo-acesso-usuarios` (DF-08). No GitHub Actions, Linux: suíte completa aprovada no job Cypress do Web CI em `e9ad45f` (run 48444736442) |
| Decisão web refletida no mobile (RF19 e RF20) | Aprovada: confirmação, dois pedidos de reagendamento e um pedido de retirada feitos no app; decisões na web; resultado conferido no banco, na auditoria e de novo no app |
| Cenários de borda pela API (RF19, RF20 e D05) | 9/9 aprovados |
| Conciliação RF21/RF22 | Banco, painel e relatório iguais nas quatro fotografias, para Pesquisador e Coordenador; isolamento 403/401 nas quatro |
| E2E mobile S4-QA-03 no GitHub Actions | Run `48445813535`, todas as etapas com sucesso, Hermes conferido no prebuild. Os artefatos não foram abertos (seção 8) |
| Mobile CI e Web CI em `e9ad45f` | Aprovados (runs `48444736517` e `48444736442`; o Web CI inclui Vitest, build e a suíte Cypress completa) |
| Defeitos bloqueadores | Nenhum. DF-07 corrigido nesta task; DF-08 e DF-09 abertos, sem bloquear a entrega (seção 9) |
| S4-PO-06 (CI no SHA final da `main`) | PENDENTE: o SHA final ainda não existe, e o único workflow que rodou na `main` atual falhou na etapa do emulador (seção 15) |

## 1. Objetivo

Fechar a Sprint 4 com uma regressão no candidato integrado, nas três camadas:

- rodar as suítes automatizadas de backend, web e mobile no mesmo commit;
- mostrar, com dados reais, que uma decisão tomada na web aparece no app (RF19 e RF20);
- conferir que os indicadores de RF21 e o relatório de RF22 batem com uma contagem feita direto no banco;
- registrar log, captura e resultado na [matriz S3C-QA-02](./matriz-requisitos-evidencias-s3c-qa-02.md);
- reabrir o que bloquear a entrega.

O critério vem do [plano da Sprint 4](../planejamento.md), seção 6, linhas RF19, RF20, RF21, RF22, "Regressão S3 · RF12–RF18" e "Qualidade e release".

## 2. Candidato e ambiente

| Item | Valor |
|---|---|
| Sistema | Windows 11 Pro |
| Node | 24.23.0 (local); 24.15.0 no GitHub Actions |
| PostgreSQL | Container `s4qa05-pg` (postgres:17-bookworm), `127.0.0.1:55436`, fuso UTC. Dois bancos: `clinicalstudypb_s4qa05` (massa da integração) e `clinicalstudypb_s4qa05_cy` (Cypress, recriado antes de cada rodada) |
| Banco de desenvolvimento | Não usado. O Compose de dev e o PostgreSQL nativo na 5432 ficaram de fora |
| API da massa | `node dist/main.js` na porta 3105; web (Vite) na 5185 |
| API e web do Cypress | Portas 3106 e 5186 |
| App na integração | Expo Go no emulador `s4qa03-api34` (Android 14, API 34), Metro na 8085, API em `http://10.0.2.2:3105` |
| Navegador da integração | Chrome headless com perfil temporário, controlado por CDP |
| E2E mobile automatizado | GitHub Actions, `ubuntu-latest` (seção 8) |

Senhas, segredo JWT e senha das contas de participante ficaram em arquivos fora do repositório e não aparecem nos logs. As contas e dados são fictícios.

## 3. Suítes automatizadas

### 3.1 Backend, mobile e web

| Suíte | Comando | Resultado | Evidência |
|---|---|---|---|
| Backend lint | `npm run lint` | sem erro | `01-backend-lint-log.txt` |
| Backend build | `npm run build` | sem erro | `02-backend-build-log.txt` |
| Backend testes e cobertura, rodada 1 (20:17) | `npm run test:coverage:all` | 38/39 suítes, 459/461 testes. As duas falhas foram timeouts em `participant-visits.e2e-spec.ts`, com backend, mobile e web rodando em paralelo na máquina | `03-...-rodada-1-log.txt` |
| `participant-visits.e2e-spec.ts` sozinha, duas vezes | `npm test -- --config ./jest-coverage.config.cjs --runInBand <arquivo>` | 28/28 nas duas | `04-...` e `05-...` |
| Backend testes e cobertura, rodada 2 (sem outra carga) | `npm run test:coverage:all` | 39/39 suítes, 461/461 testes | `06-...-rodada-2-log.txt` |
| Cobertura global de linhas | relatório da S4-QA-04 | 95,95% (1.445 de 1.506). O Jest arredonda para 95,94% no resumo | `07-relatorio-cobertura-global-0e2cc4a.md` |
| Scripts de backend | `lib-contas-ambiguas.test.mjs` | 6/6 | `08-backend-scripts-test-log.txt` |
| Mobile Jest | `npx jest` | 20/20 suítes, 198/198 testes | `09-mobile-jest-log.txt` |
| Mobile lint e typecheck | `npm run lint`, `npm run typecheck` | sem erro | `10-...`, `11-...` |
| Web Vitest | `npm test` | 51/51 arquivos, 886/886 testes | `12-web-vitest-log.txt` |
| Web build | `npm run build` | aprovado, com o aviso de chunk acima de 500 kB | `13-web-build-log.txt` |

Sobre o mobile: em 07/12 (`867f408`) eram 22 suítes e 214 testes. O commit `9af9fe0` (S4-MOB-05) apagou três arquivos de teste dos modos de demonstração (`participantStudyDemoApi`, `participantVisitsDemoApi` e `participantWithdrawalDemoApi`), junto com os próprios modos. A queda vem daí.

### 3.2 Cypress

Comando, rodado em `web/`, com banco recriado (schema apagado, migrations, seed de demonstração) e API reiniciada antes da rodada 2:

```
npm run cypress:run -- --browser electron --config baseUrl=http://localhost:5186 --expose apiUrl=http://localhost:3106
```

| Rodada | Código das specs | Resultado | Evidência |
|---|---|---|---|
| 1 (20:54 a 20:58) | `0e2cc4a` | 34/62. Falharam rf08 (5), rf09 (6), rf10 (4), rf11 (11), rf12-rf13 (1) e s4-qa-02 (1) | `14-cypress-suite-rodada-1-antes-da-correcao-log.txt` |
| 2 | specs corrigidas (depois commitadas em `e9ad45f`) | 61/62. Falhou CYP-RF03-01 em `fluxo-acesso-usuarios` | `15-cypress-suite-rodada-2-log.txt` |
| 3 | idem | 61/62. Falhou CYP-RF03-01 de novo | `16-cypress-suite-rodada-3-log.txt` |
| `fluxo-acesso-usuarios` sozinha, duas vezes | idem | 6/7 nas duas: na primeira falhou CYP-RF02-03; na segunda, CYP-RF03-01 e CYP-RF02-03 | `17-...` e `18-...` |

As 28 falhas da rodada 1 têm uma causa só: o commit `b88197b` (Letícia, 09/12 02:46) passou as rotas de RF08 a RF11 para "somente Coordenador vinculado ao estudo" e mudou a resposta de `PUT /studies/:id/coordinators/:userId` para `{ studyId, coordinator: { id, name, email } }`. A suíte ainda usava o token da Pesquisadora e esperava `coordinatorId`. O comportamento do produto está certo; o defeito era da suíte (DF-07). Com autorização, corrigi o helper `web/cypress/support/rf05-rf11.ts` e as specs RF08 a RF13 (`e9ad45f`):

- `assignDemoCoordinator` confere `coordinator.id`;
- `coordinatorFor(studyId)` vincula o Coordenador de demonstração e devolve a sessão dele;
- `createCandidateFixture` cria estudo e critérios como Pesquisadora e devolve o token do Coordenador vinculado;
- RF08-05 passou a conferir 403 para a Pesquisadora dona do estudo e para Coordenador sem vínculo;
- em CT-RF11-09B, depois que o estudo vai para execução, a lista de candidatos fica bloqueada para todos, então o contador passou a ser lido por `GET /studies/:id`.

Nenhum teste foi removido. Depois da correção, RF08 a RF13 e `s4-qa-02-fluxo-completo` passaram nas rodadas 2 e 3.

No GitHub Actions, o job `Cypress E2E with PostgreSQL` do Web CI (run [48444736442](https://github.com/sonallycecilia/ClinicalStudyPB/actions/runs/48444736442), job 148805292475, `e9ad45f`, 10/12 01:01:44 a 01:05:03 UTC) roda `npm run cypress:run -- --browser electron`, sem filtro de spec, e terminou com `success`. Como o `cypress run` sai com erro quando qualquer teste falha, a suíte completa passou ali. A contagem por teste está no log do job, que exige login, e por isso não está registrada aqui.

A falha que sobrou localmente (`fluxo-acesso-usuarios`) é a mesma do [relatório S4-QA-02, item 20.2](./relatorio-s4-qa-02-e2e-web.md#202-falha-intermitente-em-fluxo-acesso-usuarioscyts-spec-existente), vista em 06/12 e 07/12. Nesta rodada ela apareceu em todas as execuções, e a análise está no DF-08 (seção 9).

## 4. Massa de dados

Criada só pela API, com o script `scripts/massa-s4-qa-05.mjs`, sufixo `r9pat`. Os IDs estão em `19-massa-ids.json`.

| Estudo | Código | Conteúdo |
|---|---|---|
| A | EST-004 | 12 candidatos: 8 incluídos (P1 a P8) e 4 inelegíveis (I1 a I4). Visitas: P1 com X (Consulta inicial, 14/12) e Y (Retorno, 17/12); P3 a P6 Realizada; P7 Cancelada; P8 Agendada no passado. P8 retirado pelo Coordenador (RF16) |
| B | EST-005 | Vazio, para o caso sem participantes |
| C | EST-006 | Contador de vinculados em 9 e nenhuma participação, para conferir a vaga calculada |

Contas de isolamento: `coord2` (Coordenador sem vínculo com A, B e C) e `pesq2` (Pesquisador de outro estudo).

Uma correção na montagem: na primeira tentativa, o contador do estudo A estava em 8 antes das inclusões, e a inclusão devolveu `STUDY_FULL` (a ocupação é o maior valor entre contador e participações). O banco foi recriado e o contador de A passou a começar em 0.

## 5. Decisão web refletida no mobile (RF19 e RF20)

Executado à mão no emulador (app) e no Chrome headless (web), contra a API 3105. Horários de Brasília.

| Hora | Camada | Ação | Resultado | Captura |
|---|---|---|---|---|
| 20:40 | App, P1 | Login; termo pendente aceito às 20:40:54 | Estudo liberado sem pedir dados complementares | m01, m02 |
| 20:41:50 | App, P1 | Confirmar presença em X com toque duplo | Uma confirmação só | m03, m04 |
| 20:43:48 | App, P1 | Pedir reagendamento de X para 21/12, com toque duplo | Um pedido Pendente; X continua em 14/12 | m05, m06 |
| 20:45:05 | App, P1 | Pedir reagendamento de Y para 28/12 | Pedido Pendente | m07, m08 |
| 20:47:05 | App, P2 | Pedir retirada sem motivo, com toque duplo | Um pedido; participação continua Ativo | m09, m10, m11 |
| 20:48:12 | Web, Rafael (Coordenador) | Aceitar o pedido de X | Aceito | w02, w03 |
| 20:48:17 | Web, Rafael | Recusar o pedido de Y | Recusado | w03 |
| 20:48:24 | Web, Rafael | Efetivar a retirada de P2 | Efetivada | w03 |

Conferido no banco depois das decisões:

- X passou para 21/12, e a confirmação antiga ficou Cancelada;
- Y continuou em 17/12, com o pedido Recusado;
- P2 ficou com a participação Retirado e motivo "Retirada voluntária solicitada pelo participante"; o candidato continuou Incluído (D06);
- a auditoria tem autor e entidade em cada mudança: DECIDIR_REAGENDAMENTO, EFETIVAR_RETIRADA e ALTERAR_SITUACAO.

Conferido de novo no app:

- P2 viu "Retirada efetivada" e, depois de um novo login, "Participação: Retirado" (m12, m13);
- P1, visita X: "Reagendamento aprovado", data vigente 21/12, pedindo nova confirmação (m14, m15);
- P1, visita Y: "Reagendamento recusado", data vigente 17/12 (m16).

Problema visto no app (DF-09): a visita sem confirmação mostra o texto "Funcionalidade em desenvolvimento" (m07). O texto vem de `mobile/src/screens/VisitDetailsScreen.tsx:61` e ficou do commit `11385b5`, de quando a confirmação ainda não estava integrada.

## 6. Cenários de borda pela API

Script `scripts/cenarios-api.mjs`, sobre a mesma massa, depois das ações da seção 5. Resultado completo em `24-cenarios-api-rf19-rf20.json`.

| ID | Cenário | Esperado | Observado |
|---|---|---|---|
| RF19-01b | Confirmar duas vezes pela API | 200 e o mesmo `confirmedAt` | 200/200, mesmo instante |
| RF19-04 | Recusar troca de visita já confirmada | data mantida e confirmação preservada | pedido 201, decisão 200, data 2026-12-17, `attendanceConfirmed=true` |
| RF19-02b | Reenvio idêntico e reenvio diferente com pedido pendente | 201, 200 com o mesmo pedido, 409 | 201, 200 (mesmo pedido), 409 |
| RF19-05 | Outro participante na visita de P1; Coordenador sem vínculo e Pesquisadora tentando decidir | 403/404 e pedido ainda Pendente | P3 confirmar 404, P3 pedir 404, Coordenador sem vínculo 403, Pesquisadora 403; pedido Pendente |
| RF19-06 | Aceitar duas vezes e tentar recusar | 200, 200, 409; uma troca de data e um evento | 200, 200, 409; data 2026-12-21 → 2027-01-08; 1 evento |
| RF20-02 | Repetir o pedido de retirada e mandar motivo diferente | 201, 200 com o mesmo pedido, 409; participação Ativo | 201, 200 (mesmo pedido), 409; participação Ativo |
| RF20-03 | Outro participante, Coordenador sem vínculo e Pesquisadora na retirada de P5 | 403/404, sem expor dados, pedido pendente | P3 pedir 404; Coordenador sem vínculo 403 ao listar e ao efetivar; Pesquisadora 403 ao efetivar; pedido pendente |
| RF20-04 | Efetivar duas vezes e consultar o app | 200 e 200 com o mesmo `completedAt`; um evento de efetivação e um de situação; app com Retirado | 200, 200, mesmo `completedAt`; 1 evento de efetivação e 1 de situação; app com Retirado e Efetivada |
| D05 | Edição descritiva de visita prevista com agendamento | 200 e nenhum evento novo de auditoria | 200; eventos 45 → 45 |

RF20-05 (falha no meio do processamento não deixa pedido órfão) não foi forçado aqui. Ele é coberto pelo teste "4137 protege pedidos e relatórios contra IDs de outro estudo" em `backend/test/participant-self-service.e2e-spec.ts`, que força a constraint `teste_4137_processamento`, e esse teste passou nas rodadas da seção 3.1.

## 7. Conciliação RF21 e RF22

O script `scripts/conciliar-rf21-rf22.mjs` conta direto no banco e compara com `GET .../dashboard` (RF21) e `GET .../report` (RF22), logado como Pesquisadora (Marina) e como Coordenador (Rafael). Também confere que `coord2` e `pesq2` recebem 403 e que sem sessão a resposta é 401, sem vazar dados.

| Fotografia | Hora (Brasília) | Estudo A | Resultado |
|---|---|---|---|
| 1, antes de RF19/RF20 | 20:25 | 12 candidatos, 8 incluídos, 2 vagas, 4 visitas realizadas, 3 pendentes, retirada 12,5% (7 Ativo, 1 Retirado) | banco = painel = relatório; isolamento ok |
| 2, pedidos pendentes | — | igual à 1 (pedidos não mudam participação) | idem |
| 3, depois das decisões na web | 20:51 | 12 / 8 / 2 / 4 / 3 / 25,0% (6 Ativo, 2 Retirado). Recrutamento: Incluído 8, Inelegível 4. Visitas: Agendada 3, Cancelada 1, Realizada 4 | idem |
| 4, depois dos cenários da API | 20:53 | retirada 37,5% (5 Ativo, 3 Retirado) | idem |

Estudo B (vazio): 10 vagas e taxa de retirada nula nas quatro. Estudo C: 1 vaga, porque o contador (9) prevalece sobre as participações (0).

A fotografia 3 bate com o exemplo do contrato, com uma diferença: o contrato tem 5 Ativo e 1 Concluído, e aqui ficaram 6 Ativo. Não existe rota na API para levar uma participação a Concluído, então a massa não tem como reproduzir esse estado.

Na interface web:

- painel do Coordenador igual à contagem (w01 antes, w04 depois);
- relatório do estudo A na tela (w05) e na impressão em PDF (w06), com o código e o título do estudo e os mesmos totais;
- relatório do estudo B vazio com "Sem participantes incluídos" (w07) e em PDF (w08);
- a Pesquisadora vê os mesmos números do estudo A (w09) e o estudo C (w10);
- Coordenador sem vínculo, abrindo a URL do estudo A: "Nenhum estudo disponível" (w11).

Observação de layout, sem efeito nos números: a impressão leva uma faixa cinza da barra lateral (w06 e w08).

Arquivos: `20-conciliacao-1-antes.json` a `23-conciliacao-4-final.json`, todos com `"ok": true`.

## 8. E2E mobile automatizado (S4-QA-03 no GitHub Actions)

O E2E mobile é da S4-QA-03. Ele entra aqui porque a regressão final precisa dele no candidato, mas o escopo dele é outro: login, estudos, termo, aceite, visitas e reabertura com sessão restaurada. RF19 e RF20 no app foram validados à mão (seção 5), não por esse E2E.

### 8.1 Por que rodou no GitHub e não localmente

O build local do APK release parou em `:app:createBundleReleaseJsAndAssets`: a política Device Guard do Windows bloqueou `hermesc.exe`, o compilador do Hermes instalado pelo `npm ci`. O bundle JavaScript tinha sido gerado (1.242 módulos). Não contornei a política e não desliguei o Hermes. O E2E rodou no GitHub Actions, em Linux.

O workflow `s4-qa-03-mobile-e2e.yml` existia só na `feature/QA-zeton` e reagia a push e PR na `main`. Sem PR aberto, ele nunca tinha rodado, e o GitHub não o listava. O `workflow_dispatch` só aparece na interface quando o arquivo está na branch padrão. O commit `14cf9c8` acrescentou `feature/QA-zeton` ao gatilho de push (o filtro de paths continua) e uma verificação que falha se `hermesEnabled=true` não estiver em `android/gradle.properties`.

O commit `3425706` corrigiu a massa do S4-QA-03 pelo mesmo motivo do DF-07: desde `b88197b`, o Administrador precisa vincular o Coordenador ao estudo antes do cadastro do candidato.

### 8.2 Execução

| Campo | Valor |
|---|---|
| Run | [48445813535](https://github.com/sonallycecilia/ClinicalStudyPB/actions/runs/48445813535) |
| Job | `E2E Mobile (Maestro, API e PostgreSQL)`, id 148809009162, `ubuntu-latest` |
| Evento | `push` em `feature/QA-zeton` |
| Commit | `14cf9c86276d3157c7b910d1a7abd414e15431be` |
| Horário | 10/12, 01:08:08 a 01:28:54 UTC (09/12, 22:08 a 22:28 em Brasília) |
| Resultado do run | `completed` / `success` |
| Ferramentas | Node 24.15.0, Java 17 (Temurin), Maestro 2.13.0 com SHA-256 conferido, emulador API 34 `google_apis` x86_64, perfil `pixel_6` |

Resultado por etapa, lido pela API pública do GitHub:

| Etapa | Resultado | Duração |
|---|---|---|
| Backend: dependências, migrations, seed e build | success | 12 s |
| Backend: iniciar a API (espera 401 em `/auth/me`) | success | 2 s |
| Massa pela API e pré-condições | success | 1 s |
| Mobile: dependências e prebuild (inclui a verificação de Hermes) | success | 27 s |
| Mobile: build do APK release x86_64 (inclui a verificação da URL da API no bundle) | success | 12 min 3 s |
| Maestro CLI | success | 8 s |
| Emulador Android e fluxos Maestro | success | 7 min 23 s |
| Publicar evidências e APK | success | 3 s |

O que o sucesso das etapas garante, pela leitura dos scripts do repositório:

- Hermes: a etapa de prebuild roda com `bash -e` e termina com `grep -qx 'hermesEnabled=true' android/gradle.properties`. Se o Hermes estivesse desligado, a etapa falharia.
- Fluxos Maestro: `s4-qa-03-android-e2e.sh` só sai com código 0 quando as dez etapas internas ficam APROVADO (credenciais da massa, instalação do APK, fluxo 1 de login e aceite, banco depois do aceite, visitas depois do aceite, encerramento do processo, fluxo 2 de reabertura, visitas depois da reabertura, banco e API depois da reabertura, logcat sem crash). Qualquer outro resultado, inclusive NÃO EXECUTADO, faz o script sair com 1, e a etapa do emulador falharia.

Anotações do run: dois avisos de manutenção, sem efeito no resultado. As actions `checkout@v4`, `setup-java@v4`, `setup-node@v4` e `upload-artifact@v4` ainda declaram Node 20, e `setup-java@v4` está obsoleta em favor da v5.

### 8.3 Artefatos

| Nome | Tamanho | Expira | Conteúdo esperado, pelo workflow |
|---|---|---|---|
| `s4-qa-03-evidencias-48445813535-1` | 2.386.925 bytes | 24/12/2026 01:28 UTC | `e2e-resultado.txt`, logs do Maestro e do Gradle, conferências de banco e API, logcat, capturas, `prebuild.txt` com a linha do Hermes, `apk-sha256.txt`, `apk-api-url.txt` |
| `s4-qa-03-apk-48445813535-1` | 14.327.290 bytes | 24/12/2026 01:28 UTC | APK release x86_64 testado |

Limitação: os dois artefatos não foram baixados nem abertos. O download exige login no GitHub, e não usei credenciais. O resultado de cada fluxo e o número de passos Maestro aprovados não estão neste relatório, porque só aparecem dentro de `e2e-resultado.txt`. O que está acima vem do estado das etapas e da leitura dos scripts. Para fechar este ponto, é preciso baixar o ZIP de evidências pela página do run antes de 24/12 e anexar o `e2e-resultado.txt` a esta pasta.

### 8.4 Outras execuções no GitHub Actions

| Run | Workflow | Commit | Evento | Resultado |
|---|---|---|---|---|
| [48444736517](https://github.com/sonallycecilia/ClinicalStudyPB/actions/runs/48444736517) | Mobile CI | `e9ad45f` | push | success |
| [48444736442](https://github.com/sonallycecilia/ClinicalStudyPB/actions/runs/48444736442) | Web CI (Vitest, build e suíte Cypress completa) | `e9ad45f` | push | success |

O Backend CI não roda em push nesta branch: o gatilho de push só aceita `main`, `test/**` e `feat/banco-de-dados`. O backend foi validado localmente (seção 3.1).

## 9. Defeitos e observações

| ID | Descrição | Severidade | Situação | Responsável |
|---|---|---|---|---|
| DF-07 | Suíte Cypress RF08–RF13 e massa do S4-QA-03 desatualizadas depois de `b88197b`: usavam o token da Pesquisadora e esperavam `coordinatorId` na resposta do vínculo. 28 falhas no Cypress | Alta para a regressão, sem efeito no produto | CORRIGIDO em `3425706` e `e9ad45f`, com autorização. Verificado nas rodadas 2 e 3 do Cypress e no run 48445813535 | Zeton |
| DF-08 | Sessão da web some quando a página recarrega logo depois do login. Em `web/src/auth/AuthContext.tsx`, `validate()` chama `/auth/me`; se a navegação aborta essa chamada, o `catch` trata o erro de rede como sessão inválida e `clearSession()` apaga o token do `localStorage`. Indícios: na CYP-RF02-03 a chave existia na linha 172 da spec e sumiu depois do `cy.reload()`; o Chrome headless não reproduziu (ele não roda o handler ao descarregar a página), o iframe do Cypress sim. A mesma função roda em todo evento `focus` da janela | Baixa: o usuário volta para o login e entra de novo | ABERTO. Não alterei o código. Sugestão: limpar a sessão só quando `/auth/me` responder 401 ou 403, e não em erro de rede ou cancelamento | Autor do arquivo (`170a4da`, Zeton) |
| DF-09 | Texto "Funcionalidade em desenvolvimento" aparece em visita sem confirmação, embora a confirmação já esteja integrada. `mobile/src/screens/VisitDetailsScreen.tsx:61`, sobra de `11385b5` | Baixa | ABERTO. Não alterei o código | Laryssa (mobile) |
| P-02 | `workflow_dispatch` do S4-QA-03 não aparece na interface do GitHub enquanto o workflow não estiver na `main` | Processo | PENDENTE. Resolve-se quando a `feature/QA-zeton` for integrada à `main` por PR. Não abri PR | Zeton e Letícia (integração) |

Observações, sem defeito aberto:

| ID | Observação |
|---|---|
| OB-01 | Com carga alta na máquina, o pool do PostgreSQL da API (`max: 10`, `connectionTimeoutMillis: 5000` em `database.service.ts`) deu "Connection terminated due to connection timeout" uma vez, às 20:31:44. A mesma mensagem apareceu em 07/12. Não se repetiu sem carga |
| OB-02 | Os dois timeouts do backend na rodada 1 só aconteceram com as três suítes rodando ao mesmo tempo |
| OB-03 | Depois do timeout do pool, o Wi-Fi do emulador ficou instável e o login no app falhava. Desliguei o Wi-Fi do emulador (dados móveis ligados) e reiniciei o Expo Go; o login passou às 20:40:24. O Wi-Fi foi religado no fim (seção 12) |
| OB-04 | O build local do APK depende de liberar `hermesc.exe` no Device Guard desta máquina. Na CI, em Linux, não há bloqueio |
| OB-05 | Avisos de manutenção das actions do GitHub (seção 8.2) |

Nenhum defeito bloqueador foi encontrado. DF-08 e DF-09 não impedem nenhum fluxo de RF12 a RF22: no DF-08 o usuário entra de novo, e no DF-09 a confirmação funciona apesar do texto.

## 10. Critérios do plano

| Critério (plano, seção 6) | Resultado | Onde |
|---|---|---|
| Rodar suítes no candidato integrado | ATENDIDO: backend, mobile, web e Cypress em `0e2cc4a`. Cypress local com 61/62 depois do DF-07 (falha intermitente do DF-08); suíte completa aprovada no Web CI | Seções 3 e 8.4 |
| Reproduzir decisão web refletida no mobile | ATENDIDO para reagendamento aceito, reagendamento recusado e retirada efetivada | Seção 5 |
| RF19: confirmar persiste; pedido chega ao Coordenador; visita só muda depois da aprovação | ATENDIDO | Seções 5 e 6 |
| RF20: pedido pendente na web; processamento atualiza participação e app; recrutamento preservado; reenvio não duplica | ATENDIDO | Seções 5 e 6 |
| RF21: só estudos autorizados; seis indicadores iguais a uma contagem conhecida, inclusive estudo vazio | ATENDIDO | Seção 7 |
| RF22: resumo, detalhe e impressão com o estudo e os totais corretos | ATENDIDO | Seção 7 |
| Regressão S3, RF12 a RF18 | ATENDIDO nas suítes automatizadas (backend 461/461, Cypress rf12-rf13, Vitest, Jest mobile) e na massa (agendamento, realização, cancelamento e retirada pela API; estudos e visitas no app). RF14 e RF15 só pelas suítes de backend e de componentes, sem passo manual | Seções 3, 4 e 5 |
| Anexar log, captura e resultado à matriz | ATENDIDO: evidências em `evidencias-s4-qa-05/` e matriz atualizada (seção 16 da matriz) | Seção 11 |
| Reabrir defeitos bloqueadores | Nenhum bloqueador. DF-08 e DF-09 registrados como abertos | Seção 9 |
| Qualidade e release: CI aprovada, dois E2E automatizados, cobertura ≥ 80%, três camadas no SHA entregue | PARCIAL: Mobile CI, Web CI e S4-QA-03 aprovados na branch; Backend CI não roda em push nesta branch (validado localmente); Cypress e Maestro aprovados; cobertura 95,95%. O SHA entregue será o da `main` depois da integração (S4-PO-06), e a CI precisa ser conferida nele | Seções 3 e 8 |

## 11. Evidências

Pasta [evidencias-s4-qa-05/](./evidencias-s4-qa-05/). Antes de copiar, troquei caminhos pessoais por `<pasta-temporaria>` e `<home>`, tirei códigos de cor dos logs e troquei a senha das contas de demonstração nos scripts por `process.env.DEMO_PASSWORD`. Conferi que nenhuma cópia tem senha, token JWT ou URL de banco com senha.

| Arquivo | Conteúdo |
|---|---|
| `01` a `08` | Backend: lint, build, duas rodadas da suíte completa, `participant-visits` sozinha duas vezes, relatório de cobertura e testes dos scripts |
| `09` a `11` | Mobile: Jest, lint e typecheck |
| `12` e `13` | Web: Vitest e build |
| `14` a `18` | Cypress: rodada 1 antes da correção, rodadas 2 e 3, `fluxo-acesso-usuarios` sozinha duas vezes |
| `19-massa-ids.json` | IDs da massa da integração (sem senhas) |
| `20` a `23` | Conciliação RF21/RF22 nas quatro fotografias |
| `24-cenarios-api-rf19-rf20.json` | Nove cenários de borda |
| `25-massa-s4-qa-03-local-log.txt` | Teste local da fixture corrigida do S4-QA-03 contra a API 3106 |
| `capturas/m01` a `m16` | App (P1 e P2), antes e depois das decisões |
| `capturas/w01` a `w11` | Web: painel, pedidos, relatórios A e B (com PDF) e isolamento |
| `scripts/` | `massa-s4-qa-05.mjs`, `conciliar-rf21-rf22.mjs` e `cenarios-api.mjs`, para refazer a rodada |

Os artefatos do run 48445813535 ficam no GitHub até 24/12/2026 e não estão nesta pasta (seção 8.3).

## 12. Limpeza do ambiente

Antes de encerrar cada recurso, conferi PID, linha de comando e processo pai, e só mexi no que esta task iniciou.

| Recurso | Identificação | Ação | Estado conferido depois |
|---|---|---|---|
| API da massa | porta 3105, `node dist/main.js` | tarefa de fundo encerrada | porta livre |
| API do Cypress | porta 3106, `node dist/main.js` | tarefa de fundo encerrada | porta livre |
| Web da massa | porta 5185, `vite --port 5185` em `web/` | o processo sobreviveu ao shell; `taskkill` normal recusado; encerrado à força (PID 18460) | porta livre; processo filho terminou junto |
| Web do Cypress | porta 5186, `vite --port 5186` em `web/` | idem (PID 16392) | porta livre; processo filho terminou junto |
| Metro | porta 8085, `expo start --port 8085` | encerrado antes do build do APK (PID 1532, órfão do shell) | porta livre |
| Chrome headless | porta 9333, perfil temporário `s4qa05/chrome-perfil` | fechado por CDP (`Browser.close`) | nenhum processo com esse perfil; os outros 19 processos do Chrome não foram tocados |
| Emulador `s4qa03-api34` | `emulator-5554`, iniciado às 20:25 com `-no-snapshot-save` | servidor adb travado (PID 17840, iniciado às 20:25) encerrado e reiniciado; Wi-Fi religado (`wifi_on` 0 → 1); `adb reverse` da 8085 removido; `adb emu kill` | nenhum processo `emulator` ou `qemu` |
| PostgreSQL `s4qa05-pg` | criado às 20:17, fora do Compose, `restart=no`, sem `autoremove`, volume anônimo, só os bancos `clinicalstudypb_s4qa05` e `clinicalstudypb_s4qa05_cy`, 0 conexões | `docker stop` | `Exited (0)`; container e volume preservados |

Ficou de pé, de propósito: o container parado e o volume, com os dois bancos, para auditoria. O diretório `C:\b` (cópia do mobile para o build local) também ficou.

## 13. Pendências

Só a S4-PO-06 (item 5) é condição do aceite formal pelo plano. DF-08, DF-09 e P-02 não impedem nenhum critério de RF12 a RF22, mas continuam abertos.

1. Baixar o ZIP `s4-qa-03-evidencias-48445813535-1` antes de 24/12/2026 e anexar o `e2e-resultado.txt` (seção 8.3).
2. DF-08: corrigir o tratamento de erro de rede em `AuthContext.tsx` e rodar `fluxo-acesso-usuarios` de novo.
3. DF-09: tirar o texto residual de `VisitDetailsScreen.tsx:61`.
4. P-02: integrar o workflow S4-QA-03 à `main` por PR, para o disparo manual aparecer na interface.
5. S4-PO-06: PENDENTE. Na integração à `main`, conferir Backend CI, Web CI, Mobile CI, S4-QA-01 e S4-QA-03 no SHA final. É obrigatória para o aceite formal: o critério "Qualidade e release" do plano pede CI aprovada no SHA entregue. Situação detalhada na seção 15.
6. Opcional: subir `actions/setup-java` para v5 e acompanhar a troca das actions para Node 24.

## 14. Arquivos da task

| Arquivo | Mudança | Commit |
|---|---|---|
| `.github/scripts/s4-qa-03-fixture.mjs` | vínculo do Coordenador ao estudo antes do candidato | `3425706` |
| `web/cypress/support/rf05-rf11.ts` e specs `rf08` a `rf12-rf13` | ações de candidato com o Coordenador vinculado | `e9ad45f` |
| `.github/workflows/s4-qa-03-mobile-e2e.yml` | push na `feature/QA-zeton` e verificação do Hermes | `14cf9c8` |
| este relatório, `evidencias-s4-qa-05/` e a [matriz S3C-QA-02](./matriz-requisitos-evidencias-s3c-qa-02.md) | novos e atualizado | ainda sem commit |

Nenhum código de produção foi alterado. Não houve merge, PR nem push para a `main`.

## 15. Situação da S4-PO-06 (consultada em 09/12/2026)

Consulta feita só pela API pública do GitHub e pelo `git fetch`, sem disparar nenhum workflow. Os logs das etapas exigem login e não foram lidos.

**Classificação: PENDENTE.** O aceite formal depende dos cinco workflows (Backend CI, Web CI, Mobile CI, S4-QA-01 e S4-QA-03) aprovados no SHA final da `main`.

### 15.1 Estado das branches

| Branch | SHA | Situação |
|---|---|---|
| `main` | `c75f62151e90b724a7f006031723664a7f1974fe` | Merge do PR #55 (`docs/sprint-4-PO`), 09/12 01:13 |
| `feature/QA-zeton` | `e347c1d` | 26 commits à frente da `main`; a `main` não tem nenhum commit que falte na branch |

O SHA final de integração ainda não existe. Ele será o commit da `main` depois que a `feature/QA-zeton` for integrada por PR, e a S4-PO-06 só pode ser fechada nele.

### 15.2 CI na `main` atual (`c75f621`)

| Workflow | Resultado |
|---|---|
| S4-QA-01 Pipeline e emulador ([run 48226891084](https://github.com/sonallycecilia/ClinicalStudyPB/actions/runs/48226891084)) | `failure`. Os jobs de build Android e de banco passaram. Falhou o job `Emulador Android e smoke test`, na etapa `Start emulator and run smoke test`; o job de resultado falhou em seguida porque um job obrigatório não passou |
| Backend CI, Web CI e Mobile CI | Não rodaram. O PR #55 só mexeu em documentação, e os filtros de caminhos desses workflows não incluem esses arquivos |
| S4-QA-03 E2E Mobile | Não existe na `main` (P-02) |

A causa exata da falha não foi inspecionada, porque o log da etapa exige login. Por isso ela não está registrada como defeito funcional. O que se sabe:

- o PR #55 (`eefbf38`) passou no S4-QA-01 às 04:13:20 UTC, e o push do merge na `main` falhou às 04:13:55 UTC;
- `git diff eefbf38 c75f621` não mostra diferença em `mobile/`, `.github/`, `.maestro/`, `backend/src/` nem `backend/migrations/`.

### 15.3 Histórico da etapa do emulador

Nas 12 execuções mais recentes do S4-QA-01, quatro falharam nessa mesma etapa, e em todas houve aprovação em código igual ou próximo, pouco antes ou pouco depois:

| Run | Evento | SHA | Etapa com falha |
|---|---|---|---|
| 47872967783 | push na `main` | `22d0e32` | `Start emulator and run smoke test` |
| 48202491835 | push na `main` | `3eff316` | idem |
| 48226891084 | push na `main` | `c75f621` | idem |
| 48364118554 | PR de `feature/web-sonally` | `01347d2` | idem |

Uma quinta falha (run 47945162389, `93e93f5`) foi em outro job, no envio da evidência do banco. O padrão indica instabilidade na subida do emulador ou no smoke test, mas isso só se confirma lendo os logs.

### 15.4 Evidências de CI já disponíveis

São de outros commits, e não substituem a verificação no SHA final:

| SHA | Workflow | Resultado |
|---|---|---|
| `14cf9c8` (`feature/QA-zeton`) | S4-QA-03 E2E Mobile, run 48445813535 | success |
| `e9ad45f` (`feature/QA-zeton`) | Web CI (Vitest, build e Cypress completo), run 48444736442 | success |
| `e9ad45f` (`feature/QA-zeton`) | Mobile CI, run 48444736517 | success |
| `b88197b` (PR) | S4-QA-01, run 48241216603 | success |
| `4140ffc` (`main`, 07/12) | Backend CI, Web CI e S4-QA-01 (run 47920467338) | success |
| `e347c1d` (HEAD da branch) | nenhum: commit só de documentação, fora dos filtros | — |

Backend CI e S4-QA-01 não têm execução no conteúdo atual da `feature/QA-zeton`.

### 15.5 Condições para fechar a S4-PO-06

1. Integrar a `feature/QA-zeton` à `main` por PR, com autorização. O PR dispara os workflows no resultado do merge.
2. Se o S4-QA-01 falhar de novo na etapa do emulador, ler o log da etapa com login, registrar a causa e usar "Re-run failed jobs", guardando as duas tentativas.
3. Depois do merge, conferir os cinco workflows no SHA final da `main` e registrar os IDs dos runs e o resultado de cada um.
4. Se o S4-QA-03 não rodar no push da `main` por causa do filtro de caminhos, dispará-lo pela interface, que passa a mostrar o `workflow_dispatch` depois do merge (P-02).
