# ClinicalStudyPB

O **ClinicalStudyPB — Sistema de Gestão de Estudos Clínicos** é um projeto acadêmico desenvolvido na disciplina de Engenharia de Software II, no semestre 2026.2. Seu objetivo é apoiar a gestão operacional de estudos clínicos, abrangendo atividades como cadastro de estudos, recrutamento de candidatos, avaliação de elegibilidade, registro de consentimento, acompanhamento de participantes e relatórios de progresso. O sistema é composto por uma aplicação web, um aplicativo mobile, um backend REST e um banco de dados PostgreSQL, utilizando dados fictícios e sem fornecer suporte a diagnósticos ou decisões clínicas automatizadas.

## Visão geral

A solução contempla quatro perfis de usuários:

- **Administrador:** gerencia usuários e seus perfis de acesso.
- **Pesquisador:** cadastra e gerencia estudos e suas configurações.
- **Coordenador:** atua nas atividades operacionais dos estudos.
- **Participante:** utiliza o aplicativo mobile destinado ao acompanhamento de sua participação.

## Contas fictícias de demonstração

Estas quatro contas são o roster oficial criado pelo seed. Use-as apenas em ambiente local de desenvolvimento.

| Nome | Perfil | E-mail/login | Senha fictícia | Finalidade | Limitação conhecida |
|---|---|---|---|---|---|
| Ana Souza | Administrador | `ana.souza@clinicalstudypb.test` | `Admin123!` | Administrar contas e perfis. | Não é responsável por estudos no seed. |
| Marina Costa | Pesquisador | `marina.costa@clinicalstudypb.test` | `Demo123!` | Demonstrar a gestão dos estudos seedados. | É a pesquisadora associada aos três estudos de demonstração. |
| Rafael Lima | Coordenador | `rafael.lima@clinicalstudypb.test` | `Demo123!` | Demonstrar o perfil de coordenação na Web. | O seed não cria vínculo de coordenação com um estudo. |
| Bianca Oliveira | Participante | `bianca.oliveira@clinicalstudypb.test` | `Demo123!` | Demonstrar o acesso do participante no Mobile. | O seed não cria candidato, participação nem visitas para Bianca; por isso, as listas Mobile podem ficar vazias. |

O seed cria as quatro contas e três estudos, mas não cria vínculos entre participantes e estudos. Fixtures automatizadas e usuários com domínio `example.test` são dados isolados de teste, não contas adicionais do roteiro. Consulte também a documentação de [usuários e controle de acesso](docs/releases/release1/usuarios-e-controle-de-acesso.md) e do [seed do banco](docs/releases/release1/sprint01/banco_de_dados/README-BD.md).

## Tecnologias

O projeto é organizado em quatro componentes principais:

| Componente | Tecnologia |
|---|---|
| Backend | TypeScript, NestJS, Node.js |
| Web | TypeScript, React, Vite |
| Mobile | TypeScript, React Native, Expo |
| Banco de dados | PostgreSQL |
| Testes backend | Jest + Supertest |
| Testes web | Vitest + Testing Library |
| Testes E2E web | Cypress |
| Testes mobile | Jest + React Native Testing Library |
| CI | GitHub Actions |

A comunicação entre as interfaces e o backend ocorre por meio de uma API REST, responsável pela autenticação, autorização, validações e regras de negócio. Os dados são armazenados no PostgreSQL.

## Início rápido

Pré-requisitos: Docker Desktop em execução e, para os comandos locais, Node.js 24.15.0 ou superior na linha 24.

```powershell
docker compose up --build -d --wait
```

A web fica em `http://localhost:5173` e a API em `http://localhost:3000`. O Compose aplica as migrations e cria as contas fictícias acima. O aplicativo mobile não é iniciado pelo Compose; veja o [README do mobile](mobile/README.md). O passo a passo completo está no [guia de instalação](docs/releases/release1/README.md#5-instalação-e-execução).

## Documentação

Cada release tem um README com arquitetura, diagramas, funcionalidades implementadas, instalação e execução, testes, documentação da API, pendências e processo de desenvolvimento:

| Release | Sprints | Requisitos | Documento |
|---|---|---|---|
| Release 1 — Usuários, estudos e recrutamento | 1 e 2 | RF01 a RF11 | **[README da Release 1](docs/releases/release1/README.md)** |
| Release 2 — Acompanhamento e Mobile | 3 e 4 | RF12 a RF22 | **[README da Release 2](docs/releases/release2/README.md)** |

Na Release 2, o aceite de RF19 e RF20 no aplicativo ainda está pendente. A situação de cada requisito e as pendências estão nas seções 3 e 8 do README da Release 2.