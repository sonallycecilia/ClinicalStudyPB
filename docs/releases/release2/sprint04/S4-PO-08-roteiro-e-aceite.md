# S4-PO-08 · Roteiro de demonstração e aceite da Release 2

**Versão de referência:** `181fa5faa37d9d39cf7a56edf94fe947ce894457` (`origin/main`, inclui o PR #61). A integração da S4-PO-04 aprovou RF21 e RF22 na Web e verificou os fluxos de RF19 e RF20 pela API com decisão na Web. O aceite desses dois requisitos no app segue pendente.

**Execução S4-PO-08:** 10/12/2026, SHA `11fb6a3cfe64318950dec53cbf9a157442b9aacd` (`fix/s4-po-04-integracao-mobile`). Os resultados anteriores da S4-PO-04 (SHA de referência `181fa5f`) e da S4-QA-05 (`0e2cc4a`) não foram reutilizados, pois não correspondem ao SHA desta execução. Os cenários abaixo foram reexecutados e têm evidências próprias.

## Preparação

| Estudo fictício | Massa esperada | Perfis |
| --- | --- | --- |
| **Estudo A · Acompanhamento** | Limite 10, 4 candidatos, 3 incluídos ativos, 1 visita realizada e 2 visitas futuras agendadas. Reserve duas visitas para os cenários de aceite e recusa de reagendamento. Reserve uma participação ativa sem visita agendada para RF20. | Coordenador A vinculado e participantes de teste. |
| **Estudo B · Estudo sem participantes** | Limite 10, zero candidatos, zero inclusões e zero visitas. | Coordenador B vinculado. Coordenador A sem vínculo com este estudo. |

Use dados fictícios em ambiente de teste. Para preparar as visitas, use a massa de `npm run seed:qa:rf12-rf15` como ponto de partida e confira os números antes de demonstrar. Use datas futuras relativas ao dia de execução. Configure o app Android com `EXPO_PUBLIC_API_URL=http://10.0.2.2:<porta-publicada-do-backend>` e confirme o login e o carregamento dos estudos. Os nomes e a composição dos estudos acima são propostas para o roteiro.

## Roteiro da demonstração

| Passo | Ação | Critério e resultado esperado | Evidência a guardar |
| --- | --- | --- | --- |
| 1 · RF19 | No app, confirme duas vezes a presença em uma visita futura do Estudo A. | **RF19-01** · A visita segue agendada. O segundo envio preserva a confirmação original. | Tela do app e, para o instante da confirmação, resposta da consulta. |
| 2 · RF19 | Solicite reagendamento com motivo e data sugerida. Na Web, o Coordenador A aceita. Volte à tela do app sem reiniciar. | **RF19-02 e RF19-03** · Enquanto pendente, o pedido conserva a data vigente. Após o aceite, a mesma visita mostra a nova data e o estado `Aceita`. A nova data exige confirmação. | Gravação curta do envio no app, da decisão na Web e da volta ao app. |
| 3 · RF19 | Em outra visita previamente confirmada, envie um pedido e recuse pela Web. Volte ao app. | **RF19-04** · O pedido fica `Recusada`. A data e a confirmação anteriores são preservadas. | Tela do app após a decisão. |
| 4 · RF20 | Com a participação sem visita agendada, solicite a retirada pelo app. Confira o status pendente e efetive pela Web como Coordenador A. Volte ao app. | **RF20-01** · Antes da efetivação, a participação continua ativa. Depois, o app reflete a retirada efetivada. A API registra participação `Retirado` e pedido `Efetivada`. O candidato permanece `Incluído` no histórico. | Gravação do antes e depois no app e registro da efetivação na Web. |
| 5 · RF21 | Abra o painel do Estudo A após efetivar a retirada. | **Totais e taxa** · 4 candidatos, 3 incluídos, 7 vagas, 1 visita realizada, 2 pendentes e 33,3% de retirada (1 ÷ 3). Antes da efetivação, com todos ativos, a taxa é 0,0%. | Captura do painel com o estudo identificado. |
| 6 · RF22 | Abra o relatório do Estudo A e use **Imprimir / salvar como PDF**. | **Consistência e impressão** · Resumo igual ao painel. Grupos de recrutamento somam 4, com 3 incluídos. Detalhamento de visitas mostra 1 realizada e 2 agendadas. A prévia de impressão mantém os dados do estudo. | Captura da prévia ou PDF de teste. |
| 7 · RF21/RF22 | Entre como Coordenador B e abra painel e relatório do Estudo B. | **Estudo vazio** · 10 vagas, quatro contadores zerados e taxa sem valor, com a mensagem “Sem participantes incluídos” no painel. Relatório consultável e imprimível sem registros. | Capturas do painel e da prévia de impressão. |
| 8 · RF21/RF22 | Como Coordenador A, tente consultar o painel e o relatório do Estudo B. | **Acesso por estudo** · A consulta é negada com `403` e os dados do Estudo B não são exibidos. | Captura do bloqueio e status HTTP. |

Para a conferência de QA, reaproveite as evidências da matriz da S4-PO-01 para reenvio de pedidos, decisões repetidas, autorização de RF19/RF20 e falha transacional. Registre quais casos têm evidência e quais ainda precisam de execução.

## Registro do aceite do PO

Responsável: QA (execução local). Ambiente isolado: PostgreSQL temporário, API em `localhost:3000` e Web em `localhost:5173`. Não havia emulador Android nem `adb` disponível; RF19/RF20 foram exercitados pela API e pela Web, não no app.

### Massa e usuários utilizados

- **Estudo A · Acompanhamento:** `EST-004`, criado com `npm run seed:qa:rf12-rf15`; limite 10, 4 candidatos, 3 incluídos, 1 visita realizada e 2 visitas futuras agendadas. A massa também tem 1 candidato elegível não incluído, 1 visita ausente e 1 cancelada. Ana teve o reagendamento aceito; Bruno, recusado; Carla, sem visita ativa, foi usada para RF20.
- **Estudo B · Estudo sem participantes:** `EST-005`, limite 10, zero candidatos, inclusões e visitas. Foi criado pela API porque o seed de QA existente cria a massa preenchida, não um segundo estudo vazio. Coordenador B foi vinculado somente ao B; Rafael (Coordenador A) não tem vínculo com ele.
- Perfis usados: Marina (Pesquisador), Rafael (Coordenador A), Coordenador B e participantes fictícios Ana, Bruno e Carla. Nenhuma senha foi registrada nas evidências.

O contrato e os critérios conferidos são os da [S4-PO-01](./contratos-api-rf19-rf22.md), seção 6. As evidências anteriores da S4-PO-04 foram conferidas, mas seus resultados não substituem esta execução porque o SHA é diferente. A preparação e os IDs não sensíveis estão em [00-preparacao-api.json](./testes/evidencias-s4-po-08/00-preparacao-api.json).

### Resultado por cenário

| Cenário | Resultado no SHA `11fb6a3` | Evidência |
| --- | --- | --- |
| RF19-01 · Confirmação repetida | **Passou pela API:** duas confirmações `200`, mesmo `confirmedAt`; visita permaneceu agendada. | [01-rf19-api.json](./testes/evidencias-s4-po-08/01-rf19-api.json) · [09-rf19-e2e.log](./testes/evidencias-s4-po-08/09-rf19-e2e.log) |
| RF19-02 · Pedido pendente e reenvio | **Passou pela API:** `201`, reenvio idêntico `200` com o mesmo pedido, reenvio divergente `409`; a data vigente foi preservada enquanto pendente. | [01-rf19-api.json](./testes/evidencias-s4-po-08/01-rf19-api.json) |
| RF19-03 · Aceite do reagendamento | **Passou pela Web/API:** Rafael aceitou; a mesma visita passou para `10/01/2027`, pedido `Aceita` e confirmação anterior invalidada, exigindo nova confirmação. | [02-rf19-web-decisions.png](./testes/evidencias-s4-po-08/02-rf19-web-decisions.png) · [03-rf19-rf20-api-before-web.json](./testes/evidencias-s4-po-08/03-rf19-rf20-api-before-web.json) · [09-rf19-e2e.log](./testes/evidencias-s4-po-08/09-rf19-e2e.log) |
| RF19-04 · Recusa do reagendamento | **Passou pela Web/API:** pedido `Recusada`; data `17/12/2026` e confirmação anterior preservadas. | [02-rf19-web-decisions.png](./testes/evidencias-s4-po-08/02-rf19-web-decisions.png) · [03-rf19-rf20-api-before-web.json](./testes/evidencias-s4-po-08/03-rf19-rf20-api-before-web.json) |
| RF19-05 · Isolamento e autorização | **Passou:** outro participante recebeu `404`; Coordenador sem vínculo e Pesquisador receberam `403`; nenhum dado foi alterado. | [05-negative-api.json](./testes/evidencias-s4-po-08/05-negative-api.json) |
| RF19-06 · Decisão repetida/invertida | **Passou:** aceitar repetidamente retornou `200/200`; tentativa posterior de recusar retornou `409`. | [06-idempotency-api.json](./testes/evidencias-s4-po-08/06-idempotency-api.json) · [09-rf19-e2e.log](./testes/evidencias-s4-po-08/09-rf19-e2e.log) |
| RF20-01 · Pedido e efetivação | **Passou pela API/Web:** pedido `201`, repetição `200`; antes da decisão a participação permaneceu `Ativo/Pendente`. Rafael efetivou na Web; depois a API mostrou `Retirado/Efetivada` e o relatório manteve o candidato em `Incluído`. | [02-rf19-web-decisions.png](./testes/evidencias-s4-po-08/02-rf19-web-decisions.png) · [03-rf19-rf20-api-before-web.json](./testes/evidencias-s4-po-08/03-rf19-rf20-api-before-web.json) · [04-final-api.json](./testes/evidencias-s4-po-08/04-final-api.json) |
| RF20-02 · Reenvio e motivo divergente | **Passou em E2E isolado:** reenvio idêntico `200` para o mesmo pedido; motivo diferente `409`. | [08-rf20-02-04-e2e.log](./testes/evidencias-s4-po-08/08-rf20-02-04-e2e.log) |
| RF20-03 · Isolamento e autorização | **Passou:** outro participante recebeu `404`; Coordenador sem vínculo e Pesquisador receberam `403` ao listar/efetivar. | [05-negative-api.json](./testes/evidencias-s4-po-08/05-negative-api.json) · [08-rf20-02-04-e2e.log](./testes/evidencias-s4-po-08/08-rf20-02-04-e2e.log) |
| RF20-04 · Efetivação repetida | **Passou:** `200/200`, mesmo `completedAt`, 1 evento de efetivação e 1 de alteração da participação. | [06-idempotency-api.json](./testes/evidencias-s4-po-08/06-idempotency-api.json) · [08-rf20-02-04-e2e.log](./testes/evidencias-s4-po-08/08-rf20-02-04-e2e.log) |
| RF20-05 · Falha transacional | **Passou em E2E isolado:** falha forçada retornou `500`; pedido continuou pendente, participação ativa e sem auditoria de efetivação. | [07-rf20-05-e2e.log](./testes/evidencias-s4-po-08/07-rf20-05-e2e.log) |
| RF21 · Estudo A | **Passou na Web/API:** antes da retirada, `4/3/7/1/2` e `0,0%`; depois, `4/3/7/1/2` e `33,3%` (`1 ÷ 3`). | [00-preparacao-api.json](./testes/evidencias-s4-po-08/00-preparacao-api.json) · [04-final-api.json](./testes/evidencias-s4-po-08/04-final-api.json) · [05-rf22-relatorio-estudo-a.png](./testes/evidencias-s4-po-08/05-rf22-relatorio-estudo-a.png) |
| RF21 · Estudo B vazio e acesso | **Passou na Web/API:** `0/0/10/0/0`, taxa `null` (“Sem participantes incluídos”); Coordenador A recebeu `403` no painel e relatório do B. | [07-rf21-estudo-b-vazio.png](./testes/evidencias-s4-po-08/07-rf21-estudo-b-vazio.png) · [04-final-api.json](./testes/evidencias-s4-po-08/04-final-api.json) |
| RF22 · Relatório e impressão | **Passou na Web:** resumo conciliado com painel; A soma 4 candidatos/3 incluídos e detalha visitas; B é consultável sem registros. Botão de impressão abriu prévia de 1 página para B. A mídia de impressão foi capturada para A e B. | [05-rf22-relatorio-estudo-a.png](./testes/evidencias-s4-po-08/05-rf22-relatorio-estudo-a.png) · [06-rf22-previa-impressao-estudo-a.png](./testes/evidencias-s4-po-08/06-rf22-previa-impressao-estudo-a.png) · [08-rf22-relatorio-estudo-b-vazio.png](./testes/evidencias-s4-po-08/08-rf22-relatorio-estudo-b-vazio.png) · [09-rf22-previa-impressao-estudo-b.png](./testes/evidencias-s4-po-08/09-rf22-previa-impressao-estudo-b.png) |

### Pendências

- **RF19 e RF20 no app:** aceite permanece pendente; não havia emulador/`adb`. Os resultados desta execução são de API e Web, sem validação do retorno visual no app.
- **Versão integrada (11/12/2026):** a correção mobile `11fb6a3` (DV-01) e o encerramento do pedido RF20 pela retirada direta (DV-04) foram aplicados sobre `origin/main` (`181fa5f`) na branch `fix/s4-dv01-dv04`, ainda sem commit. Nessa versão, os passos 1 a 4 deste roteiro não foram executados no app, porque continua não havendo emulador nem `adb`. A cobertura automatizada está em [evidencias-dv01-dv04](./testes/evidencias-dv01-dv04/).
- **Integração e S4-QA-03 (11/12/2026):** a branch `fix/s4-dv01-dv04` foi integrada pelo [PR #63](https://github.com/sonallycecilia/ClinicalStudyPB/pull/63), merge `4a00e13ae7512b6852a369ed923aad1d4f54d23c`. O workflow S4-QA-03 E2E Mobile (Maestro em emulador, API e PostgreSQL reais) **passou** no fluxo de login e aceite do termo (`s4-qa-03-login-aceite.yaml`), na reabertura com aceite mantido e na consulta de visitas: run [48728765826](https://github.com/sonallycecilia/ClinicalStudyPB/actions/runs/48728765826) no PR (head `d4931cb`) e run [48730954005](https://github.com/sonallycecilia/ClinicalStudyPB/actions/runs/48730954005) no merge `4a00e13`. Esse resultado aprova o fluxo de aceite do termo no app. Ele não cobre os passos 1 a 4 deste roteiro: o **aceite de RF19 e RF20 no app continua pendente**, com a validação por API e Web registrada acima.
- **PDF salvo em arquivo:** a prévia de impressão do Estudo B carregou como PDF de uma página; a captura da mídia de impressão foi guardada. O arquivo PDF não foi persistido.

### Execução no celular Android (R2-01) · executada parcialmente

- **SHA:** `4a00e13ae7512b6852a369ed923aad1d4f54d23c` (`origin/main`, merge do PR #63). O código local de onde o ambiente subiu (`d4931cb`) tem a mesma árvore.
- **Data:** preparação e execução no aparelho em 11/12/2026, entre 04:20 e 04:41 (horário de Brasília), pelo PO.
- **Ambiente:** Docker Compose isolado (projeto `clinicalstudypb-s4po08`, volume próprio), PostgreSQL 17, migrations 001 a 027 aplicadas, `db:seed:demo` e `npm run seed:qa:rf12-rf15`. API em `http://192.168.101.5:3000` (Wi-Fi do PC), Web em `http://localhost:5173`. App no Expo Go (SDK 58) por `exp://192.168.101.5:8081`, com `EXPO_PUBLIC_API_URL=http://192.168.101.5:3000` definido só no processo do Metro.
- **Massa:** Estudo A = `EST-004` “QA RF12-RF15 2026-12-11 04:13”, em recrutamento, Coordenador Rafael Lima vinculado. Senha dos participantes: `QaDemo123!`.

Por falta de tempo, os três cenários foram executados **só com a conta da Ana** (`qa.ana.mxing0yl@example.test`), na visita Retorno e na participação dela. As contas de Bruno e Carla não foram usadas e continuam com os dados iniciais. A tabela abaixo é o plano original. O resultado observado está na coluna própria e na conferência do banco em [10-celular-r2-01-banco.txt](./testes/evidencias-s4-po-08/10-celular-r2-01-banco.txt). Não há capturas do app nem da Web.

| Cenário | Conta no app | Visita ou participação | Resultado esperado | Resultado observado | Evidência a guardar |
| --- | --- | --- | --- | --- | --- |
| RF19-01/02/03 · Confirmar, pedir reagendamento e aceite na Web | `qa.ana.mxing0yl@example.test` | Retorno, 25/12/2026 09:00 (`d792ac3e…`) | Confirmação mantida no segundo toque; pedido pendente conserva 25/12; após o aceite de Rafael na Web, a mesma visita mostra a nova data, estado `Aceita` e volta a oferecer a confirmação, sem reiniciar o app. | **Passou (relato do PO e banco).** A presença foi confirmada e o pedido de reagendamento enviado. Rafael aceitou três pedidos na Web (25/12 → 14/12 → 21/12 → 26/12), e o app mostrou a nova data e a nova opção de confirmação sem reiniciar. Cada aceite invalidou a confirmação anterior, e a nova confirmação de 04:37 ficou `Aceita`. O PO observou que o app permite um pedido de reagendamento por vez. | App: visita confirmada, pedido pendente com a data vigente, visita após o aceite com nova data e botão de confirmação. Web: pedido de Ana em `/coordenador/reagendamentos` antes e depois de aceitar. |
| RF19-04 · Recusa na Web | `qa.bruno.mxing0yl@example.test` | Consulta inicial, 18/12/2026 09:00 (`fe9d59b8…`) | Confirmar no app, pedir reagendamento, Rafael recusa na Web. O pedido fica `Recusada`, e a data 18/12/2026 09:00 e a confirmação anterior são preservadas. | **Passou em parte, na conta da Ana.** O pedido de 04:27 foi `Recusada` e a data vigente (21/12/2026) foi preservada. Na hora da recusa, a visita **não tinha confirmação ativa**, porque o aceite anterior a invalidou. Por isso, a preservação da confirmação não foi exercitada. | App: visita confirmada, pedido pendente, visita após a recusa. Web: pedido de Bruno recusado. |
| RF20-01 · Retirada | `qa.carla.mxing0yl@example.test` | Participação ativa, sem visita agendada (consulta inicial cancelada) | Pedido pendente com a participação ainda `Ativo`; após a efetivação por Rafael na Web, o app mostra a participação `Retirado` e o pedido `Efetivada`. | **Passou, na conta da Ana.** Pedido enviado às 04:40, pendente no app e efetivado por Rafael às 04:41. A participação ficou `Retirado` e o pedido `Efetivada`, com uma auditoria de cada. Diferença: a participação da Ana **tinha** uma visita agendada (Retorno, 26/12), que continua `Agendada` depois da retirada. O caso “sem visita agendada” (Carla) não foi executado. | App: pedido enviado e pendente, estudo após a efetivação. Web: pedido de Carla antes e depois de efetivar. |

**Observação de usabilidade (Web):** os pedidos de reagendamento (RF19) e de retirada (RF20) aparecem na mesma página, `/coordenador/reagendamentos`. A rota é única no código (`web/src/App.tsx`), mas o nome da página indica só reagendamento. Registrado para avaliação, sem alteração nesta task.

**A R2-01 continua pendente.** Os fluxos principais de RF19 e RF20 funcionaram no celular, mas para fechar falta:

- a recusa numa visita com confirmação ativa (RF19-04), por exemplo com Bruno;
- a retirada numa participação sem visita agendada (RF20-01), por exemplo com Carla;
- as capturas do app e da Web.



Use este registro para a review e para o README da Release 2.

## Referências

- [Planejamento da Sprint 4](./planejamento.md)
- [S4-PO-01 · Contratos e cenários de aceite RF19–RF22](./contratos-api-rf19-rf22.md)
- S4-PO-04 · Resultado de integração reportado para o SHA `181fa5f`. DV-01 e DV-04 integradas pelo [PR #63](https://github.com/sonallycecilia/ClinicalStudyPB/pull/63), merge `4a00e13ae7512b6852a369ed923aad1d4f54d23c` (11/12/2026). Não há documento próprio da S4-PO-04 no repositório.
- [S4-PO-03 · Arquitetura e diagramas](./S4-PO-03-arquitetura-e-diagramas.md), divergências DV-01 e DV-04.
