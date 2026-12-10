# S4-QA-06 — Ensaio de instalação e demonstração

| Item | Valor |
|---|---|
| Data do ensaio | 08/12/2026, das 16:00 às 16:16 (horário de Brasília) |
| Responsável | QA |
| Commit usado | `dd701be23f6c568868c8a66fe75159e528adb306` (`feature/QA-zeton`, árvore de trabalho limpa) |
| Evidências | [`evidencias-s4-qa-06/`](evidencias-s4-qa-06/) |

## 1. Objetivo

Verificar se uma pessoa que acabou de obter o repositório consegue preparar o ambiente e demonstrar o sistema seguindo só a documentação. O ensaio cobre:

- instalação das dependências;
- banco PostgreSQL, migrations e seed;
- API e Web;
- aplicativo Mobile;
- login de cada uma das quatro contas fictícias no cliente certo.

Nenhum código, seed, migration, Compose ou workflow foi alterado. Também não foram criados dados extras para preencher as telas.

## 2. Versão do código e ambiente limpo

O commit `dd701be` é o merge da branch `mobile-integracao-2` em `feature/QA-zeton`. A árvore de arquivos dele (`b97c5eab39a54c32dc186b0d081ec49686adae64`) é idêntica à do commit anterior `005e925`. O merge não trouxe nenhuma mudança de conteúdo, porque o que havia na `mobile-integracao-2` já estava na branch.

A cópia foi gerada com `git archive --format=zip HEAD` e extraída em `C:\s4qa06\ensaio-202612081600`, fora do repositório.

| Verificação | Resultado |
|---|---|
| Arquivos na cópia | 714, o mesmo total de `git ls-files` |
| `node_modules`, `.env`, `.expo`, `dist`, `coverage` | Nenhum presente antes do ensaio |
| sha256 do zip | `4fe0568e89d0be165d70a7fca1cf1e4f31c54dc040554609a2402209e5083b83` |
| Projeto Docker Compose | `clinicalstudy-s4-qa-06-202612081600`, com volume e rede próprios |

As portas padrão estavam ocupadas na hora do ensaio:
- 5433, 3000 e 5173, pelo projeto `clinicalstudypb` de desenvolvimento;
- 5432, pelo serviço `postgresql-x64-18` do Windows.

Nenhum desses serviços foi parado. Na cópia, e só nela, foi criado um `compose.override.yaml` temporário que troca as portas publicadas e as URLs que dependem delas:

| Serviço | Porta padrão | Porta do ensaio |
|---|---|---|
| PostgreSQL | 5433 | 5443 |
| API | 3000 | 3010 |
| Web | 5173 | 5183 |

O `docker compose config` confirmou o nome do projeto, o volume `clinicalstudy-s4-qa-06-202612081600_postgres_data` e as portas ([`metadados/compose-config.yaml`](evidencias-s4-qa-06/metadados/compose-config.yaml)). Nas seções seguintes, onde a documentação diz 5433, 3000 e 5173, o ensaio usou 5443, 3010 e 5183.

## 3. Sistema e versões

| Item | Versão |
|---|---|
| Sistema operacional | Windows 11 Pro 10.0.26300 |
| Git | 2.55.0 |
| Node.js | 24.23.0 (atende `>=24.15.0 <25`) |
| npm | 11.21.3 |
| Docker / Compose / Engine | 29.9.2 / v5.6.1 / Docker Desktop 29.9.2 |
| PostgreSQL do Compose | 17.11 (`postgres:17-bookworm`) |
| Expo SDK do projeto / Expo CLI | 58.0.17 / 58.1.14 |
| Expo Go no emulador | 58.0.6 |
| Android Emulator / AVD | 37.3.10, `s4qa03-api34` (Android 14, API 34) |

Na auditoria feita antes do primeiro ensaio, a máquina estava com o Node 24.13.1, abaixo do mínimo do backend. O Node foi atualizado depois disso. O Expo Go foi instalado no emulador pelo próprio Expo CLI (`npm run android`) na primeira execução do ensaio e já estava presente nesta. A lista completa está em [`metadados/versoes.txt`](evidencias-s4-qa-06/metadados/versoes.txt).

## 4. Caminho Docker Compose (Release 1, seção 5.1)

| Passo | Comando | Resultado |
|---|---|---|
| Subida | `docker compose up --build -d --wait` | Ok em 22 s, com reaproveitamento do cache de build existente na máquina. |
| Build do zero | `docker compose build --no-cache --pull` e depois `up -d --wait` | Build em 69 s e subida em 16 s. |
| Serviços | `docker compose ps` | postgres e backend healthy; web em execução. |
| API | `GET /`, `/api`, `/api-json` | 200 |
| Web | `GET /` | 200 |

Observações:
- O log do backend mostra as 25 migrations aplicadas, `Banco atualizado.`, a mensagem do seed e `Nest application successfully started` ([`logs/backend-inicial.log`](evidencias-s4-qa-06/logs/backend-inicial.log)).
- O serviço `web` não tem healthcheck no `compose.yaml`. Para ele, o `--wait` só espera o container estar rodando, por isso a Web foi conferida por HTTP ([`logs/http.txt`](evidencias-s4-qa-06/logs/http.txt)).

## 5. Migrations

| Verificação | Resultado |
|---|---|
| Versão do PostgreSQL | 17.11 |
| Arquivos `NNN_nome.sql` em `backend/migrations/` | 25 |
| Registros em `schema_migrations` | 25 (`001_create_usuarios.sql` a `025_pedidos_decisoes_contrato.sql`) |
| Tabelas no schema `public` | 18: as 17 de negócio mais `schema_migrations` |
| Reexecução de `db:migrate` no container | Só `Banco atualizado.`, nada reaplicado |
| Reexecução pelo Windows (caminho manual, bash e PowerShell) | Só `Banco atualizado.` |
| Recriação dos containers após o build sem cache | Só `Banco atualizado.` |

As consultas usadas estão em [`logs/consultas.sql`](evidencias-s4-qa-06/logs/consultas.sql), e os resultados em [`logs/banco-apos-compose.txt`](evidencias-s4-qa-06/logs/banco-apos-compose.txt).

## 6. Seed

### 6.1 Contas

As consultas foram só de leitura, sem `senha_hash` e sem `senha_salt`.

| Nome | E-mail | Perfil | Situação |
|---|---|---|---|
| Ana Souza | `ana.souza@clinicalstudypb.test` | Administrador | Ativo |
| Marina Costa | `marina.costa@clinicalstudypb.test` | Pesquisador | Ativo |
| Rafael Lima | `rafael.lima@clinicalstudypb.test` | Coordenador | Ativo |
| Bianca Oliveira | `bianca.oliveira@clinicalstudypb.test` | Participante | Ativo |

São 4 contas, uma de cada perfil, todas ativas.

### 6.2 Estudos

| Código | Título | Pesquisadora | Período | Situação | Limite | `participantes_vinculados` |
|---|---|---|---|---|---|---|
| EST-001 | Qualidade do sono | Marina Costa | 01/04/2026 a 28/11/2026 | planejamento | 30 | 18 |
| EST-002 | Acomp. da pressão arterial | Marina Costa | 06/05/2026 a 30/12/2026 | planejamento | 25 | 11 |
| EST-003 | Hábitos de atividade física | Marina Costa | 11/01/2027 a 30/06/2027 | planejamento | 20 | 0 |

Logo depois do seed, o banco tinha 0 candidatos, 0 participações, 0 visitas e 0 vínculos em `estudos_coordenadores`.

### 6.3 Idempotência

O seed foi executado quatro vezes no mesmo volume:
- na subida do Compose;
- por `docker compose exec`;
- pelo Windows, com o bloco de comandos literal do guia;
- na recriação dos containers.

A contagem e os md5 das linhas de `usuarios` e `estudos` (calculados sem hash e sem salt) ficaram iguais em todas as comparações:
- usuários: `d08cf9fc78df847a3ca00519b33e657b`;
- estudos: `ae230a74ba91d0ae72aea3801615365e`.

Não houve duplicação nem sobrescrita ([`logs/banco-apos-reexecucao.txt`](evidencias-s4-qa-06/logs/banco-apos-reexecucao.txt), [`logs/banco-apos-rebuild.txt`](evidencias-s4-qa-06/logs/banco-apos-rebuild.txt)).

### 6.4 Proteção

| Situação | Resultado |
|---|---|
| `ALLOW_DEMO_SEED` vazia | Recusado, código de saída 1 |
| `ALLOW_DEMO_SEED=false` | Recusado, código de saída 1 |
| `NODE_ENV=production` com `ALLOW_DEMO_SEED=true` | Recusado, código de saída 1 |
| Pelo Windows, sem a variável | Recusado |

Em todos os casos a mensagem foi: `Seed fictício exige ALLOW_DEMO_SEED=true e ambiente fora de produção.` ([`logs/idempotencia-e-protecao.log`](evidencias-s4-qa-06/logs/idempotencia-e-protecao.log))

## 7. Caminho de execução local (Release 1, seção 5.2)

| Passo | Resultado |
|---|---|
| `npm ci` na raiz | Ok, 14 s |
| `npm ci --prefix backend` | Ok, 150 s |
| `npm ci --prefix web` | Ok, 34 s |
| `npm ci --prefix mobile` | Ok, 123 s |
| `backend/.env` copiado do exemplo, sem ajustar a porta | A conexão foi para o PostgreSQL 18 nativo do Windows na 5432 e falhou com `28P01` (autenticação). Houve só a tentativa de conexão; nenhuma migration rodou nesse banco. |
| `backend/.env` com a porta do PostgreSQL do Compose | `db:migrate` ok, nada reaplicado. |
| Bloco do seed em PowerShell, literal do guia | Ok; a variável foi removida ao final. |
| `npm run dev:backend` | API local ok, com 4 de 4 contas autenticadas. |
| `npm run dev:web` literal | O Vite iniciou na 5173 mesmo com a porta publicada pelo Docker: ele escuta em `0.0.0.0` e o Docker em `127.0.0.1`, e o Windows aceita as duas ligações. O `--strictPort` não detectou o conflito. |
| Web local na 5184 | Login dos três perfis Web ok, com CORS ok. |

Evidências: [`logs/caminho-manual-backend.log`](evidencias-s4-qa-06/logs/caminho-manual-backend.log), [`logs/caminho-manual-powershell.log`](evidencias-s4-qa-06/logs/caminho-manual-powershell.log), [`logs/caminho-manual-web.log`](evidencias-s4-qa-06/logs/caminho-manual-web.log), [`logs/web-local-logins.log`](evidencias-s4-qa-06/logs/web-local-logins.log).

`npm run dev` e `npm run dev:all` não foram executados como estão. Os dois fixam a Web na 5173, que estava em uso pelo ambiente de desenvolvimento, e a regra do ensaio era não parar esse ambiente. O guia já deixa claro que `dev:all` não aplica migrations nem seed, e o script confirma isso: ele só roda `docker compose up -d --wait postgres` antes dos processos.

O npm 11.21 avisou que não executou scripts de instalação ainda não liberados em `allowScripts`:
- backend: `@parcel/watcher`, `@scarf/scarf`, `unrs-resolver`;
- web: `cypress`, `esbuild`;
- mobile: `@parcel/watcher`, `unrs-resolver`.

Isso não afetou a API, a Web nem o Mobile. A consequência prática é que o binário do Cypress não foi baixado, então quem for rodar o E2E Web precisa instalá-lo à parte ([`logs/npm-ci.log`](evidencias-s4-qa-06/logs/npm-ci.log)).

## 8. Autenticação pela API

Para cada conta foram feitos `POST /auth/login`, `GET /auth/me`, `POST /auth/logout` e um novo `GET /auth/me`. Os logs não registram senha nem token.

| Conta | Login | `/auth/me` | Perfil e situação | Logout | `/auth/me` após logout |
|---|---|---|---|---|---|
| Ana Souza | 201 | 200 | Administrador, Ativo | 201 | 401 |
| Marina Costa | 201 | 200 | Pesquisador, Ativo | 201 | 401 |
| Rafael Lima | 201 | 200 | Coordenador, Ativo | 201 | 401 |
| Bianca Oliveira | 201 | 200 | Participante, Ativo | 201 | 401 |

Como controle negativo, uma senha incorreta resultou em 401. O mesmo teste foi repetido na API local e depois do build sem cache, com 4 de 4 nas duas vezes ([`logs/api-autenticacao.log`](evidencias-s4-qa-06/logs/api-autenticacao.log), [`logs/api-local-autenticacao.log`](evidencias-s4-qa-06/logs/api-local-autenticacao.log), [`logs/api-autenticacao-apos-rebuild.log`](evidencias-s4-qa-06/logs/api-autenticacao-apos-rebuild.log)).

## 9. Demonstração Web

O login foi feito pela tela, com o Chrome 158 em modo headless e perfil temporário. A captura só era feita depois do redirecionamento, sem nenhum campo preenchido. Ao final de cada perfil, o logout foi feito pelo botão **Sair**.

| Perfil | Rota após o login | O que a tela mostra | Captura |
|---|---|---|---|
| Administrador (Ana) | `/usuarios` | 4 contas cadastradas e 4 ativas, com a listagem das quatro contas do seed | [01-admin-usuarios.png](evidencias-s4-qa-06/capturas/01-admin-usuarios.png) |
| Pesquisador (Marina) | `/estudos` | 3 estudos, todos em planejamento | [02-pesquisador-estudos.png](evidencias-s4-qa-06/capturas/02-pesquisador-estudos.png) |
| Coordenador (Rafael) | `/coordenador/painel` | "Nenhum estudo disponível", 0 participantes ativos e 0 visitas | [03-coordenador-painel.png](evidencias-s4-qa-06/capturas/03-coordenador-painel.png) |
| API | `/api` (Swagger) | Documentação carregada, com 58 operações | [06-api-disponivel.png](evidencias-s4-qa-06/capturas/06-api-disponivel.png) |

No caminho local, os mesmos três logins foram repetidos contra a API 3011 e a Web 5184 ([capturas/caminho-manual-web/](evidencias-s4-qa-06/capturas/caminho-manual-web/)).

## 10. Demonstração Mobile

| Item | Resultado |
|---|---|
| Configuração | `mobile/.env` criado a partir do exemplo, com `EXPO_PUBLIC_API_URL=http://10.0.2.2:3010`. Sem isso, o padrão do Android, `10.0.2.2:3000`, levaria o app à API do ambiente de desenvolvimento. |
| `npm run android` | O Expo abriu o projeto no Expo Go do emulador e gerou o bundle em 20 s. |
| Login da Bianca | Ok na primeira tentativa, com envio às 16:12:06. Tela inicial com "Olá, Bianca". |
| Estudos | "Você ainda não participa de nenhum estudo." |
| Visitas | "Você não tem próximas visitas agendadas." |
| Perfil | Bianca Oliveira, Participante. |
| Logout | Pelo botão **Sair da conta**; o app voltou ao login, e o banco ficou com 0 sessões ativas para todos os perfis ([`logs/sessoes-apos-logout.txt`](evidencias-s4-qa-06/logs/sessoes-apos-logout.txt)). |

| Captura | Conteúdo |
|---|---|
| [04-participante-mobile.png](evidencias-s4-qa-06/capturas/04-participante-mobile.png) | Tela inicial e estudos vazios |
| [05-participante-visitas.png](evidencias-s4-qa-06/capturas/05-participante-visitas.png) | Visitas vazias |
| [07-participante-perfil.png](evidencias-s4-qa-06/capturas/07-participante-perfil.png) | Conta da participante |

A prévia Expo Web não foi usada, e as variáveis `EXPO_PUBLIC_DEMO_*` não foram definidas. Não houve teste em celular físico. O simulador iOS exige macOS.

## 11. Limitações conhecidas da massa de demonstração

Estes estados vazios são o comportamento esperado do seed atual e não indicam falha de instalação:

- Bianca não tem candidato, participação nem visitas, por isso Estudos e Visitas ficam vazios no Mobile.
- Rafael não tem vínculo em `estudos_coordenadores`, e os três estudos estão em planejamento, por isso o painel mostra "Nenhum estudo disponível".
- O campo `participantes_vinculados` dos estudos vem preenchido pelo seed (18, 11 e 0), e a tela da pesquisadora exibe esses números ("18 de 30 participantes"), embora não exista nenhuma participação real no banco.

## 12. Lacunas encontradas na documentação

| Nº | Documento | Lacuna | Evidência |
|---|---|---|---|
| L1 | Release 1, §4 (pré-requisitos), e `backend/README.md` | Pedem "Node.js 24" ou "Node.js 24 LTS". Um Node 24.13.1, que era o desta máquina na auditoria, atende a esse texto, mas não ao `engines` do backend (`>=24.15.0 <25`). | `backend/package.json` e a auditoria |
| L2 | `backend/README.md` | Manda copiar o `.env.example` e rodar `start:dev`, sem avisar que a porta precisa ser 5433 com o banco do Compose e sem mencionar `db:migrate`. Em máquina com PostgreSQL nativo, a conexão vai para o banco errado. | Seção 7, erro `28P01` |
| L3 | Release 1, §5.1 | Só mostra `docker compose up --build` em primeiro plano. Não diz como subir em segundo plano esperando os serviços nem como confirmar que migrations e seed terminaram. | Seção 4 |
| L4 | `mobile/README.md`, seção "Conta de demonstração" | Diz que "depois do login, o modo local disponibiliza o estudo fictício sem exigir vínculo real". Isso só vale com `EXPO_PUBLIC_DEMO_STUDY=1`; sem a variável, as listas vêm vazias. | Seção 10 |
| L5 | `README-BD.md`, §3 e §6 | Lista as migrations `001` a `015`, mas são 25. A §6 não cita `aceites_participante`, `solicitacoes_retirada` e `estudos_coordenadores`. O exemplo de numeração (`016_create_...`) já foi usado. | Seção 5 |
| L6 | `README.md` (raiz) | Não tem um início rápido; o caminho até o comando de subida passa por dois documentos. | — |

Pontos só registrados, sem proposta de mudança nesta task:
- A Release 2 (§4) ainda fala em "17 migrations SQL".
- O `backend/.env.example` tem uma linha de comentário duplicada e não lista `MOBILE_WEB_ORIGIN`.
- A §8 da Release 1 descreve o Mobile da época da Release 1.
- O serviço `web` do Compose não tem healthcheck.
- O npm 11.21 bloqueia scripts de instalação por padrão (seção 7).
- No Windows, `dev:web` sobe mesmo com a 5173 publicada pelo Docker (seção 7).
- Na primeira execução do ensaio, com a mesma árvore de código, o Expo Go ficou parado em "Bundling" ao abrir o projeto pelo IP da rede e só carregou via `adb reverse tcp:8081 tcp:8081`. Na mesma execução, a primeira tentativa de login Mobile não recebeu resposta em 15 s com a máquina carregada. Nesta execução, nenhum dos dois se repetiu. Por isso esses pontos não geraram proposta de mudança na documentação; as evidências daquela execução foram descartadas.

## 13. Alterações propostas nos READMEs

As propostas abaixo foram autorizadas e aplicadas em 08/12/2026, com o texto exato apresentado aqui. A seção 14 registra o que foi alterado em cada arquivo.

### P1: `README.md` (L6)

Nova seção antes de "Documentação":

````markdown
## Início rápido

Pré-requisitos: Docker Desktop em execução e, para os comandos locais, Node.js 24.15.0 ou superior na linha 24.

```powershell
docker compose up --build -d --wait
```

A web fica em `http://localhost:5173` e a API em `http://localhost:3000`. O Compose aplica as migrations e cria as contas fictícias acima. O aplicativo mobile não é iniciado pelo Compose; veja o [README do mobile](mobile/README.md). O passo a passo completo está no [guia de instalação](docs/releases/release1/README.md#5-instalação-e-execução).
````

### P2: `docs/releases/release1/README.md` (L1 e L3)

- §4, em "Pré-requisitos": trocar "Node.js 24 para os comandos locais do backend e npm" por "Node.js 24.15.0 ou superior na linha 24 (confira com `node --version`) para os comandos locais do backend e npm". Trocar "Expo Go em dispositivo físico ou um emulador Android" por "Expo Go compatível com o SDK 58 em dispositivo físico, ou Android SDK com um emulador (AVD) configurado".
- §5.1, depois do primeiro bloco:

````markdown
Para subir em segundo plano e aguardar o banco e a API ficarem prontos:

```powershell
docker compose up --build -d --wait
docker compose logs backend
```

No log do backend, `Banco atualizado.` indica as migrations aplicadas, e a mensagem do seed aparece em seguida.
````

### P3: `backend/README.md` (L1 e L2)

- Em "Pré-requisitos": trocar "Node.js 24 LTS (indicado também em `.nvmrc`)" por "Node.js 24.15.0 ou superior na linha 24 (`.nvmrc` indica a linha 24)".
- Depois de "O arquivo `.env` é opcional e não deve ser versionado.", acrescentar:

```markdown
Com o PostgreSQL do Docker Compose, troque a porta de `DATABASE_URL` no `.env` para `5433`; a `5432` do exemplo pode pertencer a outro PostgreSQL instalado na máquina. Antes do primeiro `start:dev`, aplique as migrations com `npm run db:migrate`. O seed fictício está descrito no [README do banco](../docs/releases/release1/sprint01/banco_de_dados/README-BD.md#seed-de-demonstração).
```

### P4: `mobile/README.md` (L4)

A P4 foi aplicada e depois substituída pelo texto do S4-MOB-05 (seção 18).

Em "Conta de demonstração", trocar "A autenticação continua usando o backend; depois do login, o modo local disponibiliza o estudo fictício sem exigir vínculo real." por:

```markdown
A autenticação usa o backend. Como o seed não cria participação nem visitas, Estudos e Visitas ficam vazios para essa conta; o modo descrito em [Demonstração local do consentimento por estudo](#demonstração-local-do-consentimento-por-estudo) disponibiliza um estudo fictício.
```

### P5: `README-BD.md` (L5)

Proposta separada, por estar fora do caminho de instalação:
- Completar a tabela da §3 com:

```markdown
| `016_normalize_status_estudos.sql` | Status dos estudos em minúsculas (`planejamento`, `recrutamento`, `execução`, `encerrado`) |
| `017_activity_order.sql` | Coluna `ordem` em `atividades_visita` |
| `018_aceites_participante.sql` | Tabela `aceites_participante` |
| `019_auditoria_transacional.sql` | Triggers de auditoria das mudanças de situação e de agendamento |
| `020_dados_reagendamento_visita.sql` | Data sugerida em `solicitacoes_visita` |
| `021_solicitacoes_retirada.sql` | Tabela `solicitacoes_retirada` |
| `022_coordenadores_estudo.sql` | Tabela `estudos_coordenadores` |
| `023_contrato_retirada.sql` | Motivo opcional na retirada e view `pedidos_retirada_api` |
| `024_contrato_reagendamento.sql` | View `pedidos_reagendamento_api` |
| `025_pedidos_decisoes_contrato.sql` | Atualização das views de pedidos e auditoria da efetivação da retirada |
```

- Trocar o exemplo `016_create_...sql` por "o próximo número livre, com três dígitos (por exemplo, `026_...sql`)".
- Na §6, incluir linhas para `aceites_participante`, `solicitacoes_retirada` e `estudos_coordenadores`, descritas com base nas migrations 018, 021 e 022.

## 14. Alterações documentais realizadas

Arquivos novos desta task:

- este relatório;
- a pasta [`evidencias-s4-qa-06/`](evidencias-s4-qa-06/), com `capturas/`, `logs/` e `metadados/`.

READMEs existentes alterados depois da autorização das propostas P1 a P5:

| Arquivo | Proposta | Alteração |
|---|---|---|
| [`README.md`](../../../../../README.md) | P1 | Nova seção "Início rápido", antes de "Documentação" |
| [`docs/releases/release1/README.md`](../../../release1/README.md) | P2 | Pré-requisitos da §4 com Node.js 24.15.0, Expo Go do SDK 58 e Android SDK; subida em segundo plano e conferência do log na §5.1 |
| [`backend/README.md`](../../../../../backend/README.md) | P3 | Node.js 24.15.0 nos pré-requisitos; aviso da porta 5433, `db:migrate` e link para o seed |
| [`mobile/README.md`](../../../../../mobile/README.md) | P4 | Frase da "Conta de demonstração" corrigida: listas vazias sem o modo de demonstração. Substituída depois pelo texto do S4-MOB-05 (seção 18) |
| [`README-BD.md`](../../../release1/sprint01/banco_de_dados/README-BD.md) | P5 | Migrations `016` a `025` na §3; exemplo de numeração `026_...`; três tabelas novas na §6; valores de `estudos.status` em minúsculas na §7 |

A correção da §7 do `README-BD.md` não estava na proposta original da P5 e foi incluída a pedido, na própria autorização. Ela segue a migration `016_normalize_status_estudos.sql`, que passou os valores de `estudos.status` para minúsculas. As migrations `017` a `025` foram conferidas e não alteram nenhum outro valor listado na §7.

Nenhum código, configuração, migration, dependência ou outro documento foi alterado. Depois das edições, os 95 links relativos dos cinco READMEs foram conferidos: todos os arquivos de destino existem, e as âncoras novas (`#5-instalação-e-execução`, `#seed-de-demonstração` e `#demonstração-local-do-consentimento-por-estudo`) correspondem a títulos existentes.

As evidências foram revisadas antes de serem copiadas:
- sem senhas e sem JWT;
- a senha local do PostgreSQL foi mascarada;
- o usuário do Windows e o IP da rede local foram substituídos nos logs.

## 15. Problemas encontrados

| Problema | Natureza | Tratamento |
|---|---|---|
| Lacunas L1 a L6 | Documentação | Corrigidas pelas propostas P1 a P5, aplicadas após autorização |
| `dev:web` não detecta a 5173 publicada pelo Docker no Windows | Ambiente | Registrado |
| Scripts de instalação bloqueados pelo npm 11.21 | Ferramenta | Registrado; não afeta a demonstração |

Nenhum problema de código foi encontrado no caminho de instalação.

## 16. Critérios de aceite

| Critério | Situação |
|---|---|
| SHA identificado | Atendido |
| Ambiente temporário limpo, sem `.env` nem `node_modules` anteriores | Atendido |
| Pré-requisitos identificados | Atendido |
| Dependências instaladas com `npm ci` | Atendido |
| Docker, PostgreSQL saudável, API e Web inicializados | Atendido |
| Migrations aplicadas e quantidade conferida (25 de 25) | Atendido |
| Seed executado, idempotente e protegido | Atendido |
| Quatro contas, uma por perfil, todas ativas | Atendido |
| Três estudos fictícios | Atendido |
| Login do Administrador, do Pesquisador e do Coordenador (Web e API) | Atendido |
| Login do Participante (Mobile no emulador e API) | Atendido |
| Telas dos perfis demonstradas e capturas reais | Atendido |
| Comandos e pré-requisitos faltantes identificados | Atendido |
| Propostas de atualização dos READMEs | Atendido |
| Atualizações documentais autorizadas realizadas | Atendido: P1 a P5 aplicadas, incluindo a correção da §7 do `README-BD.md`. A P4 foi substituída depois pelo S4-MOB-05 (seção 18) |
| Ambiente temporário limpo ao final | Atendido para o Docker e os processos; ver seção 17 |
| Ambiente de desenvolvimento original preservado | Atendido |

Ficaram fora do ensaio, e não foram declarados como validados:
- a execução de `npm run dev` e `npm run dev:all` nas portas padrão;
- o Mobile em celular físico.

## 17. Limpeza

| Recurso | Situação |
|---|---|
| Projeto `clinicalstudy-s4-qa-06-202612081600` | Containers, rede e volume removidos com `docker compose down -v`, executado na cópia temporária. |
| Imagens do projeto (`-backend`, `-web`) | Mantidas, porque o `--rmi local` não estava autorizado. |
| Chrome headless, API local, Web local e Metro | Encerrados |
| Emulador | Encerrado sem salvar snapshot. O Expo Go 58.0.6 e o APK da S4-QA-03 continuam instalados. |
| Projeto `clinicalstudypb` de desenvolvimento e seu volume | Não foram tocados. |
| PostgreSQL nativo do Windows | Não recebeu migrations nem seed. |
| Pasta `C:\s4qa06` | Ainda presente, com a cópia, os `node_modules` e os logs brutos. A remoção fica para ser feita manualmente; o conteúdo útil já está sanitizado em `evidencias-s4-qa-06/`. |
| Repositório original | Recebeu este relatório, a pasta de evidências e as alterações autorizadas nos cinco READMEs (seção 14). |

## 18. Atualização de 08/12/2026 (noite)

A branch `mobile-integracao-2` recebeu dois commits da Laryssa depois do ensaio:

| Commit | Task | Conteúdo |
|---|---|---|
| `9af9fe0` | S4-MOB-05 | Termo, confirmação de presença, reagendamento e retirada passam a usar a API real. Os adaptadores de demonstração (`src/demo/`, `participantVisitsDemoApi.ts`) e as variáveis `EXPO_PUBLIC_DEMO_*` foram removidos, e o `mobile/README.md` foi reescrito para refletir isso |
| `414e499` | S4-MOB-06 | Testes de componentes do aplicativo e a pasta `evidencias-s4-mob-06/` |

Os dois entraram na `feature/QA-zeton` pelo merge `2d95bc3`. O `mobile/README.md` deu conflito na frase da "Conta de demonstração", que tinha sido alterada pela P4 e pelo S4-MOB-05. A única diferença do lado da `feature/QA-zeton` nesse arquivo era a frase da P4, e o conflito foi resolvido com a versão do S4-MOB-05. Essa frase da P4 dizia que o modo de demonstração disponibilizava um estudo fictício e apontava para a seção "Demonstração local do consentimento por estudo". Como o modo e a seção não existem mais, o link ficaria quebrado. O texto atual é:

> Contas de Administrador, Pesquisador e Coordenador são recusadas pelo mobile. Os fluxos de termo, visita, reagendamento e retirada exigem dados vinculados à conta Participante retornados pela API.

Com isso, a lacuna L4 deixa de existir: não há mais um modo de demonstração para a documentação descrever de forma incompleta. As propostas P1, P2, P3 e P5 não foram afetadas.

O resultado do ensaio (seções 4 a 11) vale para o commit `dd701be`. Depois do `9af9fe0`, a Bianca continua sem participação nem visitas no seed, então Estudos e Visitas devem continuar vazios no Mobile, mas o ensaio não foi repetido nesse commit. A regressão final da release fica com a S4-QA-05.
