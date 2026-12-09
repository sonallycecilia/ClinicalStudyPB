# Relatório de integração do protocolo com a agenda do estudo (S4-W1-02)

A validação foi feita em 09/12/2026, na branch `feature/web-sonally`, com testes automatizados de componente (Vitest) e de ponta a ponta (Cypress, com API e banco reais). O código validado está no commit `ba5d958`. A task corrigiu a seleção de estudo na tela de visitas do Coordenador e a atualização da agenda depois que o Pesquisador salva o protocolo. Não houve percurso manual no navegador.

## 1. Identificação

| Campo | Valor |
|---|---|
| Projeto | ClinicalStudyPB |
| Release | Release 2 |
| Sprint | Sprint 4 (24/11 a 07/12/2026) |
| Task | S4-W1-02: Integrar protocolo e agenda do estudo |
| Descrição no planejamento | "Verificar se critérios, visitas e atividades atualizados aparecem no agendamento RF12. Corrigir seleção de estudo e atualização da tela após salvar." ([planejamento](../planejamento.md)) |
| Item pai | S4-INT: Integrar API, Web e Mobile |
| Pré-requisito | S3C-W1-03: Editar visita e recarregar atividades |
| Entrega relacionada | S4-QA-05: Executar regressão final e fechar evidências |
| Responsável | Sonally (Web 1) |
| Data da execução | 09/12/2026 |
| Branch / commit | `feature/web-sonally` / `ba5d958` |

## 2. Objetivo

1. Confirmar que visitas e atividades alteradas no protocolo aparecem no agendamento (RF12) sem recarregar a página.
2. Corrigir a escolha de estudo na tela de visitas do Coordenador para cobrir os estudos em recrutamento, em execução e encerrados.
3. Garantir que o atalho "Agendar visita", em Participantes, abra o formulário com o estudo e o participante certos.

## 3. Ambiente de testes

| Item | Valor |
|---|---|
| Vitest | jsdom, API simulada em memória |
| Cypress | Web em `localhost:5173` e API em `localhost:3000`, com o PostgreSQL de desenvolvimento migrado e com o seed de demonstração |

## 4. Cenários e resultados

| ID | Cenário | Resultado |
|---|---|---|
| S4-W1-02-01 | A tela de visitas do Coordenador lista estudos em recrutamento, em execução e encerrados e consulta a agenda do estudo indicado na URL | Aprovado |
| S4-W1-02-02 | "Agendar visita", em Participantes, abre o formulário com o estudo e o participante já escolhidos e agenda nesse estudo | Aprovado |
| S4-W1-02-03 | Uma participação da URL que não está ativa no estudo é descartada | Aprovado |
| S4-W1-02-04 | Estudo encerrado: a agenda fica só para consulta e o formulário abre sem estudo pré-selecionado | Aprovado |
| S4-W1-02-05 | Estudo inexistente na URL: a tela volta para o primeiro estudo disponível | Aprovado |
| S4-W1-02-06 | Depois de editar uma visita prevista, a agenda do estudo mostra o novo nome sem recarregar a página | Aprovado |
| S4-W1-02-07 | Depois de cadastrar uma visita ou adicionar uma atividade, a agenda é consultada de novo | Aprovado |
| S4-W1-02-08 | Edição cancelada não consulta a agenda de novo | Aprovado |

Os cenários 01 a 05 estão em `web/src/pages/coordenatorPage.test.tsx` (bloco "seleção de estudo e participante (S4-W1-02)"). Os cenários 06 a 08 estão em `web/src/components/StudyVisitsSection.test.tsx` (bloco "protocolo atualizado na agenda do estudo (S4-W1-02)").

## 5. Defeitos encontrados e correções

### 5.1 Seleção de estudo na tela de visitas do Coordenador

**Problema:** a tela só oferecia estudos em recrutamento e ignorava o estudo e o participante vindos do link "Agendar visita".

**Correção:**
- A `CoordinatorVisitsPage` passou a usar `GET /studies/acompanhamento`, que traz os estudos em recrutamento, em execução e encerrados. Os encerrados ficam somente para consulta.
- A tela respeita `?studyId` e `participationId` na URL.
- O `ScheduleVisitForm` recebeu `initialStudyId` e `initialParticipationId` para abrir já preenchido.

### 5.2 Agenda desatualizada depois de salvar o protocolo

**Problema:** nos detalhes do estudo, a agenda e o histórico continuavam com os dados antigos depois de o Pesquisador editar uma visita ou adicionar uma atividade.

**Correção:** a `StudyVisitsSection` avisa a página por `onChanged`. Com isso, a `StudiesPage` remonta as seções de visitas agendadas e de histórico.

## 6. Resultados das suítes

| Suíte | Resultado |
|---|---|
| Vitest (web) | 866/866, sendo 8 novos |
| Cypress | `rf12-rf13-agendamento-situacao`, `s4-qa-02-fluxo-completo` e `fluxo-criterios-visitas`: todos aprovados |

```bash
# em web/
npx vitest run
npx cypress run --spec "cypress/e2e/rf12-rf13-agendamento-situacao.cy.ts,cypress/e2e/s4-qa-02-fluxo-completo.cy.ts,cypress/e2e/fluxo-criterios-visitas.cy.ts"
```

## 7. Pendências e observações

- **Teste manual:** não foi feito. O percurso no navegador com a massa da S4-W1-04 ([relatório S4-W1-04](./relatorio-agendamento-execucao-massa-qa-s4-w1-04.md)) passou pelas mesmas telas depois desta task.
- **Painel "Próximas visitas":** continuou considerando só estudos em recrutamento. Foi corrigido depois, na S4-W1-04.
- **Achado A1** (listas do Coordenador sem filtro de vínculo): ver o [relatório S4-W1-04](./relatorio-agendamento-execucao-massa-qa-s4-w1-04.md#8-pendências-e-observações).

## 8. Critérios de aceite

| Critério | Situação |
|---|---|
| Visitas e atividades atualizadas aparecem no agendamento RF12 | Atendido (S4-W1-02-06 e S4-W1-02-07) |
| Seleção de estudo corrigida | Atendido (S4-W1-02-01 a S4-W1-02-05) |
| Tela atualizada após salvar | Atendido (seção 5.2) |

## 9. Conclusão

No commit `ba5d958`, a agenda do estudo reflete as alterações do protocolo sem recarregar a página. A tela de visitas do Coordenador abre no estudo e no participante certos, e os estudos encerrados ficam somente para consulta.

| Indicador | Valor |
|---|---|
| Cenários da task | 8 executados, 8 aprovados |
| Defeitos corrigidos | 2 (seções 5.1 e 5.2) |
| Vitest | 866/866 |
| Cypress | 3 specs aprovadas |
