# Relatório S4-QA-01: pipeline e emulador

## Situação atual (07/12/2026)

| Item | Resultado |
|---|---|
| Workflow `s4-qa-01.yml` no GitHub Actions | 20 execuções até 07/12, 23:31 UTC: 13 aprovadas, 4 com falha, 2 canceladas por um push mais novo e 1 na fila |
| Última execução na `main` | Run 47920467338, commit `4140ffc`, 07/12: os quatro jobs aprovados (banco 37 s, build 659 s, emulador e smoke 146 s, resultado 4 s) |
| Banco descartável, reexecução local em `867f408` | 25/25 migrations; a 2ª execução não aplicou nada; seed idempotente (4 contas, 3 estudos); recusa sem `ALLOW_DEMO_SEED` |
| Mobile, reexecução local em `867f408` | Jest 22/22 suítes e 214/214 testes; lint e typecheck sem erros |
| DF-04 (export Expo no CI mobile) | Resolvido: o build do APK e o Mobile CI passam no GitHub Actions |
| Publicação da cobertura do backend | Implementada pela S4-QA-04 no `backend-ci.yml` (alteração local, ainda sem commit) |
| Pendências da task | Seção 19 |

A reexecução de 07/12 e as execuções na CI estão na [seção 21](#21-reexecução-e-execuções-na-ci-07122026). As seções 1 a 20 registram a entrega de 05/12/2026, quando o build, o emulador e o smoke ainda não tinham rodado no GitHub Actions.

A task cria um workflow novo para o banco descartável, o APK Android, o emulador e o smoke test, sem mexer nos workflows existentes.

## 1. Objetivo

Preparar a infraestrutura de QA da Sprint 4:
- PostgreSQL descartável com migrations e seed;
- build Android instalável;
- emulador;
- smoke test de inicialização;
- jobs de CI para PR e `main`;
- publicação de artefatos.

| Campo | Valor |
|---|---|
| Release / Sprint | Release 2, Sprint 4 (24/11 a 07/12/2026) |
| Task | S4-QA-01: Preparar pipeline e emulador |
| Responsável | Zeton (QA/DevOps) |
| Branch / commit base | `feature/QA-zeton` / `d89329d` |
| Defeito relacionado | DF-04 da matriz S3C-QA-02 ("O export Expo falha no CI mobile", atribuído à S4-QA-01) |

## 2. Estado inicial da infraestrutura

| Item | Situação encontrada |
|---|---|
| `backend-ci.yml` | Roda só quando há mudança em `backend/**`. Faz lint, build e `npm run test:coverage:all` com PostgreSQL 17 em `services`. Gera `backend/coverage/`, mas não publica artefato |
| `web-ci.yml` | Roda quando há mudança em `web/**` ou `backend/**`. Faz Vitest e build. O job `cypress` sobe PostgreSQL, migrations, seed, API e Vite. Não publica artefato |
| `mobile-ci.yml` | Roda quando há mudança em `mobile/**`. Usa Node 22 e faz testes, lint, typecheck e `expo export --platform all`. Não gera APK, não usa emulador e não publica artefato |
| `compose.yaml` | Ambiente de desenvolvimento com banco `clinicalstudypb`, porta local 5433 e volume `postgres_data`. Não foi alterado |
| Mobile | Expo SDK 58.0.17, React Native 0.88.0, Expo Router. Não há pasta `android/`: o projeto usa geração nativa (CNG) e o `.gitignore` do mobile ignora `/android` e `/ios`. O `app.json` não declara `android.package` |
| Versões de Node | Backend exige `>=24.15.0 <25` (`engines`). Expo e React Native aceitam `^22.13.0` ou `^24.3.0`. O `mobile-ci` usa Node 22 |
| Migrations | 18 arquivos SQL em `backend/migrations/`. O `scripts/migrate.mjs` registra cada um em `schema_migrations` com checksum |
| Seed | `scripts/seed-demo.mjs` recusa rodar sem `ALLOW_DEMO_SEED=true` ou com `NODE_ENV=production`. Cria 4 contas fictícias e 3 estudos, sem duplicar |

### 2.1 DF-04

A matriz S3C-QA-02 registra o DF-04 como aberto. Consultei a API pública do GitHub Actions:

- o step "Export Expo bundles" passou no Mobile CI nas execuções 47425204434 (04/12, commit `5dbde1f`, que está nesta branch) e 47549353161 (05/12);
- a única falha recente do Mobile CI (47315068338, 04/12) foi no step "Run tests", não no export.

Localmente, `expo export --platform all` e `expo export --platform android` também terminaram sem erro.

Na versão atual, o DF-04 não se reproduz. Não alterei a matriz.

## 3. Arquitetura implementada

Um workflow novo, `.github/workflows/s4-qa-01.yml`, com quatro jobs:

```
database ──────────────────────────────┐
android-build ──► android-smoke ───────┼──► result
                                       │
(database e android-build rodam em paralelo)
```

| Job | Responsabilidade | Depende de |
|---|---|---|
| `database` | PostgreSQL 17 descartável, migrations duas vezes, verificação do schema, seed duas vezes e teste da proteção do seed | Nenhum |
| `android-build` | `npm ci`, `expo prebuild` (CNG), `gradlew assembleRelease` para x86_64 e inspeção do APK | Nenhum |
| `android-smoke` | Baixa o APK, confere o checksum, liga o KVM, sobe o emulador, instala, abre o app e verifica a tela de login | `android-build` |
| `result` | Junta os três resultados num check só. Falha se qualquer job não terminar como `success` | Os três |

O workflow não repete as suítes do backend, da Web e do mobile. Elas continuam nos workflows dos colegas (ver seção 15).

## 4. Arquivos adicionados

| Arquivo | Conteúdo |
|---|---|
| `.github/workflows/s4-qa-01.yml` | Workflow da task |
| `.github/scripts/s4-qa-01-database-check.sh` | Migrations, seed e verificações do banco |
| `.github/scripts/s4-qa-01-android-smoke.sh` | Smoke test no emulador |
| `docs/releases/release2/sprint04/testes/relatorio-s4-qa-01-pipeline-emulador.md` | Este relatório |
| `docs/releases/release2/sprint04/testes/evidencias-s4-qa-01/` | Evidências da validação local (banco e mobile) |

Nenhum arquivo existente foi alterado.

## 5. PostgreSQL descartável

O job `database` usa o `services` do GitHub Actions:

| Item | Valor |
|---|---|
| Imagem | `postgres:17-bookworm`, a mesma dos outros workflows |
| Banco / usuário | `clinicalstudypb_s4qa01` / `s4qa01`, exclusivos desta pipeline |
| Senha | `s4qa01-<run_id>-<run_attempt>`, diferente a cada execução. Não é segredo: o banco só existe dentro da máquina do job e some com ela. Não reaproveita a senha de desenvolvimento nem usa `secrets`, então também funciona em PR de fork |
| Healthcheck | `pg_isready` a cada 5 s, até 20 tentativas. O job só começa com o container saudável, e o script repete o `pg_isready` antes de qualquer comando |
| Descarte | O container é removido ao fim do job. Não há volume persistente |

Os comandos de verificação (`psql`, `pg_dump`, `pg_isready`) rodam dentro do container do serviço com `docker exec`. Assim a versão do cliente é a mesma do servidor (17), sem depender do cliente instalado no runner.

O `compose.yaml` não é usado pela CI e não foi alterado. Não criei `compose.qa.yaml` porque não houve necessidade.

## 6. Migrations

O script chama o comando do projeto, `npm run db:migrate`, duas vezes:

1. Na primeira execução, todas as migrations são aplicadas. Depois o script compara a quantidade de arquivos `NNN_nome.sql` com a quantidade de linhas em `schema_migrations`. Se forem diferentes, ou se não houver arquivo, o job falha.
2. Na segunda execução, nenhuma linha "Aplicada:" pode aparecer. Isso confirma que o controle por checksum funciona.

Em seguida, o script gera `schema.sql` com `pg_dump --schema-only` e confere a presença das 16 tabelas: as 15 de domínio e `schema_migrations`.

## 7. Seed

O script roda `npm run db:seed:demo` com `ALLOW_DEMO_SEED=true` e `NODE_ENV=test`, duas vezes, e confere:
- uma conta de cada perfil (Administrador, Pesquisador, Coordenador, Participante);
- os estudos EST-001, EST-002 e EST-003;
- a mesma contagem de usuários e estudos depois da segunda execução;
- que, com `ALLOW_DEMO_SEED=false`, o seed recusa rodar com a mensagem do próprio script.

Nenhum registro é inserido fora dos scripts do projeto. As contas são as fictícias do seed (`@clinicalstudypb.test`).

## 8. Versões de ferramentas

| Ferramenta | Versão na CI | Motivo |
|---|---|---|
| Node.js (job `database`) | 24.15.0 | `engines` do backend e a mesma versão do `backend-ci` |
| Node.js (job `android-build`) | 22 | A mesma do `mobile-ci`, aceita pelo Expo 58 e pelo RN 0.88 |
| JDK | Temurin 17 | Gradle 9.4.1 e AGP 9.2.1 do template do Expo 58 |
| Gradle / AGP / Kotlin | 9.4.1 / 9.2.1 / 2.2.0 | Definidos pelo template e pelo React Native, sem alteração |
| Android SDK | compileSdk 37, targetSdk 36, minSdk 24 | Definidos pelo React Native 0.88. O Gradle baixa o que faltar no SDK do runner |
| Emulador | API 34, `google_apis`, x86_64, perfil `pixel_6` | Imagem estável com aceleração KVM no `ubuntu-latest` |
| Actions | `actions/checkout@v4`, `setup-node@v4`, `setup-java@v4`, `upload-artifact@v4`, `download-artifact@v4`, `reactivecircus/android-emulator-runner@v2` | As quatro primeiras seguem a versão principal já usada no projeto. O `android-emulator-runner` é a action mais usada para emulador no GitHub Actions |

Nenhuma dependência do projeto foi instalada, atualizada ou removida. Nenhum lockfile foi regenerado.

## 9. Compilação Expo

1. `npm ci` em `mobile/`.
2. `npx expo prebuild --platform android --no-install` com `CI=1` gera `mobile/android/` só na máquina do job.
3. `./gradlew assembleRelease -PreactNativeArchitectures=x86_64`.

Escolhi a variante `release` porque o template do Expo 58 assina essa variante com a chave debug (`signingConfig signingConfigs.debug`) e embute o bundle JavaScript no APK. A variante `debug` não embute o JavaScript: ela busca o código no Metro, e sem o Metro rodando o app abre com erro. Na prática, o APK publicado é um APK de teste assinado com a chave debug. Ele não serve para loja.

O build gera só a ABI x86_64, que é a do emulador. Isso reduz bastante o tempo de compilação. O APK não instala em celulares ARM. Se a equipe quiser um APK para aparelho físico, basta tirar o `-PreactNativeArchitectures`.

O step "Inspect APK" confere que o APK tem `assets/index.android.bundle` (o JavaScript embutido) e `lib/x86_64/`. Ele também registra o SHA-256 e o tamanho.

`expo export` não é usado nesta pipeline, porque só gera bundles e não produz um app instalável.

### 9.1 Pontos observados no prebuild local

Rodei `expo prebuild` numa cópia temporária do mobile, fora do repositório:

| Observação | Efeito |
|---|---|
| O `app.json` não tem `android.package`. Em modo CI, o Expo usa `com.anonymous.clinicalstudypb` | O workflow usa esse pacote e falha se o `applicationId` gerado for outro. Definir um pacote oficial no `app.json` é decisão da equipe do mobile |
| O prebuild troca os scripts `android` e `ios` do `mobile/package.json` para `expo run:*` | Acontece só no checkout descartável da CI. Nada volta ao repositório |
| Aviso: "userInterfaceStyle: Install expo-system-ui in your project to enable this feature" | Não impede o build. Fica para a equipe do mobile avaliar |
| `usesCleartextTraffic="true"` só existe no manifesto `debug` | No APK `release`, chamadas HTTP sem TLS (como `http://10.0.2.2:3000`) seriam bloqueadas pelo Android. O smoke test não chama a API, então não é afetado. A S4-QA-03 precisa tratar isso para testar login no emulador |

## 10. Configuração do Android e da API

| Item | Valor |
|---|---|
| Pacote | `com.anonymous.clinicalstudypb` |
| Activity de entrada | Resolvida em tempo de execução com `cmd package resolve-activity` (no prebuild local: `.MainActivity`) |
| `EXPO_PUBLIC_API_URL` | `http://10.0.2.2:3000`, que é o endereço do host visto de dentro do emulador. `localhost` no emulador é o próprio aparelho |

O `src/api/http.ts` lança erro se a URL não estiver configurada fora do modo de desenvolvimento. Ele só faz isso quando alguma requisição é feita. Sem sessão salva, o app abre a tela de login sem nenhuma chamada de rede (`AuthContext.restore`). Por isso o smoke test não sobe o backend.

## 11. Emulador

O job `android-smoke` libera o `/dev/kvm` para o usuário do runner com uma regra `udev`. Depois sobe o emulador com o `reactivecircus/android-emulator-runner@v2`:
- janela desligada (`-no-window`) e GPU em software (`swiftshader_indirect`);
- sem áudio, sem animação de boot e sem snapshot;
- animações do sistema desligadas.

A action espera o boot terminar antes de rodar o script.

## 12. Smoke test

O script `.github/scripts/s4-qa-01-android-smoke.sh` só aprova quando todos estes passos passam:

1. O dispositivo responde e `sys.boot_completed = 1`.
2. `adb install -r` instala o APK, e o pacote aparece em `pm list packages`.
3. `am start -W` abre a activity de entrada com `Status: ok`. O tempo de abertura é registrado.
4. Durante até 90 s, o processo continua vivo (`pidof`) e o texto "Bem-vindo de volta", título da tela de login, aparece na árvore de interface (`uiautomator dump`). Esse texto só existe depois que o bundle JavaScript roda e renderiza a tela.
5. 10 s depois da tela aparecer, o processo ainda está vivo.
6. O logcat não tem `FATAL EXCEPTION` do processo do app, nem `ANR` do pacote, nem erro JavaScript não tratado em `ReactNativeJS`.

Ao final, com aprovação ou não, o script salva:
- logcat completo e buffer de crash;
- captura da tela;
- XML da interface;
- `dumpsys activity`;
- saída do `adb install` e do `am start`;
- `smoke-resultado.txt`, cujo conteúdo também vai para o resumo do job.

Navegação, login, estudos e visitas ficam para a S4-QA-03.

Resultado em 05/12: não executado, porque o smoke test dependia do runner do GitHub Actions. Atualizado em 07/12: aprovado em 13 execuções na CI, inclusive na `main` (run 47920467338). Falhou no step do smoke em duas execuções (seção 21).

## 13. Configuração dos jobs

| Item | Configuração |
|---|---|
| Permissões | `contents: read` no workflow inteiro. O upload de artefatos não precisa de permissão de escrita do `GITHUB_TOKEN` |
| Segredos | Nenhum. O workflow não usa `secrets`, EAS nem serviços pagos |
| Shell | `bash` com `-eo pipefail` (padrão do GitHub quando `shell: bash` é declarado), para que uma falha antes do `tee` reprove o step |
| Concorrência | Uma execução por ref. Em PR, um push novo cancela a execução anterior |
| Tempo máximo | `database` 15 min, `android-build` 45 min, `android-smoke` 30 min, `result` 5 min |
| Falha | Qualquer step com erro reprova o job. O job `result` reprova se algum dos três não terminar como `success`, inclusive `skipped` ou `cancelled` |

## 14. Gatilhos

| Evento | Configuração |
|---|---|
| Pull request | `pull_request` com `branches: [main]`, sem filtro de caminho, para rodar em todo PR para a `main` |
| Push | `push` com `branches: [main]` |
| Manual | `workflow_dispatch`. O GitHub só mostra o botão depois que o arquivo estiver na branch padrão |

O build e o emulador levam alguns minutos a cada PR. Se a equipe preferir, dá para limitar o `pull_request` a mudanças em `mobile/**`, `backend/**` e no próprio workflow.

Atualizado em 07/12: a S4-QA-04 acrescentou filtros de caminho ao `pull_request` e ao `push` deste workflow (`mobile/**`, migrations, `migrate.mjs`, `seed-demo.mjs`, `backend/package*.json`, `backend/.gitattributes`, `.github/scripts/s4-qa-01-*` e o próprio workflow). A alteração está na `feature/QA-zeton` e ainda não foi commitada. Detalhes no [relatório S4-QA-04](./relatorio-s4-qa-04-cobertura-global-backend.md).

## 15. Publicação dos artefatos

| Artefato | Conteúdo | Quando |
|---|---|---|
| `s4-qa-01-banco-<run>-<tentativa>` | Logs das duas migrations e dos dois seeds, `schema_migrations`, `schema.sql`, tabelas, contas por perfil, estudos, resumo e metadados | Sempre |
| `s4-qa-01-apk-x86_64-<run>-<tentativa>` | `clinicalstudypb-<sha>-x86_64.apk`, SHA-256 e metadados | Quando o build passa |
| `s4-qa-01-build-logs-<run>-<tentativa>` | Log do prebuild e do Gradle, `applicationId`, conteúdo e verificação do APK | Sempre |
| `s4-qa-01-smoke-android-<run>-<tentativa>` | Resultado do smoke, logcat, buffer de crash, captura de tela, XML da interface, `dumpsys`, `adb install`, `am start` e metadados | Sempre |

Todos os artefatos têm retenção de 14 dias e um `execucao.txt` com run, tentativa, evento, ref e SHA. Nenhum inclui `.env`, URL de conexão ou credencial: os uploads apontam só para as pastas de evidência criadas pelos scripts.

Ainda não são publicados os relatórios de teste e cobertura do backend, da Web e do mobile. As suítes rodam nos workflows dos colegas, que não têm step de upload. Para publicar sem rodar tudo de novo, seria preciso alterar `backend-ci.yml`, `web-ci.yml` e `mobile-ci.yml`. Isso está pendente da autorização do responsável pela task (seção 19).

Atualizado em 07/12: a publicação do backend foi autorizada e implementada na S4-QA-04 (artefato `backend-cobertura-global-<sha>-<run>-<tentativa>` no `backend-ci.yml`). Web e mobile continuam sem publicação.

## 16. Comandos executados na validação local

Ambiente: Windows 11, Git Bash, Node v24.13.1 e PostgreSQL 17.11 do Docker Compose. Esta máquina não tem SDK Android nem emulador.

```bash
# Banco: banco descartável novo no container local (o banco clinicalstudypb não foi usado)
docker compose exec -T postgres psql -U clinicalstudy -d postgres -c "CREATE DATABASE qa_s4qa01_local"
cd backend
DATABASE_URL=<url do banco qa_s4qa01_local> PGUSER_CI=clinicalstudy PGDATABASE_CI=qa_s4qa01_local \
  bash ../.github/scripts/s4-qa-01-database-check.sh clinicalstudypb-postgres-1 <pasta de evidências>
docker compose exec -T postgres psql -U clinicalstudy -d postgres -c "DROP DATABASE qa_s4qa01_local"

# Mobile
cd mobile
npm ls --depth=0
npx jest --runInBand --coverage --coverageReporters=text-summary --coverageReporters=json-summary
npm run lint
npm run typecheck
CI=1 npx expo export --platform all --output-dir <pasta temporária>
CI=1 npx expo export --platform android --output-dir <pasta temporária>

# Prebuild numa cópia temporária do mobile, fora do repositório
CI=1 npx expo prebuild --platform android --no-install

# Sintaxe dos scripts e estrutura do workflow
bash -n .github/scripts/s4-qa-01-database-check.sh
bash -n .github/scripts/s4-qa-01-android-smoke.sh
python -c "import yaml; yaml.safe_load(open('.github/workflows/s4-qa-01.yml'))"   # mais checagens de jobs, needs e permissões
```

## 17. Resultados reais

| Etapa | Classificação | Resultado |
|---|---|---|
| Workflow, jobs, dependências, permissões e artefatos | Implementado | Arquivo criado. YAML lido sem erro. Gatilhos, `needs`, `permissions: contents: read` e `if: always()` nos uploads conferidos |
| Script do banco | Executado e aprovado (local) | 18 de 18 migrations aplicadas. A 2ª execução não aplicou nada. 16 tabelas presentes. Seed: 4 contas (1 por perfil) e EST-001 a EST-003, contagem igual após o 2º seed, recusa sem `ALLOW_DEMO_SEED=true`. PostgreSQL 17.11 |
| Banco de desenvolvimento preservado | Executado e aprovado (local) | Contagem do `clinicalstudypb` igual antes e depois: 4 usuários, 8 estudos, 4 candidatos e 17 migrations, com a mesma data da última |
| Dependências do mobile | Executado e aprovado (local) | `npm ls --depth=0` sem erro. Na CI, `npm ci` |
| Testes do mobile | Executado e aprovado (local) | 14 suítes, 127 testes. Cobertura: statements 94,69%, branches 86,52%, functions 92,67%, lines 97,19% |
| Lint e typecheck do mobile | Executado e aprovado (local) | Sem erros |
| `expo export` (DF-04) | Executado e aprovado (local e CI do projeto) | Ver seção 2.1 |
| `expo prebuild` Android | Executado e aprovado (local, cópia temporária) | Pacote `com.anonymous.clinicalstudypb`, `.MainActivity` como launcher |
| Sintaxe dos scripts | Executado e aprovado (local) | `bash -n` sem erro |
| Lint do workflow (`actionlint`) e dos scripts (`shellcheck`) | Não executado | Seriam rodados por imagem Docker externa, e o download foi negado nesta sessão |
| PostgreSQL em `services` na CI | Não executado | Depende de uma execução no GitHub Actions |
| Build Android (APK) | Não executado | Sem SDK Android nesta máquina. Depende do GitHub Actions |
| Emulador, instalação e smoke test | Não executado | Depende do GitHub Actions com KVM |
| Upload de artefatos | Não executado | Depende do GitHub Actions |
| Relatórios de teste e cobertura de backend, Web e mobile na CI | Bloqueado | Depende de alterar workflows existentes (seção 19) |

## 18. Limitações

- Esta máquina não tem SDK Android, emulador nem GitHub CLI. Build, emulador e smoke test foram escritos com base no template do Expo 58 e no prebuild local, mas só terão resultado real quando o workflow rodar.
- O workflow só roda em PR para a `main` ou em push na `main`. Hoje não existe PR aberto da `feature/QA-zeton` para a `main`. O `workflow_dispatch` só aparece depois que o arquivo chegar à `main`.
- O APK cobre só x86_64 e é assinado com a chave debug do template.
- O APK `release` bloqueia HTTP sem TLS. Isso não afeta o smoke test, mas afeta testes de login no emulador (S4-QA-03).
- O pacote `com.anonymous.clinicalstudypb` é o padrão do Expo, não um identificador definido pela equipe.

## 19. Pendências

Atualizado em 07/12. A lista de 05/12 ficou assim:

- item 1 (rodar no GitHub Actions): feito; ver a seção 21;
- item 2 (publicação de relatórios): o backend foi feito na S4-QA-04; web e mobile continuam pendentes;
- item 3 (DF-04 na matriz): feito na atualização de 07/12 da matriz S3C-QA-02;
- item 4 (`android.package` e `expo-system-ui`): é decisão da equipe do mobile e saiu das pendências desta task. Fica como observação na seção 9.1.

Pendências da S4-QA-01 em 07/12:

1. Publicar testes e cobertura da web e do mobile. Depende de autorização para alterar `web-ci.yml` e `mobile-ci.yml` (proposta abaixo; a linha do backend já foi resolvida).
2. Descobrir a causa das duas falhas do step de smoke (runs 47872967783 e 47863734011). Os logs do job exigem login no GitHub, que não tenho nesta máquina.

Proposta de 05/12 para a publicação dos relatórios de teste e cobertura, que depende de autorização:

| Arquivo | Alteração proposta | Impacto | Alternativa sem alterar |
|---|---|---|---|
| `backend-ci.yml` | Novo step `actions/upload-artifact@v4` com `if: always()` depois de "Unit, E2E and coverage", publicando `backend/coverage/` | Só acrescenta um upload. Os testes não mudam | Rodar `test:coverage:all` de novo no `s4-qa-01.yml`, o que repete todas as suítes do backend |
| `web-ci.yml` | No job `web`, trocar `npm test` por `npm test -- --coverage` e publicar `web/coverage/`. No job `cypress`, publicar `web/cypress/screenshots/` e os logs da API e do Vite em caso de falha | Aumenta o tempo do Vitest com a coleta de cobertura. Não há limite mínimo configurado, então não reprova por cobertura | Repetir Vitest e Cypress no `s4-qa-01.yml` |
| `mobile-ci.yml` | Trocar `npm test -- --runInBand` por `npm test -- --runInBand --coverage` e publicar `mobile/coverage/` | Pequeno aumento de tempo. O resultado dos testes não muda | Repetir os testes do mobile no `s4-qa-01.yml` |


## 20. Evidências disponíveis

| Evidência | Local | Data |
|---|---|---|
| Validação local do banco: logs das migrations e do seed, `schema_migrations`, `schema.sql`, tabelas, contas e estudos | [evidencias-s4-qa-01/banco-local/](evidencias-s4-qa-01/banco-local/) | 05/12/2026 |
| Validação local do mobile: Jest, cobertura, lint, typecheck e `npm ls` | [evidencias-s4-qa-01/mobile-local/](evidencias-s4-qa-01/mobile-local/) | 05/12/2026 |
| Execuções do Mobile CI usadas na análise do DF-04 | GitHub Actions, execuções 47425204434, 47549353161 e 47315068338 | 04 e 05/12/2026 |
| Artefatos do workflow S4-QA-01 | GitHub Actions, depois da primeira execução | Pendente. Atualizado em 07/12: publicados em cada execução (por exemplo, run 47920467338); ficam 14 dias no GitHub |
| Reexecução local do banco e do mobile em `867f408` | [evidencias-s4-qa-01/reexecucao-07-12/](evidencias-s4-qa-01/reexecucao-07-12/) | 07/12/2026 |

Os logs locais foram salvos com o sufixo `-log.txt`, porque o `.gitignore` da raiz ignora `*.log`.

## Critérios de aceite

| Critério | Situação |
|---|---|
| PostgreSQL descartável configurado | Implementado; executado só localmente |
| Banco isolado do ambiente local | Atendido: na CI é um container por job; localmente, um banco separado, apagado depois |
| Healthcheck funcional | Implementado; `pg_isready` aprovado localmente |
| Migrations existentes aplicadas | Atendido localmente (18/18). Em 07/12: 25/25 localmente e na CI |
| Seed executado corretamente | Atendido localmente |
| Banco de desenvolvimento preservado | Atendido |
| Dependências mobile instaladas | Atendido localmente e na CI |
| Build Android gerado | Atendido na CI (07/12) |
| APK disponível | Atendido: artefato `s4-qa-01-apk-x86_64-*` |
| Emulador Android inicializado | Atendido na CI |
| APK instalado no emulador | Atendido na CI |
| Aplicativo iniciado corretamente | Atendido na CI |
| Smoke test executado e aprovado | Atendido na CI, com duas falhas sem causa conhecida (seção 21) |
| Pipeline configurada para PR | Implementado |
| Pipeline configurada para a `main` | Implementado |
| Artefatos de teste publicados | Parcial: banco, build e smoke publicados na CI; backend publicado pela S4-QA-04 (sem commit); web e mobile dependem de autorização |
| Relatórios de cobertura publicados | Parcial: backend implementado na S4-QA-04; web e mobile dependem de autorização |
| Logs e evidências disponibilizados | Locais versionados; os da CI publicados como artefatos |
| Nenhuma credencial exposta | Atendido: sem `secrets`, sem senha de desenvolvimento ou produção, evidências conferidas |
| Documentação criada | Atendido |
| Trabalho dos outros integrantes preservado | Atendido: nenhum arquivo existente alterado. Em 07/12, os filtros de caminho dos workflows foram alterados com autorização, na S4-QA-04 |

## 21. Reexecução e execuções na CI (07/12/2026)

### 21.1 Execuções do workflow no GitHub Actions

Consultei pela API pública do GitHub em 07/12. Os resultados por job e por step são públicos; os logs completos exigem login.

| Situação | Quantidade | Execuções |
|---|---:|---|
| Aprovadas | 13 | Na `main`: 47920467338 (`4140ffc`), 47884679634 (`c0d2f80`) e 47692475895 (`c3baf9a`). Em PRs: 47603247819, 47684190091 e 47688084567 (`feature/QA-zeton`), além de sete PRs de outras branches |
| Falha no step "Set up JDK 17" | 1 | 47602761694 (`6dde584`, `feature/QA-zeton`). Corrigido no próprio workflow em `5a6d660`, que passou logo depois |
| Falha no step do smoke | 2 | 47872967783 (push na `main`, `22d0e32`) e 47863734011 (PR, `d9782bc`). Banco e build passaram. A causa não aparece sem os logs |
| Falha no upload das evidências do banco | 1 | 47945162389 (PR #53, `mobile-integracao`, `93e93f5`): "Failed to FinalizeArtifact: Unable to make request: ECONNRESET". Build e smoke passaram; o job `result` reprovou por causa do job do banco. É uma falha de rede do serviço de artefatos. Basta usar "Re-run failed jobs" |
| Canceladas | 2 | Substituídas por um push mais novo na mesma branch (regra de concorrência da seção 13) |
| Na fila | 1 | 47899601872, sem runner desde 07/12, 19:13 UTC |

Tempos da execução da `main` 47920467338: banco 37 s, build 659 s, emulador e smoke 146 s, resultado 4 s.

### 21.2 Reexecução local em `867f408`

Depois do pull da `main`, da `mobile-integracao` e da `feature/web-sonally`:

| Etapa | Resultado |
|---|---|
| Banco descartável (PostgreSQL 17.11, container `--rm` com banco próprio) | 25/25 migrations; a 2ª execução não aplicou nada; 18 tabelas, incluindo `estudos_coordenadores` (migration 022); seed com 1 conta por perfil e EST-001 a EST-003, contagem igual após o 2º seed; seed recusado sem `ALLOW_DEMO_SEED=true` |
| Testes do mobile | 22/22 suítes, 214/214 testes (eram 14 suítes e 127 testes em 05/12) |
| Lint e typecheck do mobile | Sem erros |
| Smoke test no emulador local (AVD API 34, x86_64), com o APK release da S4-QA-03 | Aprovado: instalação `Success`, abertura a frio em 1548 ms, tela de login renderizada em 5 s, processo vivo 10 s depois, logcat sem crash. Esta máquina agora tem SDK e emulador, o que não acontecia em 05/12 |

No Windows, o script precisa receber os caminhos no formato `C:/...` e rodar com `MSYS_NO_PATHCONV=1`; sem isso, o Git Bash troca `/sdcard` por um caminho do Windows e o dump da interface falha. As duas primeiras tentativas falharam por isso. Os arquivos delas ficaram só na pasta local de trabalho, fora do repositório. Na CI, em Linux, o problema não existe.

O banco de desenvolvimento do Compose não foi usado.

Evidências: [reexecucao-07-12/banco-local/](evidencias-s4-qa-01/reexecucao-07-12/banco-local/), [reexecucao-07-12/mobile-local/](evidencias-s4-qa-01/reexecucao-07-12/mobile-local/) e [reexecucao-07-12/smoke-local/](evidencias-s4-qa-01/reexecucao-07-12/smoke-local/).

### 21.3 Observações que não são pendências desta task

- O `app.json` continua sem `android.package`, e o aviso do `expo-system-ui` continua no prebuild. As duas coisas são decisão da equipe do mobile (seção 9.1).
- O `usesCleartextTraffic` do APK `release` foi tratado na S4-QA-03 com um plugin usado só no build de teste.
