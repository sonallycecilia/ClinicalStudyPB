# S4-PO-01 · Contratos de RF19–RF22

ClinicalStudyPB · Release 2 · Sprint 4 · PO: Letícia · 02/12/2026

**Regras de negócio de RF19–RF22 aprovadas pelo PO.** As rotas foram conferidas em 02/12/2026. O desenho técnico é uma **proposta**: quem identificar uma solução melhor pode descrevê-la no PR, indicando o impacto para backend, web, mobile e testes. Se a sugestão alterar uma regra de negócio, alinhar a mudança com o PO.

## Regras do coordenador

> [!IMPORTANT]
> **Vínculo aprovado.** O Administrador vincula o coordenador ao estudo. Para consultar dados ou efetivar uma ação, o coordenador deve estar ativo e vinculado ao estudo correspondente. Se a conta for inativada, o vínculo é preservado até a substituição ou remoção pelo Administrador, mas não concede acesso. Os contratos de gestão do vínculo (`GET /admin/studies`, `/studies/{studyId}/coordinators` e `expectedCoordinatorId`) estão no [registro de implementação da contingência](cont-s4-contingencia-coordenador.md#registro-de-implementação--s4-cont-be-01-e-s4-cont-web1-01).
>
> **Cardinalidade V1:** cada estudo tem zero ou um Coordenador vigente; um Coordenador pode estar vinculado a vários estudos. Substituir ou remover o vínculo não apaga registros históricos do estudo nem mantém histórico de designações.
>
> **Fases V4:** detalhes, critérios e visitas previstas são somente leitura em qualquer fase; RF08–RF11 somente em recrutamento; RF12–RF13 e retirada direta RF16 em recrutamento ou execução; participantes, histórico, pedidos, painel e relatório em recrutamento, execução ou encerrado; decidir RF19 e efetivar RF20 somente em recrutamento ou execução. RF12, RF13 e RF16 também permanecem disponíveis ao Pesquisador proprietário conforme D-04. RF14 é exclusivo do Pesquisador proprietário.
>
> **Referência da contingência S4:** [cont-s4-contingencia-coordenador](cont-s4-contingencia-coordenador.md)

## 1. O que cada frente precisa entregar

| Frente | Entrega |
|---|---|
| Backend · Lethycia | Em S4-BE-01, persistir confirmação e pedido de reagendamento por visita agendada. Fazer a consulta do app devolver o estado após novo login. Em S4-BE-02, vincular o pedido de retirada à participação. |
| Mobile · Laryssa | Nas telas RF19, exibir data vigente, confirmação e situação do pedido com dados da API. Em RF20, distinguir solicitação recebida de retirada efetivada. |
| Web · Marcella | Listar pedidos do estudo selecionado. Para reagendamento, mostrar data vigente, data sugerida e motivo antes de oferecer aceitar ou recusar. |
| Integração · Letícia | Em S4-PO-07, implementar consulta e decisão dos pedidos. Aplicar a política de vínculo Coordenador–estudo em conjunto com a contingência da S4. |
| QA · Zeton | Usar os cenários da seção 5 para validar persistência, acesso por estudo, repetição do envio e reflexo da decisão da web no app. |

## 2. RF19 · Regras aprovadas

| Ação | Resultado salvo | O que o participante vê |
|---|---|---|
| Confirmar presença | A confirmação vale para a data vigente. A visita continua `Agendada` até o registro de realização ou ausência em RF13. | “Presença confirmada” para aquela data, inclusive ao reabrir o app. |
| Solicitar reagendamento | O pedido guarda motivo e data sugerida. Cada visita admite um pedido pendente por vez. A data e a confirmação vigentes são preservadas. | Data atual e data sugerida, identificadas separadamente. |
| Coordenador aceita | O pedido passa a `Aceita`. A mesma visita recebe a nova data, mantém seu histórico e volta a exigir confirmação. | Nova data e ação “Confirmar presença”. |
| Coordenador recusa | O pedido passa a `Recusada`. A visita conserva a data e eventual confirmação anterior. | Resultado da decisão e data original. |

**Autorização.** O participante age sobre a própria visita, identificado pela sessão. O coordenador consulta e decide pedidos dos estudos aos quais o Administrador o vinculou. O backend deve conferir tanto o vínculo quanto o pertencimento do pedido ao estudo informado. A propriedade do estudo pelo pesquisador, por si só, não concede a decisão de pedidos. Para as permissões por fase, consultar a [orientação central do coordenador](#regras-do-coordenador).

## 3. RF19 · Contrato HTTP proposto

Os métodos, rotas novas, campos e códigos abaixo são uma proposta para revisão com backend, web e mobile antes da publicação no OpenAPI. O levantamento identificou `GET /me/visits` em funcionamento. Os novos campos dessa consulta fazem parte da proposta.

**Identificadores.** Todos os IDs da API são UUID (`backend/migrations`). Os exemplos deste documento usam UUIDs fictícios. No texto, cada recurso é citado pelo final do seu UUID, por exemplo a visita `…042`.

| Consumidor | Operação | Entrada | Saída esperada |
|---|---|---|---|
| Mobile | `PUT /me/visits/{scheduledVisitId}/confirmation` | ID no caminho, sem corpo | `200` com estado da visita, data e instante da confirmação. Repetir mantém o instante original. |
| Mobile | `POST /me/visits/{scheduledVisitId}/reschedule-requests` | Corpo com `reason` e `suggestedDate` | `201` com o pedido pendente. Reenvio idêntico enquanto pendente devolve o mesmo pedido com `200`. Dados diferentes com pedido já pendente geram `409`. |
| Mobile | `GET /me/visits` · ampliar resposta | Sessão do participante | Por visita, devolver data vigente, confirmação e pedido mais recente com seu estado. Sem pedido, propor `latestRescheduleRequest: null`. |
| Web | `GET /studies/{studyId}/reschedule-requests?status=Pendente` | Estudo e filtro de estado | `200` com a lista autorizada. Cada item identifica pedido, visita, motivo e as duas datas. Lista vazia quando não houver pedidos. |
| Web | `PATCH /studies/{studyId}/reschedule-requests/{requestId}` | Decisão proposta: `{"status":"Aceita"}` ou `{"status":"Recusada"}` | `200` com estado final e data vigente. Uma decisão repetida tem um único efeito. Tentar inverter uma decisão encerrada gera `409`. |

### Exemplo para implementar a tela de confirmação

Para a visita agendada `…042`, a resposta de confirmação seria:

```json
{
  "scheduledVisitId": "00000000-0000-4000-8000-000000000042",
  "scheduledDate": "2026-12-04",
  "status": "Agendada",
  "attendanceConfirmed": true,
  "confirmedAt": "2026-12-02T12:30:00Z"
}
```

### Exemplo para integrar pedido, decisão e consulta

A visita `…042` está confirmada para **04/12**. O participante envia o seguinte corpo para pedir **07/12**:

```json
{
  "reason": "Tenho uma avaliação da faculdade nessa data.",
  "suggestedDate": "2026-12-07"
}
```

O backend devolve o pedido criado:

```json
{
  "requestId": "00000000-0000-4000-8000-000000000081",
  "scheduledVisitId": "00000000-0000-4000-8000-000000000042",
  "requestStatus": "Pendente",
  "scheduledDate": "2026-12-04",
  "suggestedDate": "2026-12-07"
}
```

Se o coordenador aceitar, o item da visita em `GET /me/visits` passa a apresentar:

```json
{
  "scheduledVisitId": "00000000-0000-4000-8000-000000000042",
  "scheduledDate": "2026-12-07",
  "status": "Agendada",
  "attendanceConfirmed": false,
  "confirmedAt": null,
  "latestRescheduleRequest": {
    "requestId": "00000000-0000-4000-8000-000000000081",
    "requestStatus": "Aceita",
    "suggestedDate": "2026-12-07"
  }
}
```

**Validações propostas.** Aceitar comandos mobile para participação ativa e visita própria, agendada e futura. No reagendamento, validar motivo preenchido e data sugerida futura e diferente da vigente. Seguir o formato de erro existente (`codigo`, `mensagem`, `campo`, quando aplicável). Se a visita já foi realizada ou cancelada, impedir a aprovação e preservar o histórico. Gravar decisão e alteração de data na mesma transação. Garantir um único pedido pendente mesmo quando chegarem duas requisições simultâneas.

## 4. RF20 · Decisões já aprovadas

1. O participante solicita retirada **da participação no estudo**. O fluxo deve funcionar mesmo quando não há visita agendada.
2. O pedido fica pendente e visível no app como “Retirada solicitada”. A participação permanece ativa até a efetivação.
3. O coordenador vinculado ao estudo efetiva a retirada. A ação definida para a web é **efetivar**. Os botões de aceitar/recusar descritos em RF19 pertencem ao reagendamento.
4. Na efetivação, reaproveitar a regra de RF16. Conforme D06, a **participação** passa a `Retirado` e o **candidato** permanece `Incluído` no recrutamento. O app passa a exibir o resultado efetivo.
5. **Retirada direta com pedido pendente (DV-04, S4-PO-03).** Se a equipe registrar a retirada direta (RF16) enquanto houver pedido pendente, a mesma transação encerra o pedido no estado final `Encerrada por retirada direta`. O pedido sai da fila do Coordenador e o histórico é preservado. O app mostra a participação retirada e informa que não é preciso enviar um novo pedido.

**Ponto de integração existente.** Segundo o levantamento, `POST /studies/{studyId}/participants/{participationId}/withdrawal` efetiva RF16 com `withdrawalDate` e `reason`. A consulta `GET /me/studies` já informa `participationStatus`, `withdrawnAt` e `withdrawalReason`. A permissão atual de RF16 também aceita Pesquisador. Ao reaproveitar a regra de serviço, aplicar a autorização específica do coordenador na decisão de RF20.

### Contrato HTTP proposto para RF20

Os estados e as ações da seção anterior foram acordados com o PO. As rotas novas, DTOs, códigos HTTP e regras de preenchimento abaixo são propostas para revisão. A implementação de RF16 já recebe data e motivo. RF20 pode reutilizar sua regra de serviço, mantendo a autorização própria do pedido.

| Quem | Operação proposta | Comportamento |
|---|---|---|
| Participante · solicitar | `POST /me/participations/{participationId}/withdrawal-requests` | Após confirmação explícita no app, criar um pedido para a participação ativa da sessão. Aceitar corpo vazio ou `{"reason":"Mudança de disponibilidade"}`. Devolver `201` na criação. |
| Participante · acompanhar | `GET /me/studies` (ampliar resposta) | Devolver `participationId` e `withdrawalRequest` junto ao estado de cada participação. Usar `null` quando não houver pedido. Manter o estudo consultável após a retirada. |
| Coordenador · consultar | `GET /studies/{studyId}/withdrawal-requests?status=Pendente` | Conferir o vínculo e consultar a [orientação central do coordenador](#regras-do-coordenador) para a permissão de leitura. Devolver `200` com os pedidos daquele estudo, incluindo identificadores, motivo informado e instante da solicitação. Sem pendências, devolver `[]`. |
| Coordenador · efetivar | `PUT /studies/{studyId}/withdrawal-requests/{requestId}/completion` | Conferir permissão de escrita, vínculo e pertencimento do pedido ao estudo. Sem corpo. Aplicar RF16 à participação identificada pelo pedido e devolver `200` com o resultado. Se o pedido já foi encerrado pela retirada direta, devolver `200` com o pedido em `Encerrada por retirada direta`, sem nova retirada. A tela oferece a ação **Efetivar retirada**. |

**Data e motivo · aprovados pelo PO em 02/12/2026.** O servidor registra o instante da solicitação em `requestedAt` e o da efetivação em `completedAt`. Para RF16, `withdrawalDate` recebe a data da efetivação no fuso adotado pelo projeto, respeitando as validações existentes. O motivo é opcional no app. Se a pessoa o informar, repassá-lo a RF16. Caso contrário, usar a descrição administrativa “Retirada voluntária solicitada pelo participante” no registro de RF16 e preservar o motivo original do pedido como `null`.

### Exemplo de ponta a ponta · Participação `…027` no estudo `…005`

1. **Mobile.** O participante confirma “Solicitar retirada” em 02/12. O app envia o POST para a participação `…027`. Na resposta, os dados do pedido e da participação indicam:

```json
{
  "requestId": "00000000-0000-4000-8000-000000000091",
  "studyId": "00000000-0000-4000-8000-000000000005",
  "participationId": "00000000-0000-4000-8000-000000000027",
  "requestStatus": "Pendente",
  "requestedAt": "2026-12-02T13:30:00Z",
  "completedAt": null,
  "reason": null,
  "participationStatus": "Ativo"
}
```

2. **Web.** O coordenador vinculado ao estudo `…005` encontra o pedido `…091` na lista e seleciona **Efetivar retirada** em 03/12. A resposta repete os identificadores e o instante original e passa a trazer `requestStatus: "Efetivada"`, `participationStatus: "Retirado"` e `completedAt: "2026-12-03T14:00:00Z"`.
3. **Mobile após novo login.** A consulta ao estudo devolve os campos abaixo. O app mostra “Retirada efetivada”. O histórico de recrutamento mantém o candidato como `Incluído`.

```json
{
  "studyId": "00000000-0000-4000-8000-000000000005",
  "participationId": "00000000-0000-4000-8000-000000000027",
  "participationStatus": "Retirado",
  "withdrawnAt": "2026-12-03",
  "withdrawalReason": "Retirada voluntária solicitada pelo participante",
  "withdrawalRequest": {
    "requestId": "00000000-0000-4000-8000-000000000091",
    "requestStatus": "Efetivada",
    "requestedAt": "2026-12-02T13:30:00Z",
    "completedAt": "2026-12-03T14:00:00Z"
  }
}
```

O exemplo mostra os campos relevantes do item do estudo. Na integração, conservar os nomes e tipos já publicados pelo DTO de RF17, inclusive o formato de `withdrawnAt`.

### Validações, reenvio e consistência

- **Titularidade.** Resolver a identidade pelo token. No POST, validar que a participação pertence à pessoa autenticada. Na web, o solicitante deve ser coordenador ativo vinculado ao estudo. Para a fase de escrita, consultar a [orientação central do coordenador](#regras-do-coordenador).
- **Reenvio.** Admitir um único pedido pendente por participação. Se o mesmo POST chegar duas vezes, inclusive simultaneamente, devolver o mesmo pedido (`200` no reenvio). Se houver pedido pendente com motivo diferente, responder `409` e preservar o original. Repetir a efetivação do mesmo pedido devolve o resultado original, com a mesma data.
- **Estado incompatível.** A retirada direta (RF16) encerra na mesma transação o pedido pendente da participação, com estado `Encerrada por retirada direta` e `completedAt` preenchido. O evento de auditoria do pedido é `ENCERRAR_PEDIDO_RETIRADA`, e a retirada continua auditada uma única vez pela mudança de situação da participação. A migration 027 encerra pedidos antigos presos nessa situação somente quando a auditoria da API comprova a retirada direta. Os demais continuam `Pendente` e devem ser conciliados manualmente. Se a participação estiver `Concluído` com pedido pendente, responder `409` e preservar o histórico para conciliação. A web deve recarregar a situação atual.
- **Estados do pedido.** `Pendente`, `Efetivada` (efetivação pelo Coordenador) e `Encerrada por retirada direta` (RF16 antes da efetivação). O filtro `status` de `GET /studies/{studyId}/withdrawal-requests` aceita os três valores; o padrão é `Pendente`.
- **Autorização e erros.** Adotar o envelope existente da API (`statusCode`, `message`, `error`); RF19–RF22 não emitem o campo opcional `code`, usado apenas por erros de domínio de outros endpoints. Usar `401` para sessão ausente/inválida e `403` para perfil sem permissão, conta inativa, fase não permitida ou estudo fora do vínculo do Coordenador. `404` indica estudo inexistente, pedido que não pertence ao estudo informado ou, no aplicativo, participação ou visita fora da conta autenticada.
- **Persistência.** A efetivação atualiza pedido e participação na mesma transação, com a auditoria prevista em D04–D05. Uma falha reverte as alterações. Um segundo clique não cria outra retirada nem outro evento. O efeito sobre vagas e indicadores será especificado em RF21.

## 5. RF21 e RF22 · Regras aprovadas pelo PO

**Uso comum.** A web seleciona um estudo. A API valida o acesso e calcula os valores no backend. Pesquisador consulta o estudo sob sua responsabilidade. Coordenador consulta o estudo ao qual está vinculado, conforme a [orientação central do coordenador](#regras-do-coordenador). Ambos podem consultar painel e relatório. O app do participante não consome essas operações.

### RF21 · Painel por estudo

**Rota conferida pelo PO:** `GET /studies/{studyId}/dashboard`. Retornar `200` com seis indicadores para o estudo inteiro, na data e hora da consulta. Na primeira versão, o recorte é acumulado desde o início do estudo.

| Campo proposto | Rótulo na web | Como calcular |
|---|---|---|
| `candidateCount` | Candidatos cadastrados | Contar fichas distintas do estudo em todas as situações, incluindo legado e candidatos já incluídos. Cada ficha conta uma vez. |
| `includedCount` | Participantes já incluídos | Contar participações distintas do estudo desde a inclusão, inclusive retiradas ou concluídas. Uma retirada preserva a inclusão histórica. |
| `availableSlots` | Vagas disponíveis | Seguir a regra de admissão identificada no levantamento: ocupação = maior valor entre o contador de vinculados e a quantidade de participações. Vagas = máximo entre zero e limite menos ocupação. A retirada mantém a vaga consumida. |
| `completedVisitCount` | Visitas realizadas | Contar visitas agendadas cuja situação é `Realizada`. Usar o registro de execução de RF13. |
| `pendingVisitCount` | Visitas pendentes de registro | Contar todas as visitas em situação `Agendada`, inclusive vencidas e confirmadas pelo participante. Uma visita com pedido de reagendamento pendente continua contando uma vez. |
| `withdrawalRatePercent` | Taxa de retirada | 100 × participações em situação `Retirado` ÷ participações já incluídas. Exibir uma casa decimal. Com zero inclusões, retornar `null` e exibir “Sem participantes incluídos”. Um pedido RF20 pendente mantém o numerador anterior. |

**Exemplo de referência.** Estudo `…005` com limite de 10 vagas, 12 candidatos e contador de vinculados igual a 8. Das 8 participações, 5 estão ativas, 2 retiradas e 1 concluída. Há 4 visitas realizadas, 3 agendadas (uma vencida) e 1 cancelada. O resultado esperado é:

```json
{
  "studyId": "00000000-0000-4000-8000-000000000005",
  "candidateCount": 12,
  "includedCount": 8,
  "availableSlots": 2,
  "completedVisitCount": 4,
  "pendingVisitCount": 3,
  "withdrawalRatePercent": 25.0
}
```

**Caso para QA:** se o contador de vinculados for 9 e existirem 8 participações, o painel aponta **1 vaga** para limite 10, seguindo o cálculo de admissão. O total histórico de incluídos continua **8**, proveniente das participações. Registrar a divergência dos dados para conferência.

### RF22 · Relatório por estudo

**Rota conferida pelo PO:** `GET /studies/{studyId}/report`. O backend devolve JSON e reutiliza o cálculo de RF21. Marcella apresenta o relatório em uma tela com botão **Imprimir / salvar como PDF**, usando a impressão do navegador. O usuário pode consultar e imprimir um relatório vazio.

| Bloco da resposta | Dados para a tela |
|---|---|
| `study` e `generatedAt` | ID, título do estudo e instante de geração, com fuso. Exibir esses dados no cabeçalho da impressão. |
| `summary` | Os mesmos seis campos e unidades de RF21 para o mesmo estudo e instante de referência. |
| `recruitment` | Detalhamento por situação de recrutamento com situação e quantidade. A soma dos grupos coincide com `candidateCount`. |
| `visits` | Detalhamento por situação da visita com situação e quantidade. No exemplo, listar 4 realizadas, 3 agendadas e 1 cancelada. |

#### Resposta completa · HTTP 200 · `GET /studies/00000000-0000-4000-8000-000000000005/report`

Exemplo com dados fictícios do mesmo estudo usado em RF21. Os grupos em `recruitment` representam o estado do candidato. As duas pessoas retiradas continuam no grupo `Incluído`; a retirada é registrada na participação.

```json
{
  "study": {
    "id": "00000000-0000-4000-8000-000000000005",
    "title": "Estudo demonstrativo de acompanhamento"
  },
  "generatedAt": "2026-12-02T09:30:00-03:00",
  "summary": {
    "candidateCount": 12,
    "includedCount": 8,
    "availableSlots": 2,
    "completedVisitCount": 4,
    "pendingVisitCount": 3,
    "withdrawalRatePercent": 25.0
  },
  "recruitment": [
    {
      "status": "Incluído",
      "count": 8
    },
    {
      "status": "Inelegível",
      "count": 4
    }
  ],
  "visits": [
    {
      "status": "Realizada",
      "count": 4
    },
    {
      "status": "Agendada",
      "count": 3
    },
    {
      "status": "Cancelada",
      "count": 1
    }
  ]
}
```

**Conferência do exemplo.** As 8 fichas incluídas e as 4 inelegíveis totalizam 12 candidatos. Das 8 visitas, 4 foram realizadas, 3 continuam pendentes e 1 foi cancelada. Das 8 participações históricas, 2 foram retiradas, o que dá 25,0%. Com limite 10 e ocupação 8, restam 2 vagas. A impressão usa os mesmos valores apresentados na tela.

**Trabalho por frente.** Lethycia implementa as consultas por estudo e compartilha a lógica de agregação. Marcella consome as respostas reais, mostra carregamento, estudo vazio e erro, e revisa a impressão. Zeton verifica o estudo `…005` do exemplo, um estudo vazio e o isolamento entre dois estudos. Para conciliar painel e relatório, usar a mesma massa sem alterações entre as consultas.

## 6. Cenários de aceite

| ID | Ação de teste | Resultado observável |
|---|---|---|
| RF19-01 | Confirmar duas vezes e entrar novamente no app. | Uma confirmação, mesmo instante original, visita ainda agendada. |
| RF19-02 | Pedir 07/12 para uma visita de 04/12 e repetir o envio. | Um único pedido pendente. O app continua exibindo 04/12 como data vigente. |
| RF19-03 | Aceitar a troca depois de uma confirmação para 04/12. | A mesma visita aparece em 07/12. O app pede nova confirmação. |
| RF19-04 | Em outra execução, recusar a mesma troca. | O app mostra a recusa, mantém 04/12 e preserva a confirmação anterior. |
| RF19-05 | Tentar agir sobre visita de outro participante ou decidir pedido de estudo sem vínculo. | Operação bloqueada. Visita e pedido preservam seus estados. |
| RF19-06 | Repetir o aceite e tentar recusá-lo em seguida. | Uma única alteração de data. A tentativa de inverter a decisão gera conflito. |
| RF20-01 | Solicitar retirada sem visita agendada. Efetivar na web e consultar o app novamente. | O app mostra primeiro o pedido pendente e depois a retirada. O histórico de recrutamento continua indicando candidato incluído. |
| RF20-02 | Repetir o pedido no app após perda de conexão. | O app recupera o mesmo pedido pendente. A participação permanece ativa. |
| RF20-03 | Usar a conta de outro participante, um coordenador sem vínculo ou um pesquisador para a operação restrita. | Nenhuma alteração ou exposição de pedido alheio. |
| RF20-04 | Efetivar duas vezes e entrar novamente no app. | Uma retirada, uma data efetiva e um evento de auditoria. O estado final continua visível. |
| RF20-05 | Simular falha durante a transação de efetivação. | Pedido continua pendente e participação ativa, sem evento de retirada confirmado. |
| RF20-06 | Com pedido pendente, registrar a retirada direta (RF16) e depois tentar efetivar na web; repetir com as duas operações simultâneas. | Uma retirada e um evento de auditoria da retirada. O pedido fica `Encerrada por retirada direta` ou `Efetivada`, nunca `Pendente`, e sai da fila. O app mostra a participação retirada sem oferecer novo pedido. Evidência: [evidencias-dv01-dv04](./testes/evidencias-dv01-dv04/). |

**Cenários propostos para RF21/RF22:** conferir os seis valores do estudo `…005` no painel e na impressão. Em um estudo vazio com limite de 10, esperar 10 vagas, quatro contadores zerados e taxa `null`. Testar que um coordenador sem vínculo não consegue consultar os dados alterando o ID do estudo na URL.

**Próxima revisão da S4-PO-01.** Aceite de RF21/RF22 registrado e rotas conferidas pelo PO. Na etapa de versionamento, alinhar os DTOs e exemplos ao OpenAPI e registrar o commit da publicação. Para publicação, seguir o padrão encontrado no backend: decorators dos controllers e DTOs em `backend/src/swagger/api.models.ts`, com conferência do resultado em `/api-json`.
