# Relatório de validação de vagas e estados no recrutamento (S4-W1-03)

Os testes foram feitos em 09/12/2026, na Web local, com a API e o PostgreSQL de desenvolvimento, na branch `feature/web-sonally`. O código validado está no commit `15ad713`. A task testou a inclusão até a última vaga e o bloqueio da inclusão quando o estudo é encerrado. Cada estado exibido na Web foi comparado com a resposta da API. Foram corrigidas duas mensagens. Todos os dados são fictícios.

## 1. Identificação

| Campo | Valor |
|---|---|
| Projeto | ClinicalStudyPB |
| Release | Release 2 |
| Sprint | Sprint 4 (24/11 a 07/12/2026) |
| Task | S4-W1-03: Validar vagas e estados no recrutamento |
| Descrição no planejamento | "Exercitar inclusão na última vaga e bloqueio com estudo encerrado. Corrigir mensagens e comparar o estado exibido com a resposta da API." ([planejamento](../planejamento.md)) |
| Item pai | S4-INT: Integrar API, Web e Mobile |
| Pré-requisito | S3C-W1-01: Criar conta Participante pelo Admin |
| Entrega relacionada | S4-QA-05: Executar regressão final e fechar evidências |
| Responsável | Sonally (Web 1) |
| Data da execução | 09/12/2026 |
| Branch / commit | `feature/web-sonally` / `15ad713` |

## 2. Objetivo

1. Incluir participantes até ocupar a última vaga e confirmar a recusa quando o estudo está cheio.
2. Confirmar que a inclusão é bloqueada quando o estudo é encerrado com a tela de inclusão aberta.
3. Comparar cada estado exibido na Web (status do candidato, vagas e fase do estudo) com a resposta da API.
4. Corrigir mensagens que não explicam a recusa.

## 3. Ambiente de testes

| Item | Valor |
|---|---|
| Web | Vite em `localhost:5173` |
| API | NestJS em `localhost:3000` |
| Banco | PostgreSQL de desenvolvimento (Docker, porta 5433), migrado e com o seed de demonstração |
| Contas | `rafael.lima` (Coordenador) e `marina.costa` (Pesquisador) `@clinicalstudypb.test` |
| Estudos usados | EST-051 (estudo A) e EST-052 (estudo B), criados pela massa da seção 4 |

## 4. Massa de dados

```bash
cd backend
npm run seed:qa:vagas                         # cria os estudos A e B
npm run seed:qa:vagas -- --out massa.json     # grava também os IDs em JSON
```

| Estudo | Situação | Candidatos |
|---|---|---|
| A (`QA Vagas A <data hora>`) | Recrutamento, limite de 2 vagas | 3 elegíveis, com consentimento e conta vinculada, nenhum incluído |
| B (`QA Vagas B <data hora>`) | Recrutamento | 1 elegível, com consentimento |

- O Coordenador de demonstração (Rafael) fica vinculado aos dois estudos.
- O script não inclui ninguém, porque as inclusões são o que se testa na Web.
- Os nomes dos candidatos levam um sufixo por execução, então o script pode rodar várias vezes.
- Fora de `localhost`, o script só roda com `ALLOW_QA_SEED=true`.

## 5. Cenários e resultados

| ID | Passo | Resposta da API | Exibido na Web | Resultado |
|---|---|---|---|---|
| S4-W1-03-01 | Incluir o 1º candidato do estudo A | 201, `participantsLinked: 1`, `participantLimit: 2` | Confirmação com "Vagas ocupadas: 1 de 2.", e a linha passa a "Incluído" | Aprovado. O texto das vagas foi conferido por teste automatizado (correção 6.2) |
| S4-W1-03-02 | Incluir o 2º candidato (última vaga) | 201, `participantsLinked: 2`, `participantLimit: 2` | "Vagas ocupadas: 2 de 2 — a última vaga do estudo foi preenchida." | Aprovado. O texto das vagas foi conferido por teste automatizado (correção 6.2) |
| S4-W1-03-03 | Tentar incluir o 3º candidato | 400 `STUDY_FULL` | "O estudo não possui vagas disponíveis.", e o candidato continua "Elegível" | Aprovado |
| S4-W1-03-04 | Abrir a inclusão no estudo B, encerrar o estudo como Pesquisador e confirmar a inclusão | 403 (o Coordenador só inclui em estudos em recrutamento) | Mensagem explicando que o estudo saiu do recrutamento | Reprovado na execução. Aprovado após a correção 6.1 |
| S4-W1-03-05 | Clicar em "Atualizar estudos" na tela do Coordenador | `/studies/disponiveis-recrutamento` não lista mais o estudo B | O estudo B some do seletor | Aprovado |
| S4-W1-03-06 | Conferir a visão do Pesquisador | A: `recrutamento`, 2/2. B: `encerrado`, 0/5 | A: 2 de 2, 100%, 0 restantes. B: encerrado, 0 de 5 | Aprovado. A tela coincide com a API |

## 6. Defeitos encontrados e correções

### 6.1 Mensagem do 403 na inclusão

Quando o estudo era encerrado com a tela de inclusão aberta, a Web dizia "Você não tem permissão para realizar esta inclusão.". A frase fazia o Coordenador achar que o problema era o perfil dele. Agora a mensagem explica que a inclusão não é permitida porque o estudo não está mais em recrutamento (por exemplo, foi encerrado) ou está fora do acesso do usuário, e pede para atualizar a lista de estudos.

Arquivo alterado: `web/src/candidates/candidatesApi.ts` (`INCLUSION_FORBIDDEN_MESSAGE`).

### 6.2 Vagas ausentes na confirmação da inclusão

Depois de uma inclusão bem-sucedida, a tela volta para os detalhes do candidato. Por isso, o bloco "Participantes vinculados / limite do estudo" nunca aparecia. A confirmação agora mostra as vagas devolvidas pela API e avisa quando a última vaga é preenchida.

Arquivo alterado: `web/src/pages/coordenatorPage.tsx` (`CandidateDetailsModal`).

## 7. Resultados das suítes

| Suíte | Resultado |
|---|---|
| Vitest (web) | 875/875. 3 testes foram atualizados para o novo texto do 403 e 2 são novos (vagas "1 de 5" e "2 de 2", com o aviso de última vaga). Sem as correções, 5 testes falham |
| Build (web) | Aprovado |
| Cypress | 12/12: `rf11-inclusao` (11) e `s4-qa-02-fluxo-completo` (1) |

```bash
# em backend/
npm run seed:qa:vagas
# em web/
npx vitest run
npm run build
npx cypress run --spec "cypress/e2e/rf11-inclusao.cy.ts,cypress/e2e/s4-qa-02-fluxo-completo.cy.ts"
```

## 8. Pendências e observações

| ID | Observação | Tipo | Encaminhamento |
|---|---|---|---|
| O-01 | Depois de um `STUDY_FULL`, o botão "Confirmar inclusão" continua habilitado. Um novo clique recebe a mesma recusa e não altera nenhum dado | Interface (menor) | Comportamento já coberto pelos testes RF11 ("mantém confirmação após recusa") |
| O-02 | As listas do Coordenador não filtram pelos estudos vinculados (achado A1 da S4-W1-04) | Defeito, fora desta task | S4-CONT-BE-01 e S4-CONT-WEB2-01 |
| O-03 | Com o estudo encerrado, o Pesquisador dono recebe 400 sem `code` ao tentar incluir, e a Web mostra a mensagem genérica de inclusão | Mensagem | Avaliar um `code` próprio no backend |

## 9. Critérios de aceite

| Critério | Situação |
|---|---|
| Inclusão na última vaga exercitada | Atendido (S4-W1-03-01 a S4-W1-03-03) |
| Bloqueio com estudo encerrado exercitado | Atendido (S4-W1-03-04 e S4-W1-03-05) |
| Mensagens corrigidas | Atendido (seções 6.1 e 6.2) |
| Estado exibido comparado com a API | Atendido. Coluna "Resposta da API" da seção 5 |

## 10. Conclusão

No commit `15ad713`, a Web mostra as vagas e os estados do recrutamento como a API responde, e explica as recusas por falta de vaga e por estudo encerrado.

| Indicador | Valor |
|---|---|
| Cenários da task | 6 executados: 5 aprovados e 1 reprovado e corrigido |
| Defeitos corrigidos | 2 (seções 6.1 e 6.2) |
| Vitest | 875/875 |
| Cypress | 12/12 |
