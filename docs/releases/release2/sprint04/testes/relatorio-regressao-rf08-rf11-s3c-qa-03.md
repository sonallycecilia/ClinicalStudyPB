# Relatório de regressão RF08–RF11 (S3C-QA-03)

## Situação atual (07/12/2026)

| Item | Resultado |
|---|---|
| Última execução | 07/12/2026, entre 21:03 e 21:24 (horário de Brasília), commit `867f408` da `feature/QA-zeton` |
| Cenários da task (S3C-QA-03-01 a 04) | 4/4 aprovados |
| Backend E2E, suítes RF08–RF11 | 65/65 |
| Backend completo (unitário e E2E) | 39/39 suítes e 453/453 testes |
| Vitest das telas RF08–RF11 e do seletor de conta | 84/84 e 41/41 |
| Cypress RF08–RF11 | 27/27, nas duas rodadas da suíte completa |
| DF-01 | Não reproduzida em `4e05dda` nem em `867f408` |
| Critério do S3C-PBI07, "RF08–RF11 passam com vínculo obrigatório" | Atendido |

A reexecução de 07/12 está na [seção 17](#17-reexecução-de-07122026). As seções 1 a 16 registram a rodada original de 05/12/2026, feita entre 12:46 e 12:53 no commit `4e05dda`. A matriz S3C-QA-02 (30/11) foi usada só para saber o que faltava comprovar.

A suíte desta task, `s3c-qa-03-rf08-rf11-regression.e2e-spec.ts`, não foi alterada por ninguém depois do commit `d89329d`. Nenhum código de produção, teste existente ou configuração de outra pessoa foi alterado.

## 1. Identificação da task

| Campo | Valor |
|---|---|
| Projeto | ClinicalStudyPB |
| Release | Release 2 |
| Sprint | Sprint 4 (24/11 a 07/12/2026) |
| Task | S3C-QA-03: Executar regressão RF08–RF11 |
| Descrição no planejamento | "Automatizar cadastro com conta, avaliação, consentimento e inclusão. Verificar rejeição sem conta, sem consentimento e por falta de vaga." ([plano](../plano-sprint4-release2.md), linha 195) |
| PBI | S3C-PBI07: Registrar decisões e regredir recrutamento |
| Critério do PBI | "RF08–RF11 passam com vínculo obrigatório" (plano, linha 94) |
| Responsável | Zeton (QA/DevOps) |
| Data da execução | 05/12/2026 |

## 2. Objetivo da regressão

Comprovar, com testes automatizados executados agora, que o recrutamento funciona do começo ao fim com o vínculo obrigatório de conta:

- o Administrador cria a conta Participante;
- o Coordenador seleciona essa conta e cadastra o candidato;
- o candidato é avaliado, tem o consentimento RF10 registrado e é incluído.

Também comprovar que a API rejeita três situações e que o PostgreSQL fica igual ao estado anterior em cada uma: cadastro sem conta, inclusão sem consentimento e inclusão sem vaga.

## 3. Documentação e implementação analisadas

### 3.1 Documentos

| Documento | Uso nesta task |
|---|---|
| [README da Release 2](../../README.md) | Escopo da release |
| [Plano da Sprint 4](../plano-sprint4-release2.md) | Descrição da task, critério do S3C-PBI07, decisões D03 e D10 |
| [Especificação de contratos e aceite da PO](../especificacao-de-contratos-e-aceite-po-sc3.md) | Roteiro "RF08–RF11 · Bloqueios" (linha 80) e códigos de erro |
| [Matriz S3C-QA-02](matriz-requisitos-evidencias-s3c-qa-02.md) | Pendências B-30, B-32, B-46, B-48 e defeito DF-01 |
| [Planejamento da Sprint 2](../../../release1/sprint02/planejamento.md) | Origem de RF08 a RF11 |
| [Checklist RF05–RF11](../../../release1/sprint02/testes/checklist-rf05-rf11.md) | Casos CT-RF08 a CT-RF11 originais |

### 3.2 Implementação

| Ponto | Arquivo |
|---|---|
| Criação de conta pelo Administrador (`POST /users`) e consulta de contas elegíveis (`GET /users/eligible-participants`, só Coordenador) | `backend/src/users/users.controller.ts` |
| Cadastro, avaliação, consentimento RF10 e inclusão | `backend/src/studies/candidates.controller.ts` e `candidates.service.ts` |
| Consulta do participante (`GET /me/studies`) | `backend/src/studies/participant-self-service.controller.ts` |
| Banco descartável dos testes E2E | `backend/test/database-test-app.ts` |
| Seletor de conta na Web | `web/src/candidates/CandidateForm.tsx`, `useCandidateAccounts.ts`, `candidateAccountsApi.ts` |

### 3.3 Testes existentes e lacunas

| Suíte | O que já cobria | Lacuna para esta task |
|---|---|---|
| `candidate-link.e2e-spec.ts` | Vínculo obrigatório, 10 variações de `id_usuario` inválido com snapshot do banco, legado D10, não reconciliação por nome/e-mail, regressão curta RF08–RF11 | A conta Participante é criada direto pelo `UsersService`, sem passar pelo Administrador na API |
| `eligible-participants.e2e-spec.ts` | Contas criadas pelo Admin via `POST /users` aparecem na consulta do Coordenador | Não cadastra candidato com a conta listada |
| `eligibility.e2e-spec.ts` | Classificação Elegível, Inelegível e Em avaliação, persistência e permissões | Nenhuma relevante |
| `consent.e2e-spec.ts` | Estados Registrado, Recusado e Revogado, responsável, versão do termo e reconsulta | Nenhuma relevante |
| `inclusion.e2e-spec.ts` | `CONSENT_MISSING`, `CONSENT_NOT_GRANTED`, inelegibilidade, fases, concorrência | A falta de vaga é simulada com `UPDATE estudos SET participantes_vinculados = limite_participantes`, ou seja, uma lotação artificial |
| Cypress RF08–RF11 | Cria a conta pelo Admin via `POST /users` e usa o `id` no cadastro | Usa `cy.request` em quase tudo. O cadastro não passa por `GET /users/eligible-participants` |
| Vitest (páginas e seletor) | Telas e adaptadores HTTP com transporte simulado | Não toca API nem banco reais |

A jornada completa (Admin cria → Coordenador consulta → seleciona → cadastra → avalia → consente → inclui) não existia em nenhuma suíte, e a lotação real também não. Por isso criei uma suíte nova e não mexi nas existentes.

### 3.4 Novo teste

`backend/test/s3c-qa-03-rf08-rf11-regression.e2e-spec.ts`, com 4 testes (S3C-QA-03-01 a 04). Segue o padrão das suítes atuais: `databaseTestApp()`, Supertest e consultas com `DatabaseService`. Só o Administrador inicial é criado pelo `UsersService`, como faz `eligible-participants.e2e-spec.ts`, porque alguém precisa existir para criar as outras contas. Pesquisador, Coordenador e todos os Participantes passam por `POST /users`.

## 4. Ambiente de testes

| Item | Valor |
|---|---|
| Sistema | Windows 11 Pro, Git Bash |
| Node.js | v24.13.1 (o CI usa 24.15.0) |
| PostgreSQL | 17.11, container `postgres` do Docker Compose, porta local 5433 |
| Jest / Supertest | 30.5.2 / 7.3.1 |
| Vitest | 3.2.7 |
| Cypress | 16.2.0, Electron 146 headless |
| Branch / commit | `feature/QA-zeton` / `4e05dda36029bb5ec2c143b5031c7cc93217a0e6` |
| Estado do workspace | Limpo antes do início. Durante a rodada, só os arquivos novos desta task estavam fora do commit |

### 4.1 Isolamento do banco

Backend E2E: o `database-test-app.ts` cria um schema `test_<uuid>` para cada suíte, aplica as migrations nele, liga a API ao schema por `search_path` e apaga o schema com `DROP SCHEMA ... CASCADE` no fim. A conexão é o PostgreSQL local do Docker Compose (`127.0.0.1:5433`), não um banco compartilhado. Contei os schemas `test_%` antes e depois: zero nas duas vezes.

Cypress: segui o job `cypress` do `web-ci.yml`. Criei um banco separado, `qa_s3c_qa03_cypress`, no mesmo container. Rodei `npm run db:migrate` e `npm run db:seed:demo` (com `ALLOW_DEMO_SEED=true`) só nele, compilei a API (`npm run build`), subi `node dist/main.js` na porta 3000 e o Vite na 5173. Terminada a execução, apaguei o banco com `DROP DATABASE`.

Ao iniciar, o Docker Desktop religou sozinho os containers `backend` e `web` de desenvolvimento, que usam o banco `clinicalstudypb`. Para o Cypress não gravar nesse banco, parei os dois com `docker compose stop backend web` antes da execução e os religuei com `docker compose start backend web` depois. Confirmei pelo log que a API que atendeu o Cypress era o processo que eu iniciei (PID 9188), ligado ao banco descartável.

Nenhuma credencial, token ou senha real aparece neste relatório ou nos logs. Conferi os arquivos de evidência com busca por senha, segredo e URL de conexão: nada encontrado.

## 5. Mapeamento dos RF08–RF11

| RF | Regra conferida | Onde está comprovada nesta rodada |
|---|---|---|
| RF08 | Novo cadastro exige `id_usuario` de conta Participante ativa. O Coordenador escolhe a conta pela consulta e o candidato fica no estudo certo. Legados sem conta continuam consultáveis e não avançam (D10) | S3C-QA-03-01, S3C-QA-03-02, `candidate-link` (23 testes), `eligible-participants` (10 testes) |
| RF09 | Todos os critérios ativos avaliados. Inclusão "Atende" e exclusão "Não atende" resultam em Elegível. Resultado persistido com o avaliador | S3C-QA-03-01, `eligibility` (6 testes), `inclusion` (casos Inelegível e pendente) |
| RF10 | Consentimento "Registrado" com versão do termo, responsável, candidato e estudo corretos, e reconsulta igual ao registro | S3C-QA-03-01, `consent` (6 testes) |
| RF11 | Inclusão só com vínculo, elegibilidade, consentimento Registrado, fase permitida e vaga. Participação criada e contador atualizado | S3C-QA-03-01, 03 e 04, `inclusion` (16 testes) |

O consentimento RF10 (`POST /studies/:studyId/candidates/:candidateId/consents`) é diferente do aceite do termo no Mobile (`/me/consents`, S3C-PBI04). A suíte nova confere que nenhum registro foi gravado em `aceites_participante` durante o fluxo RF10. A decisão D08, ligada à P11, dispensa dados complementares só no fluxo do aceite Mobile. Por isso a regressão não pede data de nascimento, escolaridade ou outro campo extra.

## 6. Comprovação da jornada real da conta

Cenário S3C-QA-03-01. Cada passo usa a rota real da API, e o mesmo UUID é conferido de ponta a ponta.

| Passo | Operação | Conferência |
|---|---|---|
| 1 | Login do Administrador | `POST /auth/login` 201 |
| 2 | Admin cria a conta Participante | `POST /users` 201, corpo com `role: Participante` e `status: Ativo` |
| 3 | Conta ativa | `GET /users/:id` 200 com o mesmo `id`, `role` e `status`. No banco, `usuarios.perfil = Participante` e `status = Ativo` |
| 4 | UUID guardado | `id` retornado no passo 2 |
| 5 | Login do Coordenador | Conta do Coordenador também criada pelo Admin via `POST /users` |
| 6 | Consulta de contas | `GET /users/eligible-participants` 200 |
| 7 e 8 | Conta aparece na lista | Item igual a `{ id, name, email }` da conta criada, sem outros campos |
| 9 | Seleção | O `id` do item da lista é igual ao UUID do passo 4 |
| 10 | Cadastro | `POST /studies/:studyId/candidates` 201 com `id_usuario` = UUID selecionado |
| 11 | Consulta do candidato | `GET /studies/:studyId/candidates` traz o candidato com o mesmo corpo do cadastro |
| 12 | Vínculo no banco | `candidatos.id_usuario` = UUID do passo 4 e `candidatos.id_estudo` = estudo do teste |

Depois da inclusão, a própria conta Participante faz login e `GET /me/studies` retorna exatamente uma participação, com o `participationId` da inclusão e o `id` do estudo. Isso mostra que a identidade criada pelo Admin é a que ficou ligada ao estudo. Essa conferência é complementar e não substitui a do RF11.

## 7. Cenário positivo completo

S3C-QA-03-01, estudo com limite de 2 vagas.

| Etapa | Resultado observado |
|---|---|
| 01. Conta Participante | Criada pelo Admin, ativa, UUID guardado |
| 02. Seleção pelo Coordenador | Conta listada com o mesmo UUID, nome e e-mail |
| 03. Estudo | Criado pelo Pesquisador com limite 2 e um critério de inclusão e um de exclusão, depois passado para `recrutamento`. O Coordenador consulta os dois critérios. Vagas antes: 0 de 2 na API (`GET /studies/:id` do Pesquisador) e no banco |
| 04. Cadastro | 201, status "Em avaliação", vínculo conta/candidato/estudo confirmado no banco |
| 05. Avaliação | 201, status "Elegível", 2 respostas. `GET` igual ao `POST`. No banco, inclusão "Atende" e exclusão "Não atende", com o Coordenador como avaliador, e `candidatos.status_recrutamento = Elegível` |
| 06. Consentimento RF10 | 201, status "Registrado", versão `termo-simulado-s3c-qa-03-v1`, `registrarId` = Coordenador. `GET` igual ao `POST`. Uma linha em `consentimentos` com os mesmos valores |
| 07. Inclusão RF11 | 201 com `participationStatus: Ativo`, `participantsLinked: 1`, `participantLimit: 2` e data de inclusão. Vagas depois: 1 de 2 na API e no banco. Candidato "Incluído" com a mesma conta, 1 participação e 1 consentimento. O `id_participacao` do banco é o mesmo da resposta |

Resultado: APROVADO.

## 8. Cenários negativos

### 8.1 S3C-QA-03-02: sem conta

Antes das tentativas, o teste cadastra um candidato válido no estudo e inativa uma segunda conta Participante pela API (`PATCH /users/:id`). Essa conta inativa deixa de aparecer em `GET /users/eligible-participants`.

Variações de `id_usuario` testadas: ausente, nulo, vazio, texto que não é UUID, UUID inexistente, conta Participante inativa e conta com perfil Pesquisador.

| Comprovação | Resultado |
|---|---|
| API | As 7 variações retornaram 422 com o corpo exato `{ codigo: "CONTA_PARTICIPANTE_INVALIDA", mensagem: "Selecione uma conta de participante ativa.", campo: "id_usuario" }` |
| PostgreSQL | O conteúdo integral de `candidatos`, `estudos`, `avaliacoes_elegibilidade`, `consentimentos`, `participacoes_estudo`, `aceites_participante` e `auditoria` ficou igual antes e depois de cada tentativa. O contador do estudo não mudou. No fim, o estudo tem só o candidato válido, com a conta dele e status "Em avaliação", e não existe nenhum candidato com nome "Sem conta" |

`candidate-link.e2e-spec.ts` também passou com as 10 variações dele (incluindo tipo numérico e perfis Administrador e Coordenador) e com os casos do legado D10: candidato antigo sem conta segue consultável, recebe 422 `CANDIDATO_SEM_VINCULO` ao tentar avaliar, consentir ou incluir, e não é ligado a uma conta por nome ou e-mail iguais.

Resultado: APROVADO.

### 8.2 S3C-QA-03-03: sem consentimento

| Comprovação | Resultado |
|---|---|
| Preparação | Conta criada pelo Admin, selecionada pelo Coordenador, candidato cadastrado e avaliado como "Elegível". `GET .../consents` retorna `status: null` |
| API | `POST .../include` retornou 400 com `code: CONSENT_MISSING` |
| PostgreSQL | Snapshot integral das 7 tabelas igual antes e depois. Vagas: 0 de 2 antes e depois. Candidato "Elegível", com a mesma conta, 0 participações e 0 consentimentos |
| Conta | `GET /me/studies` da conta Participante retorna `[]` |

A suíte `inclusion.e2e-spec.ts` confere também a mensagem completa e os casos de último consentimento "Recusado" e "Revogado" (`CONSENT_NOT_GRANTED`). Passou nesta rodada.

Resultado: APROVADO.

### 8.3 S3C-QA-03-04: sem vaga

Aqui a lotação é real. O estudo nasce com limite 1, e a vaga é ocupada por uma inclusão feita pela API. Nenhum `UPDATE` direto no banco.

| Comprovação | Resultado |
|---|---|
| Primeiro candidato | Conta do Admin, selecionado, avaliado, consentido e incluído (201). Vagas: 1 de 1 |
| Segundo candidato | Segunda conta do Admin, selecionada, cadastrada, "Elegível" e com consentimento "Registrado", sem participação |
| API | `POST .../include` do segundo retornou 400 com `code: STUDY_FULL` |
| PostgreSQL | Snapshot integral das 7 tabelas igual antes e depois. Vagas: 1 de 1 na API e no banco. O primeiro segue "Incluído" com 1 participação. O segundo segue "Elegível", com 0 participações e 1 consentimento. O estudo tem uma única participação, com o mesmo `id` da primeira inclusão |

A disputa concorrente pela última vaga é coberta por `inclusion.e2e-spec.ts` e por `rf11-inclusao.cy.ts` (CT-RF11-07). As duas passaram nesta rodada.

Resultado: APROVADO.

## 9. Matriz de resultados

| ID | Cenário | Resultado esperado | Resultado obtido | Código HTTP | Persistência verificada | Status |
|---|---|---|---|---|---|---|
| S3C-QA-03-01 | Fluxo completo com jornada real da conta | Inclusão aprovada | Candidato incluído com a conta criada pelo Admin, participação "Ativo", vagas de 0/2 para 1/2 | 201 (conta, cadastro, avaliação, consentimento e inclusão) | Sim: `usuarios`, `candidatos`, `avaliacoes_elegibilidade`, `consentimentos`, `participacoes_estudo`, `estudos` e `/me/studies` | APROVADO |
| S3C-QA-03-02 | Sem conta (7 variações) | Cadastro rejeitado | Todas rejeitadas com `CONTA_PARTICIPANTE_INVALIDA` | 422 | Sim: snapshot integral igual, contador igual, só o candidato válido no estudo | APROVADO |
| S3C-QA-03-03 | Sem consentimento | Inclusão rejeitada | Rejeitada com `CONSENT_MISSING`, candidato "Elegível" | 400 | Sim: snapshot integral igual, 0 participações, 0 consentimentos, vagas 0/2 | APROVADO |
| S3C-QA-03-04 | Sem vaga (limite 1 ocupado) | Inclusão rejeitada | Rejeitada com `STUDY_FULL`, segundo candidato "Elegível" | 400 | Sim: snapshot integral igual, uma participação no estudo, vagas 1/1 | APROVADO |

Estado final por cenário:

| ID | Candidato | Estudo | Vagas antes | Vagas depois | Execução |
|---|---|---|---|---|---|
| S3C-QA-03-01 | Incluído, conta vinculada | `recrutamento`, 1 participação | 0/2 | 1/2 | EV-QA03-01 |
| S3C-QA-03-02 | Nenhum novo; o existente segue "Em avaliação" | `recrutamento`, sem participação | 0/2 | 0/2 | EV-QA03-01 |
| S3C-QA-03-03 | Elegível, sem consentimento | `recrutamento`, sem participação | 0/2 | 0/2 | EV-QA03-01 |
| S3C-QA-03-04 | 1º Incluído; 2º Elegível e consentido | `recrutamento`, 1 participação | 1/1 | 1/1 | EV-QA03-01 |

## 10. Verificação de persistência e integridade

Cada cenário negativo tem duas comprovações separadas: a resposta da API e a leitura do banco. A leitura do banco é um snapshot com `to_jsonb` de todas as linhas das tabelas de domínio do recrutamento, ordenado, tirado antes da operação e comparado com outro tirado depois. Se qualquer linha fosse criada, alterada ou removida, o teste falharia. Além do snapshot, o teste confere de forma direta o status do candidato, a quantidade de participações e consentimentos e o par `participantes_vinculados`/`limite_participantes`, este último lido tanto pela API (`GET /studies/:id`) quanto pelo banco.

Todas as consultas foram de leitura e rodaram no schema descartável da suíte. Nenhuma migration, tabela ou estrutura foi alterada.

## 11. Resultados das suítes

As categorias têm pesos diferentes como evidência. O Backend E2E roda a API real contra o PostgreSQL e é a evidência principal. O Vitest testa componentes com transporte HTTP simulado. Os specs Cypress RF08–RF11 usam `cy.request` para falar com a API; só `rf11-inclusao.cy.ts` abre a página (`cy.visit('/')`), e apenas para disparar duas requisições concorrentes com `window.fetch`. Por isso não trato o Cypress como uma jornada pela interface do navegador.

| Suíte | Categoria | Data e hora | Comando | Executados | Aprovados | Reprovados | Bloqueados | Evidência |
|---|---|---|---|---|---|---|---|---|
| 6 suítes RF08–RF11, 1ª rodada | Backend E2E | 05/12, 12:46 | (A) | 65 | 65 | 0 | 0 | EV-QA03-02 |
| 6 suítes RF08–RF11, 2ª rodada | Backend E2E | 05/12, 12:47 | (A) com `--json` | 65 | 65 | 0 | 0 | EV-QA03-01 |
| Todas as suítes E2E do backend (14) | Backend E2E | 05/12, 12:48 | (B) | 160 | 160 | 0 | 0 | EV-QA03-03 |
| Páginas RF08–RF11 (4 arquivos) | Vitest | 05/12, 12:49 | (C) | 84 | 84 | 0 | 0 | EV-QA03-04 |
| Seletor de conta (4 arquivos) | Vitest | 05/12, 12:52 | (D) | 41 | 41 | 0 | 0 | EV-QA03-05 |
| RF08–RF11 (4 specs) | Cypress (API) | 05/12, 12:50 | (E) | 27 | 27 | 0 | 0 | EV-QA03-06 |

Detalhe por suíte do Backend E2E (2ª rodada): `candidate-link` 23/23, `eligible-participants` 10/10, `eligibility` 6/6, `consent` 6/6, `inclusion` 16/16, `s3c-qa-03-rf08-rf11-regression` 4/4.

Detalhe do Vitest: `candidatesRegistration` 14/14, `candidatesEligibility` 30/30, `candidatesConsent` 19/19, `candidatesInclusion` 21/21, `candidateAccountsApi` 5/5, `CandidateForm` 24/24, `CandidateFormPage` 11/11, `recruitmentFlows.integration` 1/1.

Detalhe do Cypress: `rf08-candidatos` 6/6, `rf09-elegibilidade` 6/6, `rf10-consentimento` 4/4, `rf11-inclusao` 11/11.

Não houve mensagem de erro em nenhuma execução.

Comandos (a URL de conexão está omitida; é a do PostgreSQL local do Docker Compose):

```bash
# (A) em backend/
DATABASE_URL=<url do PostgreSQL local> node --experimental-vm-modules node_modules/jest/bin/jest.js \
  --config ./test/jest-e2e.config.cjs --runInBand \
  test/candidate-link.e2e-spec.ts test/eligible-participants.e2e-spec.ts test/eligibility.e2e-spec.ts \
  test/consent.e2e-spec.ts test/inclusion.e2e-spec.ts test/s3c-qa-03-rf08-rf11-regression.e2e-spec.ts

# (B) em backend/
DATABASE_URL=<url do PostgreSQL local> node --experimental-vm-modules node_modules/jest/bin/jest.js \
  --config ./test/jest-e2e.config.cjs --runInBand

# (C) em web/
npx vitest run src/pages/candidatesRegistration.test.tsx src/pages/candidatesEligibility.test.tsx \
  src/pages/candidatesConsent.test.tsx src/pages/candidatesInclusion.test.tsx

# (D) em web/
npx vitest run src/candidates/candidateAccountsApi.test.ts src/candidates/CandidateForm.test.tsx \
  src/pages/CandidateFormPage.test.tsx src/integration/recruitmentFlows.integration.test.tsx

# (E) em web/, com API em dist/ ligada ao banco descartável e Vite na porta 5173 (ver seção 4.1)
npm run cypress:run -- --browser electron --spec "cypress/e2e/rf08-candidatos.cy.ts,cypress/e2e/rf09-elegibilidade.cy.ts,cypress/e2e/rf10-consentimento.cy.ts,cypress/e2e/rf11-inclusao.cy.ts"
```

No Windows, o Cypress precisa rodar sem a variável `ELECTRON_RUN_AS_NODE` (`env -u ELECTRON_RUN_AS_NODE` no Git Bash).

Não há identificador de execução do Cypress Cloud nem de pipeline. As rodadas foram locais, e a branch só recebe workflows quando há mudança em `backend/`, `web/` ou `mobile/`.

## 12. Análise histórica da DF-01

| Ponto | Registro |
|---|---|
| Problema original | Na matriz S3C-QA-02, em 30/11, sobre o commit `958a006`, `GET /users/eligible-participants` não existia. O PR #39 tinha sido revertido em `110b38f` e `958a006`. Por isso o teste de `candidate-link.e2e-spec.ts` que usa a rota falhou com `expected 200, got 403` (1 de 23) |
| Histórico no Git | A rota entrou em `c3066cc` (26/11) e a validação do vínculo em `4ac3d92` (27/11). A reversão foi feita em `958a006` (30/11, 16:14). Em `63ad853` (01/12, 06:51), um "Revert" da reversão devolveu os mesmos 5 arquivos (controller, service, tipos, Swagger e `eligible-participants.e2e-spec.ts`), integrado em `main` pelo PR #43 (`b4ef4e4`) |
| Comportamento atual | Em `4e05dda`, a rota está em `users.controller.ts`, restrita ao Coordenador, e retorna só `id`, `name` e `email` de Participantes ativos |
| A falha foi reproduzida? | Não. `candidate-link` passou com 23/23 e `eligible-participants` com 10/10, nas duas rodadas de hoje |
| Evidência de correção | As duas rodadas (EV-QA03-01 e EV-QA03-02), a suíte completa (EV-QA03-03) e o cenário S3C-QA-03-01, que usa a rota no fluxo inteiro |
| Pendências | O motivo da reversão de 30/11 não está escrito no commit nem nos documentos. A matriz S3C-QA-02 ainda mostra DF-01 como aberta e B-30 como reprovado; não alterei a matriz. A atualização fica para a S4-QA-05, depois de rodar a suíte de novo no candidato integrado |

Dois resultados verdes no mesmo dia mostram que a falha não aparece na versão atual. Eles não garantem que a rota não seja revertida de novo. Por isso deixo a DF-01 como "não reproduzida em `4e05dda`", e não como "encerrada".

## 13. Evidências versionadas

Os arquivos ficam em [evidencias-s3c-qa-03/](evidencias-s3c-qa-03/). Ainda não foram commitados; a versão do registro será o commit que os adicionar.

| ID da evidência | Cenário | Arquivo ou artefato | Versão/commit | Data | Resultado comprovado |
|---|---|---|---|---|---|
| EV-QA03-01 | S3C-QA-03-01 a 04 e suítes RF08–RF11 | [backend-e2e-rf08-rf11.json](evidencias-s3c-qa-03/backend-e2e-rf08-rf11.json) (relatório Jest, teste a teste) | `4e05dda` + suíte nova | 05/12/2026 12:47 | 65/65, incluindo os 4 cenários desta task |
| EV-QA03-02 | Mesmas suítes, 1ª rodada | [backend-e2e-rf08-rf11.log](evidencias-s3c-qa-03/backend-e2e-rf08-rf11.log) | `4e05dda` + suíte nova | 05/12/2026 12:46 | 6 suítes e 65 testes aprovados |
| EV-QA03-03 | Regressão geral do backend e DF-01 | [backend-e2e-completo.json](evidencias-s3c-qa-03/backend-e2e-completo.json) | `4e05dda` + suíte nova | 05/12/2026 12:48 | 14 suítes, 160/160 |
| EV-QA03-04 | Telas RF08–RF11 | [vitest-rf08-rf11.log](evidencias-s3c-qa-03/vitest-rf08-rf11.log) e [.json](evidencias-s3c-qa-03/vitest-rf08-rf11.json) | `4e05dda` | 05/12/2026 12:49 | 84/84 com transporte simulado |
| EV-QA03-05 | Seletor de conta na Web (D03) | [vitest-selecao-conta.log](evidencias-s3c-qa-03/vitest-selecao-conta.log) e [.json](evidencias-s3c-qa-03/vitest-selecao-conta.json) | `4e05dda` | 05/12/2026 12:52 | 41/41 com transporte simulado |
| EV-QA03-06 | Specs Cypress RF08–RF11 | [cypress-rf08-rf11.log](evidencias-s3c-qa-03/cypress-rf08-rf11.log) | `4e05dda` | 05/12/2026 12:51 | 27/27 contra API real e banco descartável |
| EV-QA03-07 | Código dos 4 cenários | [s3c-qa-03-rf08-rf11-regression.e2e-spec.ts](../../../../../backend/test/s3c-qa-03-rf08-rf11-regression.e2e-spec.ts) | Arquivo novo, sem commit | 05/12/2026 | Passos e asserções de cada cenário |
| EV-QA03-08 | Este relatório | `relatorio-regressao-rf08-rf11-s3c-qa-03.md` | Arquivo novo, sem commit | 05/12/2026 | Registro da rodada |

Os quatro cenários estão no mesmo relatório Jest (EV-QA03-01), e cada um aparece nele como um teste próprio, com nome, status e duração.

## 14. Falhas e defeitos encontrados

Nenhum teste falhou. Não encontrei defeito funcional nas regras de RF08 a RF11.

Observações que não são defeitos:

| ID | Observação | Tipo | Recomendação |
|---|---|---|---|
| O-01 | O teste de `STUDY_FULL` em `inclusion.e2e-spec.ts` força a lotação com `UPDATE` direto no banco | Cobertura de teste | Manter. O cenário S3C-QA-03-04 cobre a lotação real |
| O-02 | `candidate-fixture.ts` cria a conta Participante direto no `UsersService`, sem a rota do Admin | Cobertura de teste | Manter. O cenário S3C-QA-03-01 cobre a rota do Admin |
| O-03 | Os specs Cypress RF08–RF11 não abrem as telas e não passam por `GET /users/eligible-participants` | Cobertura de teste | Avaliar um spec de navegador para o seletor de conta na S4-QA-05 |
| O-04 | O Docker Desktop religa sozinho os containers `backend` e `web` de desenvolvimento, que ocupam as portas 3000 e 5173 e usam o banco `clinicalstudypb` | Infraestrutura local | Antes de rodar o Cypress localmente, parar esses containers e usar um banco separado, como na seção 4.1 |

## 15. Pendências e bloqueios

Nenhuma suíte ficou bloqueada, e esta task não tem pendências. Os cenários do planejamento ("cadastro com conta, avaliação, consentimento e inclusão" e as rejeições "sem conta, sem consentimento e por falta de vaga") estão automatizados e foram aprovados em 05/12 e em 07/12.

Pontos que estavam nesta seção e mudaram:

- **Jornada D03 pelo navegador (B-46 da matriz).** Não fazia parte da descrição da task. Hoje ela é coberta pela spec Cypress da S4-QA-02, que cria a conta na tela do Administrador e escolhe a conta no seletor do Coordenador, com a API real. A spec passou nas duas rodadas de 07/12.
- **Atualização de B-30, B-32, B-48 e DF-01 na matriz S3C-QA-02.** Feita em 07/12 ([matriz, seção 15](./matriz-requisitos-evidencias-s3c-qa-02.md#15-atualização-de-07122026)).
- **Vínculo Coordenador–estudo (DF-05).** O vínculo passou a existir em `67d637a`, mas as rotas de candidatos (`assertCandidateStudyAccess`) não exigem esse vínculo. A suíte desta task continua usando um único Coordenador sem vínculo e passou sem alteração.

Observações registradas para outras pessoas (não são pendências desta task):

- o motivo da reversão de 30/11 (`958a006`) não está escrito no commit nem nos documentos;
- os itens A01 a A04 das ambiguidades da AB 4128 (Coordenador do estudo, cadastro pelo Pesquisador, alcance de D10 e código 409) dependem da PO. Os testes seguem o comportamento atual da implementação.

## 16. Conclusão

Na versão `4e05dda`, o fluxo RF08–RF11 com vínculo obrigatório funciona do começo ao fim com a conta criada pelo Administrador. O UUID da conta é o mesmo na criação, na consulta do Coordenador, no cadastro do candidato, na participação e em `/me/studies`. As três rejeições (sem conta, sem consentimento e sem vaga) retornam o código e o erro previstos e não deixam nenhuma alteração no banco.

| Indicador | Valor |
|---|---|
| Cenários da task | 4 executados, 4 aprovados, 0 reprovados, 0 bloqueados |
| Backend E2E (suítes RF08–RF11) | 65/65 em duas rodadas |
| Backend E2E (completo) | 160/160 |
| Vitest | 125/125 (84 das páginas e 41 do seletor) |
| Cypress | 27/27 |
| DF-01 | Não reproduzida em `4e05dda` |

O critério do S3C-PBI07, "RF08–RF11 passam com vínculo obrigatório", foi atendido nesta rodada no nível da API e do banco. A jornada pelo navegador foi comprovada depois, pela spec Cypress da S4-QA-02 (seções 15 e 17).

## 17. Reexecução de 07/12/2026

Depois do pull da `main`, da `mobile-integracao` e da `feature/web-sonally`, rodei tudo de novo no commit `867f408`, com PostgreSQL 17 descartável em UTC. Entre `4e05dda` e `867f408` entraram as migrações 022 a 025 (vínculo Coordenador–estudo e acompanhamento), a correção do fuso horário da inclusão (`67d637a`) e mudanças do mobile e da web de outras tasks. A suíte desta task não mudou.

| Verificação | 05/12 (`4e05dda`) | 07/12 (`867f408`) |
|---|---|---|
| Suítes backend RF08–RF11 (`candidate-link` 23, `eligible-participants` 10, `eligibility` 6, `consent` 6, `inclusion` 16, `s3c-qa-03` 4) | 65/65 | 65/65 |
| Backend E2E completo | 160/160 | 172/172 (14 suítes) |
| Backend completo, unitário e E2E | não medido | 39/39 suítes, 453/453 testes |
| Vitest das páginas (cadastro 14, elegibilidade 30, consentimento 19, inclusão 21) | 84/84 | 84/84 |
| Vitest do seletor (accountsApi 5, CandidateForm 24, CandidateFormPage 11, recruitmentFlows 1) | 41/41 | 41/41 |
| Cypress RF08–RF11 (6 + 6 + 4 + 11) | 27/27 | 27/27 nas duas rodadas da suíte completa |

O Cypress rodou às 21h de Brasília com o banco em UTC, horário em que a data de Brasília e a de UTC são diferentes. A spec de inclusão passou, o que confirma a correção do fuso. Nas rodadas completas houve uma falha intermitente em `fluxo-acesso-usuarios` (CYP-RF03-01), que não é desta task e passou nas reexecuções isoladas.

Evidências desta rodada:

- [07-12-backend-suites.txt](./evidencias-s3c-qa-03/07-12-backend-suites.txt): resumo por suíte das RF08–RF11;
- [07-12-backend-completo.json](./evidencias-s3c-qa-03/07-12-backend-completo.json): saída `--json` do Jest completo;
- [07-12-vitest-rf08-rf11-e-selecao-conta.txt](./evidencias-s3c-qa-03/07-12-vitest-rf08-rf11-e-selecao-conta.txt): Vitest das páginas e do seletor;
- logs do Cypress em [evidencias-s4-qa-02/14](./evidencias-s4-qa-02/14-cypress-suite-07-12-rodada-1-log.txt) e [17](./evidencias-s4-qa-02/17-cypress-suite-07-12-rodada-2-log.txt), que trazem as quatro specs RF08–RF11 dentro da suíte completa.

Resultado: a regressão RF08–RF11 continua aprovada, e a DF-01 não voltou a aparecer.
