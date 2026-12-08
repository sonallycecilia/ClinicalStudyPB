# S4-QA-04 — Cobertura global do backend

**Release 2 · Sprint 4 · responsável: Zeton (QA/DevOps)**

| Campo | Valor |
|---|---|
| Task | S4-QA-04 · Auditar cobertura global do backend |
| Descrição no plano | "Incluir todos os módulos de negócio no denominador, mesmo sem testes. Conferir exclusões de configuração e gerados, limite global de linhas e relatório no SHA da entrega." |
| Branch | `feature/QA-zeton` |
| SHA da medição local mais recente | `867f40825c3224c20585ab35e9ca9eed60c0a66b`, com as alterações desta task ainda não commitadas |
| Data da medição local mais recente | 07/12/2026, 21:05 (horário de Brasília) |
| Medição anterior | `288d38c812c45debe017b261ad2afc046533b53b`, 07/12/2026, 20:38. Mesmo resultado (seção 9.1) |
| Execução no GitHub Actions | ainda não feita (seção 11) |

## Situação atual (07/12/2026)

| Item | Resultado |
|---|---|
| Cobertura global de linhas | **96,03%** (1.404 de 1.462 linhas), meta de 80% atendida |
| Denominador | 41 arquivos de todos os módulos de negócio, inclusive os sem teste |
| Suíte consolidada | 39/39 suítes (25 unitárias e 14 E2E) e 453/453 testes |
| Threshold de 80% | Configurado e comprovado: abaixo da meta o comando sai com erro |
| Relatório ligado ao SHA | Gerado localmente. A publicação como artefato do Backend CI está configurada e ainda não rodou no GitHub |
| Filtros de paths dos workflows | Configurados e simulados localmente |

## 1. Objetivo

A medição de cobertura do backend precisa ser confiável:

- o denominador inclui todo o código de negócio, até o que não tem teste;
- só saem testes, bootstrap, configuração e código gerado, cada um com justificativa;
- a meta de 80% das linhas bloqueia a CI;
- cada execução publica um relatório ligado ao SHA testado.

A task também revisa os gatilhos dos workflows para não gastar minutos do GitHub Actions com execuções sem relação com a mudança.

A meta vem do [plano da Sprint 4](../plano-sprint4-release2.md), seção 5: "cobertura de linhas globais do código de negócio, incluindo arquivos sem testes. Excluir somente código gerado e configuração; falhar abaixo de 80%".

## 2. Estado inicial

| Item | Antes da S4-QA-04 |
|---|---|
| Configuração | `backend/jest-coverage.config.cjs`, usada por `npm run test:coverage:all` (testes unitários e E2E na mesma execução) |
| `collectCoverageFrom` | `src/**/*.ts`, sem `*.spec.ts`, `main.ts` e `*.module.ts` |
| Limite | Nenhum `coverageThreshold`. O percentual era só informativo e a CI nunca falhava por cobertura |
| Reporters | O padrão do Jest (`clover`, `json`, `lcov`, `text`), sem `coverage-summary.json` |
| Relatório ligado ao SHA | Não existia |
| Artefato na CI | O `backend-ci.yml` gerava `backend/coverage/` e não publicava nada |
| Gatilhos | `s4-qa-01.yml` e `s4-qa-03-mobile-e2e.yml` rodavam em qualquer PR para a `main`, até em PR só de docs. O `web-ci.yml` rodava com qualquer mudança em `backend/**` |

O último percentual registrado no repositório é da Sprint 3 (22/11, `6af58f6`). Ele não foi reaproveitado aqui.

## 3. Módulos de negócio e denominador

São 73 arquivos `.ts` em `backend/src/`. Depois das exclusões, **41 entram no denominador**.

| Módulo | Diretório | Arquivos no denominador | Sem `.spec.ts` próprio |
|---|---|---:|---:|
| Aplicação | raiz de `src/` | 2 | 1 |
| Autenticação | `src/auth/` | 9 | 6 |
| Persistência | `src/database/` | 1 | 0 |
| Estudos e operações clínicas | `src/studies/` | 25 | 18 |
| Modelos e validações da API | `src/swagger/` | 1 | 1 |
| Usuários | `src/users/` | 3 | 1 |

**Critério do denominador:** todo `.ts` de `src/`, por glob, menos as exclusões da seção 4. Ter ou não ter teste não entra no critério, e nenhum módulo ficou numa lista manual. Um diretório novo em `src/` entra sozinho na medição e aparece como grupo próprio no relatório.

**Prova de que arquivo sem teste entra no denominador:** a seção 9 descreve uma execução com uma suíte só. Nela o denominador continuou com os mesmos 41 arquivos e 1.462 linhas, e 32 arquivos apareceram com 0 linhas cobertas.

**`src/swagger/api.models.ts` continua medido.** O arquivo tem 1.309 linhas e 116 decorators de validação, e é importado pelo `auth.controller`, pelos controllers de `studies` e pelo `criteria.service`. É código ativo, apesar do nome da pasta.

**Os `*.types.ts` continuam no denominador.** Dez arquivos declaram tipos. Três deles (`candidates.types.ts`, `study.types.ts` e `user.types.ts`) têm constantes em runtime e aparecem no relatório do Jest normalmente. Os outros sete só têm tipos e interfaces e não deixam nenhum código depois da compilação. O Jest não lista arquivo sem statement, então eles não aparecem no `coverage-final.json`. O script de relatório confere cada um compilando com o TypeScript do projeto e lista os sete à parte, como 0/0. Se um arquivo ausente tiver código executável, a medição reprova por falha de integridade.

## 4. Exclusões efetivas

| Padrão | Arquivos | Motivo | Justificativa técnica |
|---|---:|---|---|
| `!src/**/*.spec.ts` | 25 | Testes | Testes unitários do Jest |
| `!src/main.ts` | 1 | Bootstrap | Carrega o `.env`, cria a aplicação Nest, monta o Swagger e chama `listen`. Nenhum teste sobe esse arquivo |
| `!src/**/*.module.ts` | 5 | Composição do NestJS | Os cinco (`app`, `auth`, `database`, `studies` e `users`) só têm `@Module` com `imports`, `controllers`, `providers` e `exports` |
| `!src/cors.config.ts` | 1 | Configuração | Origens, métodos e headers de CORS lidos do ambiente. **Exclusão nova desta task** |

Não há código gerado em `src/`: nenhum arquivo tem cabeçalho de geração automática, e `dist/` fica fora de `src/`. Nenhum padrão genérico (`*.dto.ts`, `*.types.ts`, `*.service.ts`, `*.controller.ts` ou diretório inteiro) foi usado.

O script tem uma tabela com o motivo de cada padrão de exclusão. Se alguém acrescentar um padrão na config sem registrar o motivo no script, a medição reprova.

## 5. Configuração do Jest

Alteração em `backend/jest-coverage.config.cjs`. As outras linhas do arquivo ficaram iguais.

```js
collectCoverageFrom: [
  'src/**/*.ts',
  '!src/**/*.spec.ts',
  '!src/main.ts',
  '!src/**/*.module.ts',
  '!src/cors.config.ts',            // novo
],
coverageDirectory: 'coverage',
coverageReporters: ['text', 'text-summary', 'json', 'json-summary', 'lcov'],   // novo
coverageThreshold: { global: { lines: 80 } },                                   // novo
```

- **Limite:** só para linhas, como pede o plano. Statements, branches e functions aparecem no relatório apenas como informação.
- **Reporters:** `json-summary` e `json` alimentam o script, e `lcov` gera o `lcov.info` e o HTML em `coverage/lcov-report/`.
- **O que não mudou:** a `jest.config.cjs`, usada por `npm test`, `test:cov` e `test:e2e`. Nenhum teste foi alterado.

## 6. Relatório ligado ao SHA

O script novo é [`backend/scripts/generate-global-coverage-report.mjs`](../../../../../backend/scripts/generate-global-coverage-report.mjs). Ele usa só Node e o TypeScript que o backend já tem, sem dependência nova.

**O que ele faz:**
- Lê os arquivos que o Jest acabou de gravar (`coverage-summary.json` e `coverage-final.json`) e as regras de `collectCoverageFrom` da própria config. Ele não roda testes.
- Monta o inventário de `src/` a cada execução e compara com o que o Jest mediu:
  - arquivo elegível ausente com código executável é falha;
  - arquivo medido fora da regra é falha.
- Recalcula as linhas de cada arquivo a partir do `coverage-final.json` e confere com o `coverage-summary.json`. Qualquer divergência é falha.
- Compara com a meta sem arredondar: `cobertas × 100 ≥ 80 × instrumentadas`.
- Lê o SHA e a execução a cada rodada, sem nenhum SHA fixo no código:
  - `git rev-parse HEAD`;
  - `GITHUB_SHA`;
  - os SHAs de head e base do PR;
  - `GITHUB_RUN_ID`, `GITHUB_RUN_ATTEMPT`, `GITHUB_REF` e `GITHUB_EVENT_NAME`;
  - a branch e a data UTC.

  Num PR, o checkout testado é o merge com a base, e o relatório mostra esse SHA e o SHA de origem do PR separados. Numa execução local com alterações não commitadas, o relatório avisa que o resultado vale para o disco, e não exatamente para o SHA.
- Grava `coverage/relatorio-cobertura-global.md` e `coverage/execucao-cobertura.json`. Na CI, também escreve o relatório no resumo da execução.
- Sai com código 1 quando falta resultado do Jest, quando a integridade falha ou quando a cobertura fica abaixo da meta.

**Conteúdo do relatório:**
- identificação da execução;
- resultado global com numerador, denominador e percentual;
- outras métricas, só informativas;
- cobertura por módulo;
- arquivos com cobertura zero e arquivos com linhas descobertas, com o número das linhas;
- arquivos só de tipos;
- tabela completa por arquivo;
- exclusões com justificativa;
- integridade da medição;
- conclusão.

A pasta `coverage/` continua fora do Git. Os relatórios de cada execução são publicados como artefato, e não versionados.

## 7. Backend CI

Alterações em `.github/workflows/backend-ci.yml`:

1. **Filtros de paths.** `backend/**` foi trocado pelos arquivos que o job realmente usa:
   - `src/**`, `test/**`, `migrations/**` e `scripts/**`;
   - `package.json` e `package-lock.json`;
   - `jest.config.cjs` e `jest-coverage.config.cjs`;
   - `tsconfig*.json` e `nest-cli.json`;
   - `.oxlintrc.json`, que o lint usa, e `.gitattributes`, que define o fim de linha no checkout;
   - o próprio workflow.

   Ficaram de fora `README.md`, `Dockerfile`, `.dockerignore`, `.env.example`, `.nvmrc` e `.prettierrc`, que o job não lê. As branches de push (`test/**`, `main` e `feat/banco-de-dados`) não mudaram.
2. **Step "Global coverage report (S4-QA-04)"**, com `if: always()`. Roda o script sobre a cobertura do step anterior e recebe `PR_HEAD_SHA` e `PR_BASE_SHA` do evento.
3. **Step "Publish coverage artifacts (S4-QA-04)"**, com `if: always()` e `actions/upload-artifact@v4`. O artefato se chama `backend-cobertura-global-<sha>-<run_id>-<tentativa>`, com retenção de 14 dias. Leva:
   - `relatorio-cobertura-global.md` e `execucao-cobertura.json`;
   - `coverage-summary.json` e `coverage-final.json`;
   - `lcov.info` e `lcov-report/`.

**O que não mudou:** o checkout, o Node, o `npm ci`, o PostgreSQL, o lint, o build e o `npm run test:coverage:all`. A suíte roda uma vez só, e o relatório usa o resultado dela.

**Comportamento em falha:** se o threshold ou um teste falhar, o step de testes sai com erro e o job fica reprovado. Os dois steps novos rodam mesmo assim e publicam as evidências, mas o upload não muda o resultado do job. Se os testes quebrarem antes de gravar a cobertura, o relatório diz que não há percentual, e o upload publica o que existir (`if-no-files-found: warn`).

**Segurança:** o upload lista só arquivos de `backend/coverage/`, sem `.env` nem credenciais. A senha do PostgreSQL de teste não vai para nenhum arquivo de cobertura.

## 8. Gatilhos dos outros workflows

Só os filtros de paths foram mexidos. Jobs, comandos, permissões, concorrência e `workflow_dispatch` continuam iguais. **As branches dos eventos `push` do `web-ci.yml` e do `mobile-ci.yml` não foram alteradas, e o `mobile-ci.yml` não foi modificado.**

| Workflow | Antes | Depois | Dependências que justificam os paths |
|---|---|---|---|
| `web-ci.yml` (autoria de Laryssa e Marcella) | `web/**`, `backend/**`, workflow | `web/**`, `backend/src/**`, `backend/migrations/**`, `backend/scripts/migrate.mjs`, `backend/scripts/seed-demo.mjs`, `backend/package*.json`, `backend/tsconfig*.json`, `backend/nest-cli.json`, `backend/.gitattributes`, workflow | O job `cypress` faz `npm ci`, `npm run build`, `db:migrate`, `db:seed:demo` e `node dist/main.js` no backend |
| `s4-qa-01.yml` (Zeton) | sem paths | `mobile/**`, `backend/migrations/**`, `backend/scripts/migrate.mjs`, `backend/scripts/seed-demo.mjs`, `backend/package*.json`, `backend/.gitattributes`, `.github/scripts/s4-qa-01-*`, workflow | O job de banco aplica migrations e seed pelos scripts do backend. Build e smoke usam só `mobile/` e os scripts `s4-qa-01-*`. O código da API não é usado |
| `s4-qa-03-mobile-e2e.yml` (Zeton) | sem paths | `mobile/**`, `backend/src/**`, `backend/migrations/**`, os dois scripts, `backend/package*.json`, `backend/tsconfig*.json`, `backend/nest-cli.json`, `backend/.gitattributes`, `.maestro/**`, `.github/scripts/s4-qa-03-*`, workflow | Sobe a API real (build e `start:prod`), aplica migrations e seed. A fixture lê as contas do `seed-demo.mjs`, e o verify usa o `pg` do backend |

**Simulação local dos filtros (PR para a `main`):**

| Mudança no PR | Workflows acionados |
|---|---|
| Só docs | nenhum |
| `README.md` do backend | nenhum |
| Config ou script de cobertura, teste do backend | backend-ci |
| Código da API (`backend/src`) | backend-ci, web-ci, s4-qa-03 |
| Migration, seed ou lockfile do backend | backend-ci, web-ci, s4-qa-01, s4-qa-03 |
| `tsconfig.build.json` do backend | backend-ci, web-ci, s4-qa-03 |
| App mobile | mobile-ci, s4-qa-01, s4-qa-03 |
| Web | web-ci |
| Fluxo Maestro ou script `s4-qa-03-*` | s4-qa-03 |
| Script `s4-qa-01-*` | s4-qa-01 |

**Status checks obrigatórios.** A API pública do GitHub mostra a `main` com `"protected": false`, sem `required_status_checks` e sem rulesets. Por isso, um workflow que deixa de rodar por causa de paths não fica pendente e não trava PR. Essa consulta foi feita sem autenticação. Se algum desses workflows virar obrigatório no futuro, vai ser preciso um job leve de conclusão.

**Limite conhecido.** O GitHub aplica os paths ao workflow inteiro. No `web-ci.yml`, o job `web` (Vitest e build) ainda roda quando muda só o código da API, porque o job `cypress` precisa rodar nesse caso. Separar os dois exigiria condição por job, o que vai além de mexer em filtros.

## 9. Execução e resultados (local)

### 9.1 Reexecução em `867f408`

Depois da integração da `main`, da `mobile-integracao` e da `feature/web-sonally`, a medição foi repetida em 07/12/2026, das 21:03 às 21:05, num PostgreSQL 17.11 descartável novo (porta local `55435`, fuso UTC, removido no fim).

| Verificação | Resultado |
|---|---|
| `npm run lint` | Aprovado |
| `npm run build` | Aprovado |
| `npm run test:coverage:all` | 39/39 suítes (25 unitárias com 281 testes e 14 E2E com 172 testes), 453/453 testes, 81 s. Threshold atendido |
| Relatório do script | APROVADO: 1.404/1.462 linhas (96,03%), 41 arquivos, integridade conferida |

O resultado é igual ao da medição em `288d38c`, descrita abaixo. Isso era esperado: entre `288d38c` e `867f408`, os commits integrados mudaram só `mobile/` e `web/`, e nenhum arquivo de `backend/` (`git diff --stat 288d38c 867f408`). Os números por módulo e a lista de arquivos com linhas descobertas também são os mesmos.

### 9.2 Primeira medição em `288d38c`

Ambiente:
- Windows 11 com Node 24.13.1. O backend declara `>=24.15.0`, e na CI roda com 24.15.0.
- PostgreSQL 17 descartável num container próprio (`postgres:17-bookworm`), em `127.0.0.1:55434`, com senha gerada para a execução e removido no fim.
- O `DATABASE_URL` foi passado pelo ambiente. Antes da execução foi conferido que a variável de ambiente prevalece sobre o `backend/.env`, então o banco de desenvolvimento não foi usado.

| Verificação | Comando | Resultado |
|---|---|---|
| Lint | `npm run lint` | Aprovado (exit 0) |
| Build | `npm run build` | Aprovado (exit 0) |
| Testes e cobertura | `npm run test:coverage:all` | **39/39 suítes** (25 unitárias e 14 E2E) e **453/453 testes** aprovados, em 89 s. Threshold atendido (exit 0) |
| Relatório | `node scripts/generate-global-coverage-report.mjs` | APROVADO, com integridade conferida (exit 0) |
| Threshold reprovando | Mesma config, rodando só `src/app.controller.spec.ts` | O Jest sai com 1: `Coverage for lines (0.41%) does not meet "global" threshold (80%)`. O script também reprova. O denominador continua com 41 arquivos e 1.462 linhas, e 32 arquivos aparecem com 0 linhas cobertas |
| Sem resultados do Jest | Script rodado com `coverage/` vazia | "REPROVADO: o Jest não gerou os resultados de cobertura." (exit 1) |
| YAML dos 5 workflows | Leitura com `js-yaml` e simulação dos paths | Todos válidos. Eventos e jobs preservados. O diff de `web-ci`, `s4-qa-01` e `s4-qa-03` só mexe em listas de paths |

O teste de threshold e o de ausência de resultados não alteraram nenhum arquivo do projeto. A cobertura completa foi guardada antes e restaurada depois.

### Resultado global

| Métrica | Resultado |
|---|---:|
| Linhas cobertas | 1.404 |
| Linhas instrumentadas | 1.462 |
| Cobertura global de linhas | **96,03%** |
| Meta mínima | 80% |
| Resultado da meta | **Aprovado** |
| Arquivos no denominador | 41 (34 com código e 7 só de tipos) |

Métricas informativas: statements 94,25% (1.474/1.564), branches 84,81% (1.033/1.218) e functions 99,27% (271/273).

### Cobertura por módulo

| Módulo | Arquivos | Linhas cobertas | Linhas instrumentadas | Cobertura |
|---|---:|---:|---:|---:|
| Aplicação (raiz de `src`) | 2 | 6 | 6 | 100,00% |
| Autenticação (`auth`) | 9 | 78 | 81 | 96,30% |
| Persistência (`database`) | 1 | 26 | 29 | 89,66% |
| Estudos e operações clínicas (`studies`) | 25 | 937 | 988 | 94,84% |
| Modelos e validações da API (`swagger`) | 1 | 268 | 268 | 100,00% |
| Usuários (`users`) | 3 | 89 | 90 | 98,89% |

### Arquivos sem cobertura e com linhas descobertas

Nenhum arquivo do denominador ficou com cobertura zero. Onze arquivos têm linhas descobertas. Os cinco de menor cobertura:

| Arquivo | Cobertas / total | Cobertura |
|---|---:|---:|
| `src/database/database.service.ts` | 26/29 | 89,66% |
| `src/auth/auth.service.ts` | 10/11 | 90,91% |
| `src/studies/studies.service.ts` | 132/144 | 91,67% |
| `src/studies/participant-visits.service.ts` | 265/288 | 92,01% |
| `src/auth/token.util.ts` | 25/27 | 92,59% |

A lista completa, com o número de cada linha descoberta, fica no relatório gerado pelo script. São dados de cobertura, e não defeitos funcionais.

## 10. Critérios de aceite

| Critério | Situação |
|---|---|
| Todos os módulos de negócio no denominador | Atendido (auth, database, studies, users, swagger e raiz) |
| Arquivos sem testes contabilizados | Atendido (seção 3 e teste de threshold) |
| Exclusões só de testes, bootstrap, configuração e gerados | Atendido (seção 4) |
| `api.models.ts` não excluído | Atendido |
| `*.types.ts` não excluídos de forma indiscriminada | Atendido |
| Configuração do Jest documentada | Atendido (seção 5) |
| Testes unitários e E2E na mesma cobertura | Atendido (25 unitárias e 14 E2E na mesma execução) |
| Limite global de linhas em 80% | Atendido |
| CI falha abaixo do limite | Comprovado localmente (o Jest sai com 1). **Falta confirmar no GitHub Actions** |
| Numerador e denominador no relatório | Atendido |
| Cobertura por módulo | Atendido |
| Arquivos sem cobertura identificados | Atendido |
| SHA testado registrado | Atendido no script. **Falta a execução no GitHub com o SHA final** |
| Relatório publicado como artefato | Configurado. **Falta confirmar no GitHub Actions** |
| Backend CI reaproveita a suíte existente | Atendido (nenhuma instalação, banco ou suíte repetida) |
| Gatilhos compatíveis com as dependências | Atendido (seção 8) |
| Mudanças sem relação não acionam testes pesados | Atendido na simulação. **Falta observar no GitHub** |
| Gatilhos manuais preservados | Atendido (`s4-qa-01` e `s4-qa-03` mantêm `workflow_dispatch`) |
| Nenhum status check obrigatório pendente | Atendido (a `main` não tem checks obrigatórios) |
| Documentação criada | Atendido (este relatório) |
| Trabalho dos colegas preservado | Atendido. Nenhum código de produção ou teste foi alterado, e o `mobile-ci.yml` e as branches de push do `web-ci.yml` não mudaram |

## 11. Pendências desta task

1. **Rodar o Backend CI no GitHub Actions** e conferir três coisas:
   - o artefato `backend-cobertura-global-<sha>-<run_id>-<tentativa>`;
   - o relatório no resumo da execução;
   - num PR, a diferença entre o SHA testado (merge) e o SHA de origem.

   Até lá, a publicação está configurada, mas não foi validada.
2. **Medir no SHA final da entrega.** O resultado da seção 9 vale para a árvore local sobre `867f408`, com as alterações desta task ainda não commitadas.

   O Backend CI só roda quando muda algum path do backend, e ele não tem `workflow_dispatch`. Acrescentar esse gatilho não estava na autorização. Se o último commit da entrega não mexer no backend, a última medição publicada vai estar num SHA anterior, embora com o mesmo código do backend. Para medir exatamente no SHA final, uma opção é acrescentar `workflow_dispatch` ao `backend-ci.yml`, o que depende de autorização.
3. **Lint do script.** O `npm run lint` cobre só `src/` e `test/`, então o script novo, que fica em `scripts/`, não passa pelo oxlint. Ele foi conferido pelas execuções da seção 9.

## 12. Arquivos da task

| Arquivo | Situação |
|---|---|
| `backend/scripts/generate-global-coverage-report.mjs` | Novo |
| `docs/releases/release2/sprint04/testes/relatorio-s4-qa-04-cobertura-global-backend.md` | Novo (este documento) |
| `backend/jest-coverage.config.cjs` | Alterado: uma exclusão, os reporters e o threshold |
| `.github/workflows/backend-ci.yml` | Alterado: paths e dois steps no fim do job |
| `.github/workflows/web-ci.yml` | Alterado: só a lista de paths do backend |
| `.github/workflows/s4-qa-01.yml` | Alterado: só os paths |
| `.github/workflows/s4-qa-03-mobile-e2e.yml` | Alterado: só os paths |
