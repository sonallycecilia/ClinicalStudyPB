# S4-CONT-QA-01 — Permissões, isolamento entre estudos e regressão da contingência do Coordenador

Release 2 · Sprint 4 · responsável: Zeton (QA/DevOps)

| Campo | Valor |
|---|---|
| Projeto | ClinicalStudyPB |
| Task | S4-CONT-QA-01 · Validar permissões, isolamento entre estudos e regressão |
| Referência | [Contingência do Coordenador](../cont-s4-contingencia-coordenador.md) (V1–V4, D-04, matriz de permissões e cenários mínimos) |
| Branch | `feature/QA-zeton` |
| Candidato testado | Backend e web em `0fcbd57` (merge do PR #60, igual a `origin/main`). Mobile em `e538d35`, que é `0fcbd57` mais os dois commits da Laryssa em `cont-mob-integracao` (PR #61, aberto). Os dois commits mexem só em `mobile/` |
| Ambiente | Windows 11. PostgreSQL 17 em contêiner próprio (`contqa-pg`, porta 55437, banco `clinicalstudypb_contqa`, migrations até 026 e seed de demonstração). API em 3107, web (Vite) em 5187, Chrome headless pelo protocolo de depuração, emulador Android API 34 com Expo Go |
| Data | 10/12/2026, à noite (horário de Brasília). O app e a decisão na web foram testados entre 20:00 e 20:20 |
| Evidências | [evidencias-s4-cont-qa-01/](./evidencias-s4-cont-qa-01/) |

## Resultado

| Item | Resultado |
|---|---|
| Cenários pela API (17 mínimos, critérios de aceite e itens de regressão) | 30/30 aprovados, com conferência no banco de que as operações negadas não gravaram nada |
| Interfaces web (Administrador, Coordenador, Pesquisador) | Aprovadas, com uma falha de baixa severidade na revogação durante a sessão (DF-10) |
| Integração Web–Backend–Mobile | Aprovada em `e538d35`: pedido de reagendamento e de retirada feitos no app, decididos na web pelo Coordenador de A, refletidos no app; a participação em B ficou intacta |
| Backend: testes e cobertura | Rodada isolada: 39/39 suítes, 468/468 testes, cobertura de linhas 96,01%. A rodada 1, em paralelo com as outras suítes e o emulador, teve 54 timeouts de 5 s (seção 6) |
| Web: Vitest e build | 54/54 arquivos, 925/925 testes; build aprovado |
| Cypress, 13 specs | 62/62 |
| Mobile: Jest, lint e typecheck | `0fcbd57`: 198/198. `e538d35`: 21/21 suítes, 203/203 testes; lint e typecheck sem erro |
| CI na `main` (`0fcbd57`) | Backend CI, Web CI e S4-QA-03 E2E Mobile aprovados |
| CI do PR #61 (`e538d35`) | Mobile CI aprovado. S4-QA-01 aprovado na terceira tentativa, com todos os jobs reexecutados. S4-QA-03 E2E Mobile aprovado na segunda tentativa (seção 7) |
| Retestes após correção | S4-QA-01 e S4-QA-03 reexecutados no PR #61 e aprovados. Pendente: DF-10, ainda sem correção |

O aceite da task ainda não está completo: falta corrigir e retestar DF-10. A pipeline do PR #61 está toda verde em `e538d35`.

## 1. Revisão de testes, massa e usuários de demonstração

- O seed (`backend/scripts/seed-demo.mjs`) tem um Coordenador (Rafael Lima) e um Pesquisador (Marina Costa) e não cria vínculos em `estudos_coordenadores`. Para os estudos A e B foi preciso criar contas pela API, sem alterar o seed compartilhado.
- Os testes de backend já cobrem Coordenador sem vínculo, revogação imediata, Pesquisador proprietário negado em RF08–RF11 e o controle otimista do vínculo (`candidates.authorization.spec.ts`, `studies.e2e-spec.ts`).
- O Cypress foi ajustado pela Letícia em `9253007` (`fluxo-acesso-usuarios`) e o helper `rf05-rf11.ts` já vincula o Coordenador antes de RF08 (`e9ad45f`). Nenhum teste da suíte depende de Coordenador sem vínculo para cadastrar candidato.

## 2. Massa

Criada pelo script [cenarios-cont.mjs](./evidencias-s4-cont-qa-01/scripts/cenarios-cont.mjs), só pela API, com sufixo `vx61o`. Os IDs estão em [02-cenarios-api-resultado.json](./evidencias-s4-cont-qa-01/02-cenarios-api-resultado.json).

| Estudo | Código | Fase | Coordenador | Pesquisador |
|---|---|---|---|---|
| A | EST-025 | Recrutamento | C1 | Marina Costa |
| B | EST-026 | Recrutamento | C2 | Marina Costa |
| E | EST-027 | Execução | C1 | Marina Costa |
| F | EST-028 | Encerrado | C1 | Marina Costa |
| G | EST-029 | Planejamento | C1 | Marina Costa |
| H1 e H2 | EST-030 e EST-031 | Recrutamento | Rafael Lima em ambos, depois substituído em H1 | Marina Costa |

Contas criadas: Coordenadores C1, C2, C3, C4 (sem vínculo) e um Coordenador inativado; Pesquisador P2, sem vínculo com A; participantes de A (A1–A5), B (B1–B3), E (E1–E2), F (F1) e X1, que participa de A e de B. Na massa há visitas futuras, uma visita realizada com resultado RF14 e pedidos pendentes de reagendamento e de retirada em A e em B.

## 3. Cenários pela API

Log: [01-cenarios-api-log.txt](./evidencias-s4-cont-qa-01/01-cenarios-api-log.txt).

| ID | Cenário | Esperado | Obtido |
|---|---|---|---|
| CT-01 | Mesmo Coordenador vinculado a H1 e H2 | 200/200, os dois na lista dele | 200/200, os dois na lista |
| CT-02 | Admin substitui o Coordenador só em H1 | H1 com C3, H2 com Rafael | Como esperado |
| CT-03 | Duas substituições simultâneas com o mesmo `expectedCoordinatorId` | Uma 200 e outra 409 | 200 e 409; vale a vencedora |
| CT-04 | Substituições que falham: Coordenador inativo, `expected` errado, conta que não é Coordenador, `expected` inválido, `none` com vínculo existente | 400, 409, 400, 400, 409; vínculo anterior mantido | Como esperado |
| CT-05 | C1 consulta detalhes, critérios e visitas previstas de A | 200 | 200/200/200 |
| CT-06 | Listas de C1 (`/studies`, recrutamento, acompanhamento) | B ausente, A presente | Como esperado |
| CT-07 | C1 força o ID de B em 13 rotas e usa recursos de B dentro de A em 5 rotas | 403/404, sem dados de B, sem gravação | 13 × 403 e 5 × 404; nenhum dado de B na resposta; auditoria, candidatos, visita e participação de B sem alteração |
| CT-08 | C1 tenta criar ou editar critério, visita, atividade, fase e estudo | 403, nada alterado | 7 × 403; critérios e fase de A iguais |
| CT-09 | C1 cadastra candidato em A (RF08) | 201 | 201 |
| CT-10 | Marina, dona de A, tenta RF08–RF11 em A | 403, nenhuma gravação | 5 × 403; contagens de candidatos, avaliações, consentimentos e participações iguais |
| CT-11 | Marina registra resultado RF14 em A | 201 | 201 |
| CT-12 | C1 tenta RF14 em A | 403 | 403; um único resultado gravado |
| CT-13 | P2 tenta 9 rotas de A | 403, A fora da lista | 9 × 403; A fora da lista |
| CT-14 | C1 e Marina consultam histórico, painel, relatório e participantes de A | 200, só dados de A | 8 × 200; nenhum participante de B ou E nas respostas |
| CT-15 | Admin remove C1 de A com a sessão de C1 aberta | Próximo acesso negado; E e F continuam liberados | Antes 200; DELETE 200 com `coordinator: null`; depois 3 × 403; E e F 200; A fora da lista |
| CT-16 | C1 tenta decidir o reagendamento e efetivar a retirada de B, direto e via A | 403/404; pedidos pendentes | 403, 404, 403, 404 e 403 na listagem; os dois pedidos continuam pendentes |
| CT-17 | Participante de A pede reagendamento e retirada; C1 decide | 200; `/me` mostra a nova data e a retirada | 200/200; visita em 21/12, que foi a data pedida; participação Retirado |
| AC-03 | Marina tenta RF19 e RF20 em A e faz retirada direta (RF16) | RF19 e RF20 negados com pedidos pendentes; RF16 aceito | 403, 403, 201; pedidos pendentes; A4 Retirado |
| AC-04 | E em execução nos seletores de C1 | No acompanhamento, fora do recrutamento | Como esperado; A aparece nos dois |
| V4-EXEC | Execução: RF12 e RF13 por C1 e por Marina, RF16 por Marina, RF08, painel e relatório | Escritas aceitas, RF08 negado | 201, 201, 200, 200, 201, 403, 200, 200 |
| V4-PLAN | Planejamento: C1 consulta definição; RF08, participantes, painel e relatório | Consulta 200, o resto negado | 200 × 3 e 403 × 4; G fora do acompanhamento |
| V4-ENC | Encerrado: consultas de C1 e escritas RF12, RF13, RF16 | Consultas 200, escritas negadas, dados intactos | 200 × 6 e 403 × 3; visita e participação sem alteração |
| R-01 | Vínculo em estudo em planejamento (V2) | 200 | 200 |
| R-02 | P2 tenta RF14 em B | 403/404 | 403 |
| R-03 | `GET /admin/studies` pelo Admin e pelo Coordenador | 200 com C1 em A; 403 | Como esperado |
| R-04 | Coordenador sem vínculo | Listas vazias | 0/0/0 |
| R-05 | Coordenador vinculado é inativado com a sessão aberta | Negado | 401 |
| R-06 | Admin revincula C1 a A com `expectedCoordinatorId=none` | 200 e acesso de volta | 200; GET A 200 |
| SETUP e SETUP-F | Montagem de A/B e mudança de fase de E e F | 200 | 200 |

## 4. Interfaces web

Capturas em [capturas/](./evidencias-s4-cont-qa-01/capturas/), prefixo `w`.

| Perfil | Verificação | Resultado |
|---|---|---|
| Administrador | `/administracao/coordenadores` lista cada estudo com o Coordenador atual ou "Sem coordenador" e marca o inativo (w01) | Aprovado |
| Administrador | "Gerenciar" em A mostra o Coordenador atual; "Substituir por" lista só Coordenadores ativos, sem o atual e sem o inativo (w02) | Aprovado |
| Coordenador C1 | Estudos vinculados: A, E, F e G; B não aparece (w03) | Aprovado |
| Coordenador C1 | Seletor de Candidatos (recrutamento) só com A; Participantes, Visitas, Reagendamentos e Relatórios com A, E e F (w04) | Aprovado |
| Coordenador C1 | Em Visitas, E (execução) é oferecido; o formulário de agendamento lista A e E, sem F encerrado (w05) | Aprovado |
| Coordenador C1 | RF12 e RF13 pela web em E: visita de E1 agendada para 28/12 e depois cancelada; banco conferido (w06, w07) | Aprovado |
| Coordenador C1 | Revogação durante a sessão em Participantes, Visitas e Relatórios: ao consultar A de novo, a tela mostra "Seu acesso a este estudo foi alterado...", limpa a seleção e tira A da lista; E e F continuam (w08-4, w09) | Aprovado |
| Coordenador C1 | Revogação durante a sessão com um participante aberto em Participantes (w08-2) | Falha DF-10 |
| Coordenador C1 | Reagendamento e retirada de X1 decididos em Reagendamentos (w15–w18) | Aprovado |
| Pesquisadora Marina | Vê A e B; menu sem Candidatos; rotas `/coordenador/*` e `/administracao/coordenadores` voltam para `/estudos`; no detalhe de A tem "Editar estudo" e "Alterar estado" (w10–w12) | Aprovado |
| Pesquisador P2 | Zero estudos; A não aparece (w13) | Aprovado |
| Coordenador C4, sem vínculo | Zero estudos e "Nenhum estudo disponível" no seletor (w14) | Aprovado |

A web não tem tela do Pesquisador para RF12, RF13, RF14 e RF16. Esses casos ficaram cobertos pela API (CT-11, AC-03 e V4-EXEC). Isso está de acordo com as tasks S4-CONT-WEB1-01 e WEB2-01, que não pedem essas telas.

## 5. Integração Web–Backend–Mobile

App em `e538d35` no Expo Go, emulador API 34, participante X1 (em A e em B). Capturas com prefixo `m`.

1. X1 aceitou os termos de A e de B no app. As duas visitas apareceram: A em 15/12 e B em 17/12 (m02).
2. No app, X1 pediu reagendamento da visita de A para 22/12. O pedido foi gravado como pendente (m04).
3. Pela API, C2 tentou decidir esse pedido, via A (403) e via B (404). O pedido continuou pendente.
4. Na web, C1 aceitou o pedido em Reagendamentos (w15, w16).
5. Ao voltar à aba Visitas, o app reordenou a lista: B continua em 17/12 e A foi para 22/12. O detalhe mostra "Reagendamento aprovado" (m05, m06).
6. No app, X1 pediu retirada de A (m07). Na web, C1 efetivou a retirada (w17, w18).
7. O app mostrou "Retirada efetivada" e, na lista de estudos, A como Retirado e B como Ativo (m08, m09). O banco confirma os dois estados.

Duas observações deste passo:

- O texto "Funcionalidade em desenvolvimento" continua abaixo de "Solicitar reagendamento" na tela da visita (DF-09, aberto).
- Algumas chamadas do app terminaram em "Não foi possível conectar ao servidor" mesmo com a API respondendo. Em dois casos, o aceite do termo e o pedido de retirada, a gravação aconteceu e só a resposta não chegou. Repetir a ação não duplicou o registro. A API respondia em 10 a 15 ms nas mesmas rotas. A causa provável é o túnel `adb reverse`, usado aqui porque o endereço `10.0.2.2` não alcançou a porta da API nesta máquina, e não alterei o firewall. Também houve timeouts de conexão da API com o banco enquanto a suíte de backend rodava no mesmo contêiner. Isso está registrado como observação de ambiente e não como defeito. Vale repetir este passo no emulador do CI ou em aparelho físico.

## 6. Suítes automatizadas

| Suíte | Commit | Resultado | Log |
|---|---|---|---|
| Backend, `test:coverage:all`, rodada 1 | `0fcbd57` | 36/39 suítes, 414/468 testes. As 54 falhas são `Exceeded timeout of 5000 ms`, em três suítes E2E que rodaram junto com Vitest, Jest mobile, Chrome e emulador | [03](./evidencias-s4-cont-qa-01/03-backend-test-coverage-rodada-1-concorrente-log.txt) |
| Backend, rodada 2 isolada | `0fcbd57` | 39/39 suítes, 468/468 testes; linhas 96,01%, instruções 94,09%, ramos 84,53%, funções 98,96% | [04](./evidencias-s4-cont-qa-01/04-backend-test-coverage-rodada-2-isolada-log.txt) |
| Web Vitest | `0fcbd57` | 54/54 arquivos, 925/925 | [05](./evidencias-s4-cont-qa-01/05-web-vitest-log.txt) |
| Web build | `0fcbd57` | Aprovado | [06](./evidencias-s4-cont-qa-01/06-web-build-log.txt) |
| Cypress, 13 specs | `0fcbd57` | 62/62 | [11](./evidencias-s4-cont-qa-01/11-cypress-suite-log.txt) |
| Mobile Jest | `0fcbd57` | 20/20 suítes, 198/198 | [07](./evidencias-s4-cont-qa-01/07-mobile-jest-0fcbd57-log.txt) |
| Mobile Jest, lint, typecheck | `e538d35` | 21/21 suítes, 203/203; lint e typecheck sem erro | [08](./evidencias-s4-cont-qa-01/08-mobile-jest-e538d35-log.txt), [09](./evidencias-s4-cont-qa-01/09-mobile-lint-typecheck-e538d35-log.txt) |

Em `fluxo-acesso-usuarios`, a falha intermitente do DF-08 não apareceu nesta rodada.

## 7. CI no GitHub Actions

Consultado pela API pública do GitHub.

| Commit | Workflow | Run | Resultado |
|---|---|---|---|
| `0fcbd57` (`main`) | Backend CI | 48572564004 | Sucesso |
| `0fcbd57` (`main`) | Web CI | 48572564279 | Sucesso |
| `0fcbd57` (`main`) | S4-QA-03 E2E Mobile | 48572564143 | Sucesso |
| `7936494` (`main`) | S4-QA-01 Pipeline e emulador | — | Sucesso. É o último run desse workflow na `main` |
| `5618ddf` (`cont-mob-integracao`) | Mobile CI | 48662090259 | Falha, corrigida pela Laryssa em `e538d35` |
| `e538d35` (PR #61) | Mobile CI | 48666412634 | Sucesso |
| `e538d35` (PR #61) | S4-QA-03 E2E Mobile | 48666412648 | Tentativa 1: falha no passo "Emulador Android e fluxos Maestro". Tentativa 2, das 20:41 às 20:57 de 10/12: sucesso em todos os passos |
| `e538d35` (PR #61) | S4-QA-01 Pipeline e emulador | 48666412641 | Tentativa 1: falha no passo "Download APK". Tentativa 3, terminada às 20:35 de 10/12: sucesso nos quatro jobs (build do APK, PostgreSQL, emulador e smoke test, resultado) |

Sobre as duas falhas do PR #61:

- S4-QA-01: na primeira falha, o APK foi gerado, mas o job do emulador procurou o artefato `s4-qa-01-apk-x86_64-48666412641-2`. O sufixo `-2` é o número da tentativa, e a segunda tentativa não tinha gerado esse artefato. Na terceira tentativa todos os jobs rodaram de novo, inclusive o build, e o workflow passou. Isso confirma que a falha veio do nome do artefato em reexecução parcial, e não do app. Não alterei o workflow. No S4-QA-01, quando o job do emulador falhar, a reexecução precisa ser de todos os jobs, porque o APK é gerado em outro job e o nome dele leva o número da tentativa. Os demais workflows não precisam rodar de novo. O S4-QA-03 tem um único job, então ali basta reexecutar os jobs que falharam.
- S4-QA-03: o passo do Maestro falhou na primeira tentativa. A segunda tentativa, no mesmo commit, passou em todos os passos. Como o código não mudou entre as duas, a primeira falha foi intermitente, do mesmo tipo da instabilidade do emulador já registrada na S4-QA-05. O artefato da primeira tentativa, `s4-qa-03-evidencias-48666412648-1`, não foi aberto porque exige login no GitHub.

## 8. Falhas

### DF-10 — Negativa no histórico do participante não limpa a seleção (baixa)

Task relacionada: S4-CONT-WEB2-01, item "Testar troca de estudo, lista vazia e revogação de vínculo durante uma sessão. Limpar os dados da seleção anterior."

Passos:

1. Entrar na web como C1 e abrir Participantes incluídos.
2. Selecionar o estudo A e clicar em "Selecionar" em um participante para abrir o histórico.
3. Em outra sessão, o Administrador remove C1 de A.
4. Na tela de C1, clicar em "Selecionar" em outro participante de A.

Esperado: a tela mostra "Seu acesso a este estudo foi alterado...", limpa a seleção e atualiza a lista de estudos, como acontece quando a lista de participantes é negada.

Obtido: a API responde 403 e a área de histórico mostra "Você não tem permissão para consultar ou alterar participantes deste estudo." O seletor continua em A e a lista de participantes de A continua na tela. A seleção só é limpa depois de clicar em "Atualizar estudos" ou trocar de estudo (w08-2, w08-3).

Causa provável: em `web/src/pages/ParticipantsPage.tsx`, `useAccessRevocation` observa só o estado da lista de participantes, e não o do histórico.

Não há vazamento: os dados que ficam na tela foram carregados antes da revogação, e qualquer nova consulta é negada pela API.

### Pendências já registradas

- DF-08 (aberto, sem correção autorizada): não reproduziu nesta rodada.
- DF-09 (aberto): o texto "Funcionalidade em desenvolvimento" continua na tela da visita em `e538d35`.

## 9. O que falta para o aceite

- [ ] Corrigir DF-10 (Web 2) e repetir o caso da seção 8 e os casos w08 e w09.
- [x] Reexecutar o S4-QA-03 no PR #61 (tentativa 2, aprovada).
- [x] Reexecutar o workflow S4-QA-01 por completo no PR #61 (tentativa 3, aprovada).
- [ ] Depois do merge do PR #61, conferir o CI no novo SHA da `main` e repetir a seção 5 no candidato final.
