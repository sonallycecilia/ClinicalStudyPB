# Relatório S4-QA-03: E2E Mobile com Maestro

## Situação atual (07/12/2026, noite)

| Item | Resultado |
|---|---|
| Última execução local | 07/12/2026, das 22:04:15 às 22:07:25 (horário de Brasília), commit `867f408` |
| Resultado do E2E | **APROVADO** em todas as etapas, inclusive as duas consultas de visitas |
| Visitas pela interface | Aprovadas depois do aceite e depois da reabertura. A tela mostra a visita da massa (Agendada, 14/12/2026 às 10:00) |
| Bloqueio B1 | Resolvido fora desta task: a API passou a enviar `attendanceConfirmed` e `confirmedAt`, e o app (S4-MOB-04) passou a aceitar a resposta |
| Smoke da S4-QA-01 no mesmo emulador | Aprovado (abertura a frio em 1,5 s) |
| Workflow `s4-qa-03-mobile-e2e.yml` | Ainda não rodou no GitHub Actions, porque o arquivo não está na `main` |
| Pendências da task | Seção 24 |

A reexecução está na [seção 27](#27-reexecução-de-07122026-noite). As seções 1 a 26 registram a execução da tarde de 07/12, sobre `957dbb3`, em que as visitas reprovaram pelo B1.

A S4-QA-03 ganhou uma automação E2E do aplicativo Mobile: APK release instalado num emulador Android, controlado pelo Maestro, conversando com a API real e um PostgreSQL descartável.

Nenhum código, teste, workflow ou configuração dos colegas foi alterado. Os arquivos desta task são novos. Na reexecução, ajustei só comentários e o texto de uma linha informativa nos meus próprios scripts (seção 27.5).

## 1. Objetivo

Provar, com o app compilado rodando no emulador, que as ações do participante passam pela interface, pela API e pelo banco: login, consulta dos estudos, leitura e aceite do termo por estudo, consulta das visitas, e que o estado continua igual depois de fechar e abrir o app de novo, sem limpar os dados dele.

Fora do escopo: a confirmação de presença em visita. Ela é outra funcionalidade (RF19, task S4-BE-01) e ainda não existe no backend (seção 24).

## 2. Estado inicial

| Item | Situação em 07/12/2026 |
|---|---|
| Branch e commit | `feature/QA-zeton`, `957dbb3`, working tree limpo |
| Infraestrutura | A S4-QA-01 já gerava o APK release x86_64 e fazia um smoke test no emulador, só até a tela de login |
| Automação mobile | Não havia. Os testes do app são Jest com API simulada |
| Aceite do termo | Integrado: `GET` e `POST /me/consents`, tabela `aceites_participante` (migration `018`) |
| Visitas | `GET /me/visits` responde, mas sem os campos `attendanceConfirmed` e `confirmedAt` que o app exige desde a S4-MOB-01 |
| Confirmação de presença | `confirmAttendance()` lança erro no app; não há rota no backend |
| HTTP no APK release | Bloqueado pelo Android. A API de teste é `http://10.0.2.2` |

Uma tentativa anterior desta task, em 06/12, foi cancelada e apagada a pedido do responsável. O que ela revelou (o defeito das visitas e os diálogos de ANR do emulador) foi aproveitado aqui.

## 3. Ferramenta E2E escolhida

Maestro 2.13.0, rodando no emulador local, sem Maestro Cloud. Os fluxos ficam em `.maestro/flows/` e usam só os textos e os `accessibilityLabel` que já existem no app. Nenhum componente foi alterado para criar seletores.

O Maestro não foi adicionado ao `package.json` do Mobile. Na CI ele é baixado no próprio job, na versão fixa, com conferência do sha256.

## 4. Versões utilizadas

| Item | Local | CI (workflow) |
|---|---|---|
| Node.js | 24.13.1 (abaixo do `>=24.15.0` do backend; o `npm ci` só avisa) | 24.15.0 |
| Java | Temurin 17.0.21 | Temurin 17 |
| Expo SDK / React Native | 58.0.17 / 0.88.0 | Iguais |
| Gradle | Wrapper gerado pelo `expo prebuild` | Igual |
| Android SDK | cmdline-tools 19.0, emulator 37.3.10, platform-tools 37.0.3, cmake 3.31.6 | Pré-instalado no `ubuntu-latest` |
| Maestro | 2.13.0 | 2.13.0 |
| PostgreSQL | 17 (`postgres:17-bookworm`) | 17 (`postgres:17-bookworm`) |

## 5. Configuração do emulador

| Item | Valor |
|---|---|
| Imagem | Android 14, API 34, `google_apis`, x86_64 (`sdk_gphone64_x86_64`) |
| AVD local | `s4qa03-api34`, aceleração WHPX, 4 núcleos, 4 GB de RAM, boot do zero (`-wipe-data -no-snapshot`), animações desligadas |
| CI | `reactivecircus/android-emulator-runner@v2`, perfil `pixel_6`, KVM habilitado |
| Acesso à API | O emulador vê o computador em `10.0.2.2`. Conferido antes do teste: `GET /auth/me` sem token respondeu 401 de dentro do emulador |

Depois de um boot do zero, o Android abre diálogos "isn't responding" do System UI e do `system_server`. Em 06/12 eles derrubaram três tentativas. O script agora espera a carga média do emulador cair abaixo de 3 (estava em 1,33 no início do teste), manda fechar os diálogos do sistema, e cada fluxo chama um subfluxo que toca em "Wait" enquanto houver um aberto.

## 6. Configuração do PostgreSQL

| Item | Local | CI |
|---|---|---|
| Banco | Container `qa-s4qa03-postgres`, porta `127.0.0.1:5434`, criado para o teste e removido no final (`--rm`) | `services: postgres`, descartado com o runner |
| Senha | Gerada na hora e apagada no final | Depende do `run_id` e não é reaproveitada |
| Banco de desenvolvimento | Não foi usado nem alterado | Não existe na CI |

Migrations: `npm run db:migrate` aplicou `001` a `019` (`migrations.txt`). Seed: `ALLOW_DEMO_SEED=true npm run db:seed:demo` (`seed.txt`).

## 7. Configuração da API

| Item | Local | CI |
|---|---|---|
| Build | `npm run build` | `npm ci` e `npm run build` |
| Execução | `node dist/main.js`, porta 3100 | `npm run start:prod`, porta 3000 |
| Segredo JWT | Gerado na hora | `openssl rand -hex 32`, mascarado |
| `ALLOW_DEMO_SEED` | `false` | `false` |
| Disponibilidade | `GET /auth/me` sem token → 401 (`api-disponivel.txt`) | Igual |

A porta local é a 3100 porque o Docker Desktop religa sozinho os containers de desenvolvimento, e o backend de dev ocupa a 3000. O APK local foi compilado com `http://10.0.2.2:3100`. Na CI não existe esse conflito, e o workflow usa 3000.

## 8. Preparação dos dados

`s4-qa-03-fixture.mjs` cria tudo pela API real, com as contas fictícias do seed (Administrador, Pesquisador e Coordenador). As senhas delas são lidas do próprio seed, para não serem repetidas em outro arquivo:

1. conta Participante nova, criada pelo Administrador (`POST /users`), com senha aleatória;
2. estudo do Pesquisador, critérios de inclusão e exclusão, visita prevista e mudança para `recrutamento`;
3. candidato ligado à conta, avaliação Elegível, consentimento RF10 `Registrado` e inclusão (feitos pelo Coordenador);
4. visita agendada para 7 dias depois, às 10h de Brasília (`2026-12-14T13:00:00Z`).

O aceite do termo por estudo não é registrado pela preparação. Antes do Maestro, o script confere com a conta do participante: `/auth/me` (Participante, Ativo), o estudo em `/me/studies`, o termo `pendente` em `/me/consents` e a visita em `/me/visits`. Depois faz logout.

Em seguida, `s4-qa-03-verify.mjs pre` confere no banco, só com leitura: conta, candidato, participação e estudo ligados; visita da participação, Agendada e no futuro; nenhum aceite; nenhuma sessão aberta. Resultado: aprovado (`verificacao-pre.txt`).

A senha do participante vai só para um arquivo privado fora do repositório, que foi apagado no final. `massa.json` e `massa-log.txt` não têm segredos.

A primeira execução do script falhou na pré-condição de `/me/studies`, porque eu procurava `item.id`, e a resposta traz o estudo em `item.study.id`. Corrigi o script e rodei de novo, criando uma massa nova.

## 9. Build do APK

| Item | Valor |
|---|---|
| Comando | `npx expo prebuild --platform android --no-install` e `./gradlew assembleRelease -PreactNativeArchitectures=x86_64` |
| Tipo | Release, com o bundle JavaScript embutido. Não é Expo Go nem Metro |
| `applicationId` | `com.anonymous.clinicalstudypb`, conferido no `build.gradle` gerado |
| HTTP para a API de teste | Plugin `s4-qa-03-cleartext-plugin.js`, carregado por um `app.config.js` temporário. Ele cria um `network_security_config` que libera HTTP só para `10.0.2.2` e mantém o bloqueio para o resto. O `app.json` não foi alterado |
| URL no bundle | `http://10.0.2.2:3100` (local), conferida dentro do APK (`apk-api-url.txt`) |
| Modos demo | Nenhuma variável `EXPO_PUBLIC_DEMO_*` no ambiente nem no bundle (`apk-modos-demo.txt`) |
| ABI | Só `lib/x86_64` |
| Resultado | `BUILD SUCCESSFUL in 22m 23s`, 563 tarefas (`gradle-assembleRelease.txt`) |
| sha256 | `fa165c12c860db323e6721766f1ea86520457a176945f123aad049964e82052a` |

O build local não roda dentro do repositório. O Windows tem limite de tamanho de caminho, e o CMake do React Native passa dele com `C:\dev\ClinicalStudyPB\mobile\node_modules\...`. Por isso o build usou uma cópia em `C:\b`, feita com `git archive HEAD:mobile`, seguida de `npm ci`. Os caminhos longos do Windows foram habilitados pelo responsável, e foi preciso o cmake 3.31.6 (com ninja 1.12.1), que aceita esses caminhos. Na CI, em Linux, nada disso é necessário.

## 10. Login

Fluxo 1 (`s4-qa-03-login-aceite.yaml`): instalação limpa do APK (`adb uninstall` e `adb install`), abertura com `clearState` e `clearKeychain` (a única limpeza do teste, antes do primeiro login), tela "Bem-vindo de volta", e-mail e senha digitados, toque em "Entrar" (`POST /auth/login`) e chegada em "Meus Estudos Clínicos".

O fluxo fecha o teclado entre os campos e confere que o e-mail continua no lugar depois de digitar a senha. Em 06/12, com o teclado aberto, a senha foi digitada no campo de e-mail.

Resultado: **APROVADO**. Depois do aceite, o banco tinha exatamente uma sessão da conta, aberta por esse login.

## 11. Consulta de estudos

O estudo da massa aparece em "Meus Estudos Clínicos" (`GET /me/studies`). O fluxo rola até `Ver detalhes de <estudo>` e abre o cartão (captura `02-meus-estudos.png`).

Resultado: **APROVADO**.

## 12. Consulta do termo

Ao abrir o estudo, o app consulta `GET /me/consents?estudo_id=…` e mostra o termo, com os detalhes do estudo bloqueados. O fluxo confere:

- o título "TERMO SIMULADO DE PARTICIPAÇÃO NO ESTUDO";
- o cabeçalho `<estudo> · Versão 1.0`, com a versão vinda da API;
- o texto gerado pelo servidor, rolado até a frase "Ao selecionar “Li e aceito”, você confirma que leu esta versão do termo simulado";
- o botão "Li e aceito" e a ausência de "DETALHES DO ESTUDO".

Capturas `03-termo-pendente.png` e `04-termo-lido.png`.

Resultado: **APROVADO**.

## 13. Registro do aceite

O toque em "Li e aceito" envia `POST /me/consents`. O app mostra "Aceite confirmado" com `Versão 1.0 · 07/12/2026, 12:55:05`, que é o horário devolvido pelo servidor (`05-aceite-confirmado.png`). "Acessar estudo" abre "DETALHES DO ESTUDO" (`06-detalhes-liberados.png`).

A aprovação não depende só da tela. Logo depois do fluxo, `verify apos-aceite` encontrou no banco exatamente um registro em `aceites_participante` para a conta e o estudo, com versão `1.0`, e uma sessão.

Resultado: **APROVADO**.

## 14. Consulta de visitas

O fluxo de visitas (`s4-qa-03-visitas.yaml`) roda duas vezes: depois do aceite e depois da reabertura. Ele abre a aba "Visitas", espera "Próximas visitas" e depois espera a visita da massa ou a mensagem de erro do app.

Nas duas vezes o app mostrou **"O servidor retornou dados em formato inválido. Tente novamente."** (capturas `07` e `10`, e as de falha `07b` e `10b`).

A causa é o bloqueio B1. `GET /me/visits?scope=upcoming` responde 200 com a visita certa, mas sem `attendanceConfirmed` e `confirmedAt`. Desde a S4-MOB-01, `participantVisitsApi.ts` exige os dois campos e rejeita a lista inteira quando eles faltam. A verificação final consultou a mesma rota pela API e confirmou que a visita existe, pertence à participação e ao estudo, e veio sem os dois campos.

Resultado: **REPROVADO** (defeito de contrato, não do teste). O responsável pelo backend já foi avisado. Pelo plano, os campos devem entrar com a S4-BE-01.

## 15. Fechamento e reabertura

Entre os fluxos, o script:

1. anotou o processo do app (pid 9201);
2. executou `am force-stop com.anonymous.clinicalstudypb`;
3. conferiu que `pidof` ficou vazio, ou seja, que o processo terminou;
4. conferiu que `firstInstallTime` e `lastUpdateTime` não mudaram, ou seja, que o pacote não foi reinstalado.

Não houve `pm clear`, `clearState`, `clearKeychain`, reinstalação nem limpeza do SecureStore.

O fluxo 2 (`s4-qa-03-reabertura.yaml`) reabriu o mesmo APK com `clearState: false`, `clearKeychain: false` e `stopApp: false`. Depois dele, o app estava num processo novo (pid 9800).

Resultado: **APROVADO**.

## 16. Restauração da sessão

Na reabertura, o app leu o token do SecureStore e validou com `GET /auth/me`. Foi direto para "Meus Estudos Clínicos", sem a tela de login (`08-sessao-restaurada.png`).

A prova de que não houve novo login está no banco: o número de sessões da conta continuou em 1 entre o aceite e a verificação final. Um login novo criaria outra linha em `sessoes`.

Resultado: **APROVADO**.

## 17. Validação pela API

Depois da reabertura, o fluxo abriu o estudo de novo. Os detalhes apareceram direto, sem o termo e sem "Li e aceito" (`09-detalhes-apos-reabrir.png`). A API devolveu o aceite na consulta do app.

A verificação final também consultou a API com a conta do participante:

| Verificação | Resultado |
|---|---|
| `GET /me/consents?estudo_id=…` | 200, `estado: aceito` |
| Versão | `1.0` |
| `aceito_em` | `2026-12-07T15:55:05.742Z`, igual ao do banco |
| `GET /me/visits?scope=upcoming` | 200, visita da participação e do estudo corretos, sem os campos do B1 |

Esse login da verificação acontece depois da contagem de sessões, e termina com logout (201).

Resultado: **APROVADO**.

## 18. Validação no PostgreSQL

`s4-qa-03-verify.mjs` usa o driver `pg` do backend e faz tudo dentro de `BEGIN TRANSACTION READ ONLY`, terminando com `ROLLBACK`. Nenhum INSERT, UPDATE ou DELETE é executado.

| Verificação (`verificacao-final.txt`) | Resultado |
|---|---|
| Um único aceite da conta no estudo | OK |
| Mesmo `id_aceite` de antes da reabertura | OK (`68bb44c7-…`) |
| Usuário e estudo corretos | OK |
| Versão `1.0` | OK |
| `aceito_em` preenchido e igual ao de antes da reabertura | OK (`2026-12-07T15:55:05.742Z`) |
| Sem duplicidade para usuário, estudo e versão | OK (1) |
| Reabertura sem novo login | OK (1 sessão antes e depois) |

O aceite foi criado pelo app, por meio da API. A preparação não o registrou, e a verificação `pre` mostrou zero aceites antes do Maestro.

Resultado: **APROVADO**.

## 19. Arquivos criados

| Arquivo | Finalidade |
|---|---|
| `.github/workflows/s4-qa-03-mobile-e2e.yml` | Job único: PostgreSQL, API, massa, APK, emulador, Maestro, verificação e artefatos. Gatilhos: PR e push na `main` e execução manual. Permissão `contents: read` |
| `.github/scripts/s4-qa-03-fixture.mjs` | Massa pela API e pré-condições |
| `.github/scripts/s4-qa-03-verify.mjs` | Verificações só de leitura (`pre`, `apos-aceite` e `final`) no banco e na API |
| `.github/scripts/s4-qa-03-android-e2e.sh` | Instalação, fluxos, encerramento com prova pelo pid, reabertura, logcat e remoção da senha das evidências. Cada etapa tem resultado próprio |
| `.github/scripts/s4-qa-03-cleartext-plugin.js` | Config plugin de teste que libera HTTP só para `10.0.2.2` |
| `.maestro/flows/s4-qa-03-login-aceite.yaml` | Etapas 1 a 5 |
| `.maestro/flows/s4-qa-03-visitas.yaml` | Etapa 6, separada para que a falha do B1 não esconda a reabertura |
| `.maestro/flows/s4-qa-03-reabertura.yaml` | Etapas 7 e 8 |
| `.maestro/flows/subflows/s4-qa-03-fechar-anr-sistema.yaml` | Fecha diálogos de ANR do sistema do emulador |
| Este relatório e `evidencias-s4-qa-03/` | Documentação e evidências |

O prompt da task sugeria um YAML único. Separei em três fluxos porque a prova de que o processo terminou (`pidof` vazio depois do `force-stop`) precisa do adb entre a primeira e a segunda abertura, e porque a falha das visitas não pode interromper a reabertura.

## 20. Resultados dos testes

| Etapa | Situação |
|---|---|
| Jest do Mobile (`npx jest --runInBand`) | Executado e aprovado localmente: 20/20 suítes, 207/207 testes |
| Lint do Mobile | Executado e aprovado localmente |
| Typecheck do Mobile | Executado e aprovado localmente |
| Build do APK | Executado e aprovado localmente |
| Instalação no emulador | Executado e aprovado localmente |
| Login | Executado e aprovado localmente |
| Consulta de estudos | Executado e aprovado localmente |
| Consulta do termo | Executado e aprovado localmente |
| Aceite | Executado e aprovado localmente |
| Consulta de visitas, depois do aceite | **Executado e reprovado** (B1) |
| Encerramento do processo | Executado e aprovado localmente |
| Reabertura e restauração da sessão | Executado e aprovado localmente |
| Consulta de visitas, depois da reabertura | **Executado e reprovado** (B1) |
| Persistência pela API | Executado e aprovado localmente |
| Persistência no PostgreSQL | Executado e aprovado localmente |
| Logcat sem crash do app | Executado e aprovado localmente |
| Workflow na CI | **Implementado, mas não executado** |

Execução válida: 07/12/2026, das 12:53:50 às 12:57:37 (horário de Brasília). Os fluxos levaram 57 s (login e aceite), 23 s (reabertura) e 34 s cada um (visitas). O script terminou com código 1 e `RESULTADO: REPROVADO`, por causa das duas etapas de visitas.

Houve uma execução anterior no mesmo dia, das 12:49 às 12:53 (`execucao-1/`). Os resultados do app foram os mesmos, mas o resumo marcou a verificação final como reprovada, embora o próprio arquivo dela dissesse aprovado. A causa: no Windows, `process.exit()` com conexões do `fetch` ainda fechando derruba o Node com uma assertion do libuv, e o código de saída vira 127. O script passou a usar `process.exitCode`. Como a conta daquela execução já tinha o aceite, a execução válida usou uma massa nova.

## 21. Evidências

Pasta [`evidencias-s4-qa-03/`](./evidencias-s4-qa-03/):

| Arquivo | Conteúdo |
|---|---|
| `e2e-resultado.txt`, `e2e-console.txt`, `inicio.txt`, `fim.txt` | Resultado por etapa, saída completa e horários |
| `massa.json`, `massa-log.txt` | IDs da massa e chamadas da preparação (status de cada uma) |
| `verificacao-pre.txt`, `verificacao-apos-aceite.txt`, `verificacao-final.txt`, `estado-entre-fluxos.json` | Verificações no banco e na API |
| `migrations.txt`, `seed.txt`, `api-disponivel.txt`, `api-log.txt` | Banco e API |
| `gradle-assembleRelease.txt`, `apk-sha256.txt`, `apk-api-url.txt`, `apk-modos-demo.txt`, `adb-install.txt` | Build e instalação |
| `mobile-jest-lint-typecheck.txt` | Testes do Mobile |
| `maestro/` | Saída, JUnit e log de cada fluxo |
| `capturas/` | Capturas de 01 a 11, incluindo as falhas das visitas |
| `logcat-emulador.txt`, `logcat-crash.txt` | Logs do emulador (o buffer de crash ficou vazio) |
| `execucao-1/` | Resultado da execução anterior, com o problema do código de saída |

Os logs `.log` foram salvos como `-log.txt` porque `*.log` está no `.gitignore`. Antes da cópia, procurei a senha do participante, tokens JWT e caminhos pessoais do computador, e não ficou nenhum. Do Gradle saíram os caminhos pessoais, trocados por `<HOME>`. O e-mail do participante é fictício (`@example.test`) e aparece nos logs do Maestro. O APK não foi para o repositório: na CI ele é publicado como artefato.

No Windows, a saída do `maestro.bat` sai com a codificação do console, e por isso os acentos aparecem trocados em alguns `.txt` do Maestro e no resumo. No Linux da CI isso não acontece.

## 22. Problemas

| ID | Problema | Efeito | Situação |
|---|---|---|---|
| B1 | `GET /me/visits` sem `attendanceConfirmed` e `confirmedAt` | A tela de Visitas não funciona com a API real | Aberto. Backend avisado; previsto para a S4-BE-01. Atualizado em 07/12, noite: resolvido pelo backend e pela S4-MOB-04; as visitas passaram (seção 27) |
| B2 | APK release bloqueia HTTP | O app não alcançaria a API de teste | Resolvido sem alterar o `app.json` (plugin de teste, opção A autorizada) |
| P-01 | Limite de caminho do Windows no build | Build local falha dentro do repositório | Contornado com a cópia em `C:\b`, caminhos longos e cmake 3.31.6. Só local |
| P-02 | Backend de dev ocupa a porta 3000 | Conflito com a API de teste | API local na porta 3100. Só local |
| P-03 | Diálogos de ANR do sistema depois do boot | Fluxos interrompidos em 06/12 | Espera de carga e subfluxo "Wait" |
| P-04 | `process.exit()` derruba o Node no Windows | Verificação final dada como reprovada na execução 1 | Corrigido com `process.exitCode` |
| P-05 | Pré-condição de `/me/studies` buscava o campo errado | Primeira preparação da massa falhou | Corrigido (`item.study.id`) |

## 23. Critérios atendidos

| Critério | Situação |
|---|---|
| Ferramenta de automação definida e disponível | Atendido (Maestro 2.13.0) |
| Fluxos de automação criados | Atendido |
| PostgreSQL descartável inicializado | Atendido |
| Migrations aplicadas | Atendido |
| Seed executado | Atendido |
| Massa específica preparada | Atendido |
| Conta de Participante ativa criada | Atendido |
| Participação vinculada ao estudo | Atendido |
| Consentimento inicialmente pendente | Atendido |
| API real inicializada | Atendido |
| APK compilado | Atendido |
| APK instalado no emulador | Atendido |
| Aplicativo iniciado | Atendido |
| Login real realizado | Atendido |
| Consulta dos estudos aprovada | Atendido |
| Consulta do termo aprovada | Atendido |
| Aceite registrado pela interface | Atendido |
| API confirmou o aceite | Atendido |
| Consulta de visitas aprovada | Não atendido (B1). Atualizado em 07/12, noite: atendido (seção 27) |
| Aplicativo encerrado e reaberto | Atendido |
| Dados internos preservados | Atendido |
| Sessão restaurada pelo SecureStore | Atendido |
| Aceite persistido após reabertura | Atendido |
| Detalhes do estudo acessíveis | Atendido |
| API confirmou novamente o estado | Atendido |
| PostgreSQL confirmou a persistência | Atendido |
| Nenhum modo de demonstração utilizado | Atendido |
| Evidências publicadas | Atendido localmente; artefatos da CI pendentes |
| Documentação criada | Atendido |
| Nenhum código de colega alterado sem autorização | Atendido |

## 24. Pendências

Atualizado em 07/12, noite. A única pendência desta task é a primeira execução do workflow `s4-qa-03-mobile-e2e.yml` no GitHub Actions. O arquivo ainda não está na `main`, e por isso nunca rodou. Até lá, o resultado na CI é "implementado, mas não executado".

Itens que estavam aqui e saíram:

- correção do B1 e nova execução: feitas; o E2E passou sem nenhuma mudança nos YAML de fluxo (seção 27);
- confirmação de presença: não fazia parte da descrição da task (login, estudos, termo, aceite, visitas e reabertura). A funcionalidade é da S4-MOB-01 e da S4-BE-01.

## 25. Modos de demonstração

Os modos demo não foram usados:

- nenhuma variável `EXPO_PUBLIC_DEMO_*` estava definida no build, e o workflow recusa a execução se encontrar uma;
- o bundle do APK não tem referência a elas;
- os dois modos que existem no código (`EXPO_PUBLIC_DEMO_STUDY` e `EXPO_PUBLIC_DEMO_CONFIRMATION`) exigem `__DEV__`, que é falso no APK release;
- `participantStudyDemoApi.ts` e `participantVisitsDemoApi.ts` não participaram do teste.

O próprio teste mostra isso: com a API real, a tela de Visitas falhou. Com dados de demonstração, ela teria mostrado visitas fictícias.

Atualizado em 08/12/2026: o S4-MOB-05 (`9af9fe0`, integrado na `feature/QA-zeton` pelo merge `2d95bc3`) removeu os dois modos e os arquivos `participantStudyDemoApi.ts`, `participantVisitsDemoApi.ts` e `participantWithdrawalDemoApi.ts`. A verificação do workflow, que recusa a execução se houver alguma variável `EXPO_PUBLIC_DEMO_*`, continua no `s4-qa-03-mobile-e2e.yml`. Ela não atrapalha nada e passa a ser só uma proteção contra a volta dessas variáveis.

## 26. Reabertura com os dados preservados

A reabertura preservou os dados do app:

- o processo terminou (pid 9201, `pidof` vazio) e outro começou (pid 9800);
- o pacote não foi reinstalado (mesmos `firstInstallTime` e `lastUpdateTime`);
- não houve `pm clear`, `clearState` nem `clearKeychain` depois do aceite;
- a sessão voltou sem login, e o banco não ganhou sessão nova;
- o termo não voltou a ser pedido, e o aceite continuou o mesmo registro, com a mesma data e hora, no banco e na API.

## 27. Reexecução de 07/12/2026 (noite)

### 27.1 O que mudou desde a execução da tarde

Entraram na `feature/QA-zeton` a `main` (com o backend de RF19 a RF22 e o vínculo Coordenador–estudo), a `mobile-integracao` (S4-MOB-04, que integrou sessão, estudos e visitas) e a `feature/web-sonally`. Com isso, `GET /me/visits` passou a trazer `attendanceConfirmed` e `confirmedAt`, e o app passou a aceitar a lista.

### 27.2 Preparação

| Item | Valor |
|---|---|
| Commit | `867f408` |
| PostgreSQL | 17.11 em container descartável (`--rm`), banco próprio, 25/25 migrations e seed |
| API | `node dist/main.js`, porta 3100, segredo JWT gerado na hora, `ALLOW_DEMO_SEED=false`; `GET /auth/me` sem token → 401 |
| APK | Release x86_64, `BUILD SUCCESSFUL in 29m 8s`, 563 tarefas. URL no bundle: `http://10.0.2.2:3100`. Nenhuma referência a `EXPO_PUBLIC_DEMO_*` no bundle. sha256 `f0d32d15512670368b1f0db4c00cfc78a2f5c21a0e1c177e7f62babb589c185d` |
| Emulador | AVD `s4qa03-api34`, boot do zero (`-wipe-data -no-snapshot`), carga média de 1,10 no início do teste |
| Massa | Criada pela API com `s4-qa-03-fixture.mjs`; `verify pre` aprovado |

### 27.3 Resultado

| Etapa | Situação | Tempo |
|---|---|---|
| Instalação do APK | Aprovado | — |
| Fluxo 1: login, estudos, termo e aceite | Aprovado | 57 s |
| Banco depois do aceite | Aprovado (1 aceite, 1 sessão) | — |
| Visitas pela interface, depois do aceite | **Aprovado** | 20 s |
| Encerramento do processo | Aprovado (pid 10896 encerrado por `am force-stop`; sem reinstalação nem `pm clear`) | — |
| Fluxo 2: sessão restaurada e aceite mantido | Aprovado (novo pid 11637) | 22 s |
| Visitas pela interface, depois da reabertura | **Aprovado** | 20 s |
| Banco e API depois da reabertura | Aprovado. O retorno de `/me/visits` traz os dois campos | — |
| Logcat sem crash do app | Aprovado | — |

Execução das 22:04:15 às 22:07:25. O script terminou com código 0 e `RESULTADO: APROVADO`.

### 27.4 Tentativas anteriores na mesma noite

| Tentativa | O que aconteceu | Causa |
|---|---|---|
| 1 (21:57) | O Maestro não achou o arquivo do fluxo 1 | Rodei o script com `MSYS_NO_PATHCONV=1`, e o Git Bash passou o caminho no formato `/c/...` ao `maestro.bat`. Na tentativa seguinte, só `/proc` ficou fora da conversão (`MSYS2_ARG_CONV_EXCL=/proc`) |
| 2 (21:59) | Fluxo 1 e verificações aprovados. As visitas mostraram "Não foi possível carregar os dados" e a reabertura, "Não foi possível verificar sua sessão" | Às 22:00:54, a API registrou `Connection terminated due to connection timeout` ao falar com o PostgreSQL. A máquina estava carregada, porque o build do APK tinha acabado de terminar e o emulador ainda estava com carga alta (5 no minuto anterior). A verificação final pela API, feita logo depois, passou e mostrou os dois campos em `/me/visits`. Como a conta já tinha o aceite, a tentativa 3 usou uma massa nova |

Os dois problemas são do ambiente local no Windows e não aparecem na CI em Linux. Os resultados dessas tentativas estão em `tentativas-anteriores/`.

### 27.5 Ajustes nos meus scripts

O texto que citava o "bloqueio B1" saiu dos comentários de `.maestro/flows/s4-qa-03-visitas.yaml` e de `s4-qa-03-android-e2e.sh`, e da linha informativa de `s4-qa-03-verify.mjs`, que agora diz só "/me/visits traz attendanceConfirmed e confirmedAt: sim/não". A lógica dos fluxos e das verificações não mudou.

### 27.6 Evidências

Pasta [`evidencias-s4-qa-03/reexecucao-07-12/`](./evidencias-s4-qa-03/reexecucao-07-12/): resultado por etapa, saída completa, massa, verificações pre, depois do aceite e final, migrations, seed, log da API, log do Gradle, sha256 e conferências do APK, saídas e JUnit do Maestro, 10 capturas, logcat e tentativas anteriores. Procurei a senha do participante, a senha do banco, tokens JWT e caminhos pessoais, e não ficou nenhum. O APK não foi versionado.

O smoke da S4-QA-01 rodou no mesmo emulador antes do E2E e foi aprovado (evidências em `evidencias-s4-qa-01/reexecucao-07-12/smoke-local/`).
