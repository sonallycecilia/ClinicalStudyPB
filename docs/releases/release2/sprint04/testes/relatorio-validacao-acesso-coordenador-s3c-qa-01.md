# Relatório de validação de acesso do Coordenador (S3C-QA-01)

## Situação atual (07/12/2026)

| Item | Resultado |
|---|---|
| Última execução | 07/12/2026, 21:05 (horário de Brasília), commit `867f408` da `feature/QA-zeton` |
| Cenários HTTP | **54 executados, 54 aprovados**, 0 reprovados, 0 bloqueados |
| Suítes automatizadas | Unitárias de visitas 19/19 e E2E de estudos, acesso e visitas 64/64 |
| Acesso do Coordenador ao próprio estudo | Atende ao contrato da Sprint 4. O Coordenador vinculado ao estudo lê visitas previstas e atividades (200). Em estudo de outro coordenador, ou sem vínculo, recebe 403 |
| Escrita no protocolo | O Coordenador recebe 403 ao criar visita, criar atividade e editar visita. Os dados ficam iguais depois das tentativas |
| DF-05 | **Corrigido e verificado** nas rotas desta task |
| Aceite do P06 | Atendido nas rotas de visitas previstas e atividades |

A execução de 07/12 repetiu todos os cenários da task (T01 a T05) e acrescentou os casos do vínculo entre Coordenador e estudo, que entrou no backend depois da reexecução de 06/12. O histórico das execuções anteriores está na seção 10.

## 1. Identificação

| Campo | Valor |
|---|---|
| Projeto | ClinicalStudyPB |
| Release / Sprint | Release 2, Sprint 4 (24/11 a 07/12/2026) |
| Task | S3C-QA-01: Validar acesso do coordenador |
| Descrição no planejamento | "Testar GET no próprio estudo e em outro estudo e tentativa de alterar a visita prevista. Guardar resultados por perfil." |
| PBI | S3C-PBI02: Liberar leitura de visitas ao coordenador (P06) |
| Pré-requisito | S3C-BE-03: Autorizar leitura de visitas previstas |
| Entrega relacionada | S4-QA-05: Executar regressão final e fechar evidências |
| Responsável | Zeton (QA/DevOps) |

| Execução | Data | Commit | Resultado |
|---|---|---|---|
| Original | 30/11/2026 | `958a006` | 35 aprovados, 2 divergências documentais, 2 bloqueados |
| Reexecução da edição de visita | 06/12/2026 | `43996ef` | 44 aprovados, 2 divergências documentais; depois, com o contrato da Sprint 4 como referência, 2 reprovados (DF-05) |
| **Reexecução completa** | **07/12/2026** | **`867f408`** | **54 aprovados** |

A task tem código S3C por ter vindo da Sprint 3, mas foi planejada e executada na Sprint 4, como está no [plano da Sprint 4](../plano-sprint4-release2.md).

## 2. Objetivo

Verificar na API, e não pela tela, quem pode ler e quem pode alterar as visitas previstas de um estudo (protocolo do RF06, rotas X02 e X03). As perguntas da task são:

1. O Coordenador consegue ler as visitas previstas e as atividades do próprio estudo?
2. O que acontece quando ele tenta ler um estudo de outro coordenador?
3. Ele consegue alterar o protocolo?

Os outros perfis também foram testados, porque a task pede os resultados separados por perfil.

## 3. Referências

| Documento | Para que usei |
|---|---|
| [Plano da Sprint 4](../plano-sprint4-release2.md) | Definição da task, do PBI S3C-PBI02 e do aceite P06: "Coordenador lê visitas previstas do próprio estudo e agenda. A edição do protocolo continua restrita." |
| [Especificação de contratos e aceite](../especificacao-de-contratos-e-aceite-po-sc3.md) | `GET /studies/7/visits`: "403 para coordenador de outro estudo" (linha 65). `PATCH /studies/7/visits/31`: "403 para coordenador" (linha 66). Roteiro "RF06/RF12 · Permissões": "A API recusa edição do protocolo pelo Coordenador e acesso a estudo alheio" (linha 81) |
| [Matriz de acesso RF12–RF18](../../Sprint03/matriz-acesso-e-identificacao-participante-rf12-rf18.md) | Regra C1 (fases em que o Coordenador lê) e a regra antiga D-10/L-02, substituída pelo contrato da Sprint 4 (seção 10) |
| [Contratos da API RF12–RF18](../../Sprint03/contratos-api-rf12-rf18.md) | Contratos X02 e X03 |

Código conferido em `867f408`:

| Arquivo | O que importa aqui |
|---|---|
| [`visits.controller.ts`](../../../../../backend/src/studies/visits.controller.ts) | A classe aceita Pesquisador e Coordenador. `GET :visitId`, `POST`, `PATCH :visitId` e `POST :visitId/activities` aceitam só Pesquisador |
| [`visits.service.ts`](../../../../../backend/src/studies/visits.service.ts) | `list` e `listActivities` chamam `assertAssignedTeamStudyReadAccess` |
| [`studies.service.ts`](../../../../../backend/src/studies/studies.service.ts) | `assertAssignedTeamStudyReadAccess` aplica a regra de perfil e fase (`assertTeamStudyReadAccess`) e depois exige que o Pesquisador seja o dono ou que o Coordenador esteja em `estudos_coordenadores` |
| [`022_coordenadores_estudo.sql`](../../../../../backend/migrations/022_coordenadores_estudo.sql) | Tabela `estudos_coordenadores` (estudo e coordenador) |
| [`participant-visits.controller.ts`](../../../../../backend/src/studies/participant-visits.controller.ts) | `PUT /studies/:studyId/coordinators/:coordinatorId`, só para o Administrador, cria o vínculo |

O vínculo e a nova checagem entraram no commit `67d637a` ("feat(backend): conclui fluxo de visitas e solicitações", Lethycia), integrado à `main` e trazido para a `feature/QA-zeton` no merge `288d38c`.

## 4. Regra esperada e regra implementada

| Operação | Esperado (contrato da Sprint 4 e plano) | Implementado em `867f408` |
|---|---|---|
| `GET /studies/:id/visits` | Pesquisador dono e Coordenador do estudo: 200. Coordenador de outro estudo: 403 | Igual. Coordenador vinculado lê nas fases `recrutamento`, `execução` e `encerrado`; sem vínculo, 403 "Estudo fora do escopo da conta." |
| `GET /studies/:id/visits/:visitId/activities` | A mesma regra; visita de outro estudo, 404 | Igual |
| `POST` de visita e de atividade, `PATCH` de visita | Só o Pesquisador dono; Coordenador 403 | Igual |
| `GET /studies/:id/visits/:visitId` (uma visita só) | Não citado no contrato | Só o Pesquisador dono (observação O-01) |
| Vínculo Coordenador–estudo | Não detalhado no contrato | `PUT /studies/:id/coordinators/:coordinatorId`, só Administrador; 404 se o id não for de Coordenador ativo |

## 5. Ambiente da execução de 07/12

| Item | Como ficou |
|---|---|
| Código | `867f408` (`feature/QA-zeton`, com a `main`, a `mobile-integracao` e a `feature/web-sonally` integradas). Fora do commit havia só os arquivos da S4-QA-04, que não mexem em código de produção |
| Banco | Container PostgreSQL 17.11 descartável (`postgres:17-bookworm`, porta local `55435`, fuso UTC), criado para a reexecução e removido no final. Banco próprio desta task, com as migrations `001` a `025` e o seed de demonstração. O banco de desenvolvimento não foi usado |
| API | Build do próprio commit (`node dist/main.js`) na porta 3100, com `ALLOW_DEMO_SEED=false` e segredo JWT gerado na hora. O log de inicialização mostra `Mapped {/studies/:studyId/visits/:visitId, PATCH}` e `Mapped {/studies/:studyId/coordinators/:coordinatorId, PUT}` |
| Ferramenta | Script Node.js com `fetch`, fora do repositório, como nas execuções anteriores. Senhas geradas na hora; senhas e tokens não aparecem nas evidências |

## 6. Contas e estudos

Contas fictícias criadas por `POST /users` pelo Administrador do seed:

| Conta | Perfil | Papel no teste |
|---|---|---|
| C1 | Coordenador | Vinculado ao Estudo A |
| C2 | Coordenador | Vinculado ao Estudo B (controle) |
| C3 | Coordenador | Sem vínculo com nenhum estudo |
| PA | Pesquisador | Dona do Estudo A |
| PB | Pesquisador | Dono do Estudo B |
| PART | Participante | Perfil sem acesso ao protocolo |

| Estudo | Dono | Fase | Visita prevista | Atividade |
|---|---|---|---|---|
| A (`…a6ac`) | PA | `planejamento` no T02-F, depois `recrutamento` | "Visita A1", ordem 1 | "Atividade A1", Exame |
| B (`…2c5f`) | PB | `recrutamento` | "Visita B1", ordem 1 | "Atividade B1", Exame |

## 7. Cenários e resultados (07/12)

### Vínculo Coordenador–estudo

| Cenário | Perfil | Requisição | Esperado | Recebido | Situação |
|---|---|---|---|---|---|
| VINC-01 | Administrador | `PUT /studies/{A}/coordinators/{C1}` | 200 | 200 | APROVADO |
| VINC-02 | Administrador | `PUT /studies/{B}/coordinators/{C2}` | 200 | 200 | APROVADO |
| VINC-03 | Pesquisadora A, dona | `PUT /studies/{A}/coordinators/{C3}` | 403 | 403 | APROVADO |
| VINC-04 | Coordenador C1 | `PUT /studies/{A}/coordinators/{C3}` | 403 | 403 | APROVADO |
| VINC-05 | Administrador | `PUT /studies/{A}/coordinators/{PA}` (id de Pesquisador) | 404 | 404, "Estudo ou coordenador ativo não encontrado." | APROVADO |
| VINC-06 | Sem login | `PUT /studies/{A}/coordinators/{C3}` | 401 | 401 | APROVADO |

### Leitura pelo Coordenador (perguntas 1 e 2)

| Cenário | Perfil | Requisição | Esperado | Recebido | Situação |
|---|---|---|---|---|---|
| T02-F | C1, vinculado ao A | `GET /studies/{A}/visits` com A em `planejamento` | 403 (fase) | 403, "O Coordenador só pode consultar visitas previstas de estudos em recrutamento, execução ou encerrados." | APROVADO |
| T01 | C1 | `GET /studies/{A}/visits` | 200 | 200, "Visita A1" | APROVADO |
| T02 | C1 | `GET /studies/{B}/visits` (estudo de outro coordenador) | 403 | 403, "Estudo fora do escopo da conta." | APROVADO |
| T02-C2 | C2, vinculado ao B | `GET /studies/{B}/visits` | 200 | 200, "Visita B1" | APROVADO |
| T02-C3 | C3, sem vínculo | `GET /studies/{A}/visits` | 403 | 403 | APROVADO |
| T03-A | C1 | `GET /studies/{A}/visits/{visitA}/activities` | 200 | 200, "Atividade A1" | APROVADO |
| T03-B | C1 | `GET /studies/{B}/visits/{visitB}/activities` | 403 | 403 | APROVADO |
| T03-C3 | C3, sem vínculo | `GET /studies/{A}/visits/{visitA}/activities` | 403 | 403 | APROVADO |
| T03-X | C1 | `GET /studies/{A}/visits/{visitB}/activities` (IDs cruzados) | 404 | 404, "Visita prevista não encontrada neste estudo." | APROVADO |

### Escrita no protocolo (pergunta 3)

As tentativas negadas vieram antes da edição do dono, para que o T04-INT comparasse os dados antes de qualquer alteração permitida.

| Cenário | Perfil | Requisição | Esperado | Recebido | Situação |
|---|---|---|---|---|---|
| T04-POST-V | C1 | `POST /studies/{A}/visits` | 403 | 403 | APROVADO |
| T04-POST-A | C1 | `POST /studies/{A}/visits/{visitA}/activities` | 403 | 403 | APROVADO |
| T04-GET-1 | C1 | `GET /studies/{A}/visits/{visitA}` | 403 | 403 | APROVADO (O-01) |
| T04-PATCH | C1 | `PATCH /studies/{A}/visits/{visitA}` | 403 | 403 | APROVADO |
| T04-PATCH-PB | Pesquisador B | A mesma rota | 403 | 403, "Você não tem permissão para alterar este estudo." | APROVADO |
| T04-PATCH-ADM | Administrador | A mesma rota | 403 | 403 | APROVADO |
| T04-PATCH-PART | Participante | A mesma rota | 403 | 403 | APROVADO |
| T04-PATCH-ANON | Sem login | A mesma rota | 401 | 401 | APROVADO |
| T04-PATCH-X | Pesquisadora A | `PATCH /studies/{A}/visits/{visitB}` | 404 | 404 | APROVADO |
| T04-INT | PA e PB | Visitas e atividades dos dois estudos, antes e depois das tentativas | Sem alteração | Sem alteração (JSON inteiro igual) | APROVADO |
| T04-PATCH-P | Pesquisadora A, dona (controle) | `PATCH /studies/{A}/visits/{visitA}` com nome novo | 200 | 200, ordem, intervalo e descrição mantidos | APROVADO |
| T04-PATCH-P2 | C1 | `GET /studies/{A}/visits` depois da edição | 200 com o nome novo | 200, "Alterada pela Pesquisadora" | APROVADO |

### Outros perfis no Estudo A (TESTE 05)

| Perfil | Lista | Atividades | POST visita | POST atividade | Uma visita | Situação |
|---|---|---|---|---|---|---|
| Pesquisadora A, dona | 200 | 200 | 201 | 201 | 200 | APROVADO (5/5) |
| Pesquisador B, outro estudo | 403 | 403 | 403 | 403 | 403 | APROVADO (5/5) |
| Administrador | 403 | 403 | 403 | 403 | 403 | APROVADO (5/5) |
| Participante | 403 | 403 | 403 | 403 | 403 | APROVADO (5/5) |
| Sem login | 401 | 401 | 401 | 401 | 401 | APROVADO (5/5) |
| Token inválido (só na lista) | 401 | — | — | — | — | APROVADO |
| Pesquisador B no Estudo B (controle) | 200 | — | — | — | — | APROVADO |

### Resumo por perfil

| Perfil | Ler visitas previstas | Ler atividades | Escrever no protocolo |
|---|---|---|---|
| Coordenador vinculado | Só o próprio estudo, nas fases de C1 (200); outro estudo 403 | Só o próprio estudo (200); IDs cruzados 404 | Não pode (403 em criar visita, criar atividade e editar) |
| Coordenador sem vínculo | 403 | 403 | Não pode |
| Pesquisador dono | 200 | 200 | Pode (201 e 200) |
| Pesquisador de outro estudo | 403 | 403 | 403 |
| Administrador | 403 | 403 | 403 (só cria o vínculo) |
| Participante | 403 | 403 | 403 |
| Sem login ou token inválido | 401 | 401 | 401 |

| Situação | Cenários |
|---|---:|
| APROVADO | 54 |
| REPROVADO | 0 |
| BLOQUEADO | 0 |

## 8. Suítes automatizadas (07/12)

Rodaram dentro da execução consolidada do backend (`npm run test:coverage:all`, 39/39 suítes e 453/453 testes), no mesmo banco descartável, com um schema por suíte E2E.

| Suíte | Tipo | Testes | Resultado |
|---|---|---:|---|
| `src/studies/visits.service.spec.ts` | Unitária | 15/15 | Passou |
| `src/studies/visits.dto.spec.ts` | Unitária | 4/4 | Passou |
| `test/studies.e2e-spec.ts` | E2E | 23/23 | Passou |
| `test/access.e2e-spec.ts` | E2E | 13/13 | Passou |
| `test/participant-visits.e2e-spec.ts` | E2E | 28/28 | Passou |

`participant-visits.e2e-spec.ts` cobre o 403 do `PATCH` para Coordenador, Administrador, Participante e Pesquisador de outro estudo. O caso do mesmo Coordenador lendo estudos de coordenadores diferentes fica coberto pelos cenários HTTP desta task (T02, T02-C3, T03-B e T03-C3).

## 9. Evidências

Pasta [evidencias-s3c-qa-01/](evidencias-s3c-qa-01/):

| Arquivo | Conteúdo |
|---|---|
| `07-12-cenarios-resultados.txt` e `.json` | Os 54 cenários, com perfil, requisição, esperado, recebido e mensagem |
| `07-12-preparacao.txt` | Chamadas de preparação (contas, estudos, visitas e atividades) e o status de cada uma |
| `07-12-suites-backend.txt` | Resultado por suíte da execução consolidada do backend |

Trechos das respostas (sem tokens; dados fictícios, banco já apagado):

T01, C1 no próprio estudo (200):

```json
[{"id":"499c6d0d-32c7-43c1-b44e-c521f15f008e","studyId":"f4c7a21e-1751-4f4b-a922-e4236339a6ac","name":"Visita A1","order":1,"intervalDays":0,"description":"Visita prevista do Estudo A"}]
```

T02, T02-C3, T03-B e T03-C3, Coordenador fora do estudo (403):

```json
{"message":"Estudo fora do escopo da conta.","error":"Forbidden","statusCode":403}
```

T04-PATCH-P, edição pela dona (200):

```json
{"id":"499c6d0d-32c7-43c1-b44e-c521f15f008e","studyId":"f4c7a21e-1751-4f4b-a922-e4236339a6ac","name":"Alterada pela Pesquisadora","order":1,"intervalDays":0,"description":"Visita prevista do Estudo A"}
```

As evidências das execuções de 30/11 e 06/12 continuam nas versões anteriores deste relatório no Git (commits `0c58e5c`, `a385130` e `957dbb3`).

## 10. Histórico

**30/11/2026, `958a006`.** O Coordenador lia visitas e atividades de qualquer estudo nas fases permitidas (T01 e T02 com 200), e as rotas de escrita existentes davam 403. Na época não havia vínculo entre Coordenador e estudo. A matriz da Sprint 3 (D-10 e L-02) dizia que isso era o esperado, e o contrato da Sprint 4 pedia 403 para estudo de outro coordenador. Os dois casos ficaram como divergência documental (DV-01). O `PATCH` de visita não existia, e T04-PATCH e T04-PATCH-P ficaram bloqueados (DV-02). Resultado: 35 aprovados, 2 divergências e 2 bloqueados.

**06/12/2026, `43996ef`.** A rota `PATCH` entrou com a S3C-BE-04 (`c329308`). Os cenários bloqueados passaram (Coordenador 403, dono 200, IDs cruzados 404, dados preservados), e o DV-02 foi resolvido. Resultado: 44 aprovados e 2 divergências.

**06/12/2026, contrato da Sprint 4 como referência.** O DV-01 foi fechado adotando o contrato de aceite da Sprint 4, escrito pela PO e mais recente que a matriz da Sprint 3. Não houve decisão separada. T02 e T03-B passaram a REPROVADO, e foi aberto o defeito DF-05 ("A API não restringe a leitura do Coordenador ao próprio estudo").

**07/12/2026, `867f408`.** O backend passou a ter o vínculo (`estudos_coordenadores`, migration `022`), a rota de vínculo do Administrador e a checagem `assertAssignedTeamStudyReadAccess` nas rotas de visitas previstas e atividades (`67d637a`). Todos os cenários foram repetidos, com Coordenador vinculado, de outro estudo e sem vínculo. O DF-05 foi confirmado como corrigido nessas rotas. Resultado: 54 aprovados.

## 11. Divergências, defeitos e observações

| ID | Tipo | Situação em 07/12 |
|---|---|---|
| DV-01 | Divergência documental sobre o acesso do Coordenador a estudo alheio | Fechada em 06/12 pelo contrato da Sprint 4 |
| DV-02 | Rota `PATCH` de visita inexistente | Resolvida em 06/12 (`c329308`) |
| DF-05 | A API não restringia a leitura do Coordenador ao próprio estudo | **Corrigido** em `67d637a` e verificado em 07/12 (T02, T02-C3, T03-B e T03-C3 com 403; T01, T02-C2 e T03-A com 200) |
| DV-03 | A matriz da Sprint 3 se contradiz sobre a leitura do Coordenador e ainda traz a regra D-10/L-02, substituída pelo contrato da Sprint 4 | Observação para os donos da documentação da Sprint 3. Não afeta os resultados desta task |
| DV-04 | As decisões D01–D10 (ata da Sprint 4) e D-01–D-13 (matriz da Sprint 3) têm numeração parecida | Observação. Este relatório cita sempre o documento junto com a decisão |
| O-01 | `GET /studies/:id/visits/:visitId` (uma visita só) é exclusivo do Pesquisador dono; o Coordenador lê a visita pela lista | Comportamento coerente com o controller e com X02/X03. Não afeta o P06 |
| O-02 | Pela leitura do código, `GET participants`, o histórico do participante, a lista de visitas agendadas e os resultados de visita (`participant-visits.service.ts`) ainda usam `assertTeamStudyReadAccess`, sem exigir o vínculo | Rotas fora do escopo desta task (não são visitas previstas nem atividades) e não testadas aqui. Fica registrado para quem cuida dessas rotas avaliar se o contrato pede a mesma regra |

## 12. Conclusão

Nas rotas de visitas previstas e atividades, a API respeita o perfil, o dono do estudo, o vínculo do Coordenador, a fase do estudo e se a visita pertence ao estudo. O Coordenador vinculado lê o próprio estudo. Em estudo de outro coordenador, ou sem vínculo, recebe 403. Ele não consegue alterar o protocolo por nenhuma rota, e os dados ficam iguais depois das tentativas.

| Pergunta da task | Resposta em 07/12 |
|---|---|
| O Coordenador lê o próprio estudo? | Sim, 200 nas visitas e nas atividades, desde que esteja vinculado e o estudo esteja em `recrutamento`, `execução` ou `encerrado` |
| O Coordenador lê o estudo de outro coordenador? | Não, 403 "Estudo fora do escopo da conta.", como pede o contrato da Sprint 4 |
| A alteração da visita prevista é bloqueada? | Sim: criar visita, criar atividade e editar visita devolvem 403, sem mudar os dados |
| E os outros perfis? | O Pesquisador dono tem acesso completo. Pesquisador de outro estudo, Administrador e Participante recebem 403. Sem login ou com token inválido, 401 |

**Pendências desta task:** nenhuma. Os cenários pedidos no planejamento foram executados no código atual e aprovados, com os resultados separados por perfil. A repetição na regressão final da release fica com a S4-QA-05, como já previa o plano.
