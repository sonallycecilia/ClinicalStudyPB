# ClinicalStudyPB — API

API REST desenvolvida em TypeScript e NestJS, com persistência em PostgreSQL.

## Documentação da API

Com o backend em execução, acesse a interface Swagger UI em [`http://localhost:3000/api`](http://localhost:3000/api). A especificação OpenAPI em JSON está disponível em [`http://localhost:3000/api-json`](http://localhost:3000/api-json). Se a variável `PORT` estiver configurada, substitua `3000` pela porta escolhida.

As rotas protegidas usam autenticação HTTP Bearer com o token JWT retornado por `POST /auth/login`. Na Swagger UI, execute o login, copie `accessToken` e use **Authorize** para informá-lo como Bearer token. Os recursos e permissões documentados refletem os guards aplicados nos controllers.

## Pré-requisitos

- Node.js 24.15.0 ou superior na linha 24 (`.nvmrc` indica a linha 24).
- npm, incluído com o Node.js.
- PostgreSQL para execução local da API.

Execute os comandos abaixo dentro da pasta `backend/`.

## Instalação e desenvolvimento

```powershell
npm ci
Copy-Item .env.example .env
npm run start:dev
```

Em Linux/macOS, use `cp .env.example .env`.
O arquivo `.env` é opcional e não deve ser versionado.

Com o PostgreSQL do Docker Compose, troque a porta de `DATABASE_URL` no `.env` para `5433`; a `5432` do exemplo pode pertencer a outro PostgreSQL instalado na máquina. Antes do primeiro `start:dev`, aplique as migrations com `npm run db:migrate`. O seed fictício está descrito no [README do banco](../docs/releases/release1/sprint01/banco_de_dados/README-BD.md#seed-de-demonstração).

A rota `GET /` em `http://localhost:3000` retorna `Hello World!`.
A variável `PORT` permite alterar a porta; o valor padrão é `3000`.

Para formatar o código, execute:

```bash
npm run format
```

## Execução do build

Para gerar a versão compilada:

```bash
npm run build
```

Para executar a aplicação compilada:

```bash
npm run start:prod
```

## Estrutura principal

```text
backend/
├── migrations/
│   ├── 001_create_usuarios.sql
│   ├── 002_create_sessoes.sql
│   └── 003_create_estudos.sql
├── scripts/
│   ├── migrate.mjs
│   └── seed-demo.mjs
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── app.controller.ts
│   ├── app.service.ts
│   ├── auth/
│   ├── database/
│   ├── studies/
│   │   ├── criteria.controller.ts
│   │   └── visits.controller.ts
│   └── users/
├── test/
│   ├── app.e2e-spec.ts
│   ├── access.e2e-spec.ts
│   ├── studies.e2e-spec.ts
│   ├── database-test-app.ts
│   └── jest-e2e.config.cjs
├── jest.config.cjs
├── jest-coverage.config.cjs
└── package.json
```

A pasta `src/` contém a implementação da API, organizada por responsabilidades. `auth/` trata autenticação e sessões, `database/` gerencia o pool PostgreSQL, `users/` implementa o CRUD de usuários e `studies/` implementa estudos clínicos associados ao pesquisador autenticado. A pasta `migrations/` evolui o schema versionado; `scripts/` aplica migrations e cria dados fictícios apenas quando explicitamente habilitado.

## Visitas previstas

As rotas abaixo exigem autenticação de pesquisador e aceitam apenas estudos pertencentes ao pesquisador autenticado:

- `GET /studies/:studyId/visits` e `GET /studies/:studyId/visits/:visitId`: listar e consultar visitas previstas.
- `POST /studies/:studyId/visits`: cadastrar visita com `name` e `order` obrigatórios; `intervalDays` e `description` são opcionais.
- `GET /studies/:studyId/visits/:visitId/activities`: listar as atividades de uma visita.
- `POST /studies/:studyId/visits/:visitId/activities`: cadastrar atividade com `name` e `type` obrigatórios; `description` é opcional.

O identificador do estudo e o identificador da visita são validados como UUIDs. A ordem da visita deve ser única dentro do estudo, e a atividade só pode ser associada a uma visita do estudo informado.
Os corpos de cadastro são validados pelos DTOs com `class-validator` e `class-transformer`, usando `ValidationPipe` local às rotas de criação. Campos desconhecidos são rejeitados; textos são removidos de espaços nas pontas antes da validação.

## Estados do estudo (RF07)

Os estudos iniciam em `planejamento` e persistem um dos estados `planejamento`, `recrutamento`, `execução` ou `encerrado`. O endpoint `PATCH /studies/:id/status` recebe `{ "status": "recrutamento" }` e permite somente avanços sequenciais: planejamento → recrutamento → execução → encerrado. Estados desconhecidos ou transições inválidas retornam `400`; estudos encerrados continuam consultáveis, mas não podem ser atualizados nem receber novos critérios, visitas ou atividades.

## Candidatos (RF08)

`POST /studies/:studyId/candidates` exige `id_usuario` (UUID de uma conta existente, ativa e de perfil `Participante`), além de `name` obrigatório e `email` opcional. Use o campo `id` retornado por `GET /users/eligible-participants` como `id_usuario`. O backend revalida a conta e a fase do estudo sob bloqueio, e persiste o vínculo na mesma transação do cadastro. 

O sucesso retorna `201` com os campos anteriores e `id_usuario`. Vínculo ausente, UUID inválido ou conta inexistente, inativa ou de outro perfil retornam `422` com `{ "codigo": "CONTA_PARTICIPANTE_INVALIDA", "mensagem": "Selecione uma conta de participante ativa.", "campo": "id_usuario" }`. A mesma conta no mesmo estudo retorna `409`, inclusive em concorrência; em estudos distintos é permitida. Os demais erros de DTO continuam `400` pelo padrão NestJS, assim como UUID inválido no caminho. Sem sessão retorna `401`; sem autorização, `403`; estudo inexistente, `404`.

`GET` no mesmo caminho lista inclusive candidatos legados com `id_usuario: null`. Pesquisadores ativos acessam somente estudos próprios; Coordenadores ativos acessam todos os estudos em `recrutamento`, sem vínculo individual no modelo atual. Estudos encerrados não aceitam cadastro. Os corpos são validados pelo `ValidationPipe` com DTO, `class-validator` e `class-transformer`. A política anterior do Pesquisador proprietário foi preservada; 

Candidatos sem conta continuam consultáveis (listagem, avaliações e consentimentos históricos), mas novos registros retornam `422` com código `CANDIDATO_SEM_VINCULO`, sem alterar históricos ou vagas. Não há associação automática por nome/e-mail nem migração de históricos. O schema permanece anulável para preservar os legados.

### Avaliação de elegibilidade (RF09)

`POST /studies/:studyId/candidates/:candidateId/eligibility-assessments` recebe `evaluations`, uma resposta para cada critério ativo do estudo (`criterionId`, `result` e `observation` opcional). O backend rejeita critérios duplicados, ausentes ou pertencentes a outro estudo e persiste a avaliação em uma transação. Todos os critérios de inclusão atendidos e os de exclusão não atendidos tornam o candidato `Elegível`; uma falha de inclusão ou critério de exclusão atendido torna-o `Inelegível`; respostas pendentes sem reprovação mantêm `Em avaliação`. Reenvios atualizam (upsert) a resposta anterior. `GET` no mesmo caminho consulta a avaliação persistida.

Os Coordenadores ativos podem acessar `GET /studies/:studyId/criteria` e `GET/POST /studies/:studyId/candidates/:candidateId/eligibility-assessments` em estudos em `recrutamento`. A permissão é verificada nos guards e nos services; o registro revalida a fase sob bloqueio do estudo e persiste o usuário autenticado como avaliador. A propriedade continua obrigatória para Pesquisadores. Edição de critérios continua restrita ao proprietário. O frontend reutiliza o modal existente, consulta critérios e avaliações reais e apresenta o status calculado pelo backend.

### Consentimento simulado (RF10)

`GET /studies/:studyId/candidates/:candidateId/consents` consulta o registro mais recente; `status: null` indica ausência de registro. `POST` no mesmo caminho recebe `status` (`Registrado`, `Recusado` ou `Revogado`), `termVersion` obrigatório com até 50 caracteres e `observation` opcional com até 2.000 caracteres.

 Pesquisadores continuam restritos aos estudos próprios e não podem gravar em estudos encerrados. A identidade de quem registra vem da sessão autenticada. O consentimento não altera a elegibilidade nem realiza inclusão automática.

O modal existente consulta e registra os dados reais, apresenta a resposta persistida e mantém o aviso de simulação acadêmica.

### Inclusão de participantes (RF11)

`POST /studies/:studyId/candidates/:candidateId/include` não exige corpo. A política aprovada para RF11 permite Coordenadores ativos em estudos em `recrutamento`, preservando o acesso do Pesquisador aos próprios estudos e o bloqueio de estudos encerrados. A verificação é específica desse endpoint e revalida a fase dentro da transação, sob `FOR UPDATE` no estudo.

O backend exige elegibilidade aprovada, todos os critérios ativos atendidos segundo seu tipo, último consentimento `Registrado` e vaga disponível. A mesma transação cria a participação, atualiza o candidato para `Incluído` e incrementa o contador do estudo. Os bloqueios do estudo e candidato protegem contra duplicação e disputa pela última vaga. Uma rejeição reverte a operação inteira.

O frontend confirma a identidade e os campos da resposta, retorna aos detalhes somente após sucesso válido e reconsulta a listagem. Erros mantêm a confirmação aberta.
