# Relatório de cobertura global do backend — S4-QA-04

Gerado por `backend/scripts/generate-global-coverage-report.mjs` a partir dos arquivos que o Jest gravou nesta execução.

## Identificação da execução

| Campo | Valor |
|---|---|
| Projeto | ClinicalStudyPB |
| Release / Sprint / Task | Release 2 / Sprint 4 / S4-QA-04 |
| Data e hora (UTC) | 2026-12-08T00:05:03.464Z |
| Branch | `feature/QA-zeton` |
| Evento | execução local |
| SHA do checkout testado (`git rev-parse HEAD`) | `867f40825c3224c20585ab35e9ca9eed60c0a66b` |
| `GITHUB_SHA` | não se aplica |
| SHA de origem do PR (head) | não se aplica |
| SHA da base do PR | não se aplica |
| `GITHUB_REF` | não se aplica |
| Execução / tentativa | execução local |
| Configuração | `backend/jest-coverage.config.cjs` |
| Comando | `npm run test:coverage:all` (testes unitários e E2E na mesma execução) |

**Atenção:** havia alterações não commitadas em `backend/` durante a medição. O resultado vale para o conteúdo do disco, e não exatamente para o SHA acima.

## Resultado global

| Métrica | Resultado |
|---|---:|
| Linhas cobertas | 1404 |
| Linhas instrumentadas | 1462 |
| Cobertura global de linhas | 96,03% |
| Meta mínima | 80% |
| Resultado da meta | Aprovado |
| Arquivos no denominador | 41 |

O percentual é calculado como linhas cobertas ÷ linhas instrumentadas, sem arredondar antes de comparar com a meta. O Jest informou 96,03% no coverage-summary.json.

Outras métricas, só informativas (a meta desta task é a de linhas):

| Métrica | Cobertas / total | Percentual |
|---|---:|---:|
| Statements | 1474/1564 | 94,25% |
| Branches | 1033/1218 | 84,81% |
| Functions | 271/273 | 99,27% |

## Cobertura por módulo

| Módulo | Arquivos | Linhas cobertas | Linhas instrumentadas | Cobertura |
|---|---:|---:|---:|---:|
| Aplicação (raiz de src) | 2 | 6 | 6 | 100,00% |
| Autenticação (auth) | 9 | 78 | 81 | 96,30% |
| Persistência (database) | 1 | 26 | 29 | 89,66% |
| Estudos e operações clínicas (studies) | 25 | 937 | 988 | 94,84% |
| Modelos e validações da API (swagger) | 1 | 268 | 268 | 100,00% |
| Usuários (users) | 3 | 89 | 90 | 98,89% |

## Arquivos sem cobertura

Nenhum arquivo do denominador ficou com cobertura zero.

## Arquivos com linhas descobertas

| Arquivo | Cobertas / total | Cobertura | Linhas descobertas |
|---|---:|---:|---|
| `src/database/database.service.ts` | 26/29 | 89,66% | 23, 24, 25 |
| `src/auth/auth.service.ts` | 10/11 | 90,91% | 12 |
| `src/studies/studies.service.ts` | 132/144 | 91,67% | 150, 189, 293, 294, 296, 302, 340, 363, 402, 405, 408, 420 |
| `src/studies/participant-visits.service.ts` | 265/288 | 92,01% | 198, 274, 383, 438, 466, 471, 549, 568, 626, 641, 683, 863, 906, 921, 1006, 1111, 1126, 1158, 1183, 1235, 1251, 1351, 1356 |
| `src/auth/token.util.ts` | 25/27 | 92,59% | 12, 68 |
| `src/studies/criteria.service.ts` | 58/62 | 93,55% | 90, 156, 164, 175 |
| `src/studies/studies.controller.ts` | 15/16 | 93,75% | 87 |
| `src/studies/visits.service.ts` | 71/75 | 94,67% | 207, 262, 295, 298 |
| `src/studies/candidates.service.ts` | 138/144 | 95,83% | 176, 258, 398, 443, 555, 564 |
| `src/users/users.service.ts` | 39/40 | 97,50% | 93 |
| `src/studies/participant-self-service.service.ts` | 60/61 | 98,36% | 121 |

## Arquivos sem código executável

Arquivos elegíveis que só declaram tipos e interfaces. A compilação com o TypeScript do projeto não deixa nenhum código deles em runtime, por isso o Jest não os lista. Foram conferidos um a um por este script e contam 0/0, sem mudar o percentual.

- `src/auth/auth.types.ts`
- `src/auth/authenticated-request.ts`
- `src/studies/assessment-results.types.ts`
- `src/studies/criteria.types.ts`
- `src/studies/participant-self-service.types.ts`
- `src/studies/participant-visits.types.ts`
- `src/studies/visits.types.ts`

## Todos os arquivos do denominador

| Arquivo | Cobertas / total | Cobertura |
|---|---:|---:|
| `src/app.controller.ts` | 4/4 | 100,00% |
| `src/app.service.ts` | 2/2 | 100,00% |
| `src/auth/access-token.guard.ts` | 14/14 | 100,00% |
| `src/auth/auth.controller.ts` | 11/11 | 100,00% |
| `src/auth/auth.service.ts` | 10/11 | 90,91% |
| `src/auth/auth.types.ts` | 0/0 | só tipos (0/0) |
| `src/auth/authenticated-request.ts` | 0/0 | só tipos (0/0) |
| `src/auth/roles.decorator.ts` | 2/2 | 100,00% |
| `src/auth/roles.guard.ts` | 8/8 | 100,00% |
| `src/auth/sessions.service.ts` | 8/8 | 100,00% |
| `src/auth/token.util.ts` | 25/27 | 92,59% |
| `src/database/database.service.ts` | 26/29 | 89,66% |
| `src/studies/assessment-results.types.ts` | 0/0 | só tipos (0/0) |
| `src/studies/candidates.controller.ts` | 17/17 | 100,00% |
| `src/studies/candidates.service.ts` | 138/144 | 95,83% |
| `src/studies/candidates.types.ts` | 1/1 | 100,00% |
| `src/studies/candidates.validation.ts` | 4/4 | 100,00% |
| `src/studies/criteria.controller.ts` | 10/10 | 100,00% |
| `src/studies/criteria.service.ts` | 58/62 | 93,55% |
| `src/studies/criteria.types.ts` | 0/0 | só tipos (0/0) |
| `src/studies/participant-consents.controller.ts` | 8/8 | 100,00% |
| `src/studies/participant-consents.service.ts` | 24/24 | 100,00% |
| `src/studies/participant-self-service.controller.ts` | 22/22 | 100,00% |
| `src/studies/participant-self-service.service.ts` | 60/61 | 98,36% |
| `src/studies/participant-self-service.types.ts` | 0/0 | só tipos (0/0) |
| `src/studies/participant-visit-request.dto.ts` | 27/27 | 100,00% |
| `src/studies/participant-visits.controller.ts` | 34/34 | 100,00% |
| `src/studies/participant-visits.service.ts` | 265/288 | 92,01% |
| `src/studies/participant-visits.types.ts` | 0/0 | só tipos (0/0) |
| `src/studies/studies.controller.ts` | 15/16 | 93,75% |
| `src/studies/studies.service.ts` | 132/144 | 91,67% |
| `src/studies/study-indicators.dto.ts` | 16/16 | 100,00% |
| `src/studies/study.types.ts` | 5/5 | 100,00% |
| `src/studies/visits.controller.ts` | 18/18 | 100,00% |
| `src/studies/visits.service.ts` | 71/75 | 94,67% |
| `src/studies/visits.types.ts` | 0/0 | só tipos (0/0) |
| `src/studies/withdrawal-request.dto.ts` | 12/12 | 100,00% |
| `src/swagger/api.models.ts` | 268/268 | 100,00% |
| `src/users/user.types.ts` | 1/1 | 100,00% |
| `src/users/users.controller.ts` | 49/49 | 100,00% |
| `src/users/users.service.ts` | 39/40 | 97,50% |

## Regra do denominador e exclusões

Padrões de `collectCoverageFrom` em `jest-coverage.config.cjs`: `src/**/*.ts`, `!src/**/*.spec.ts`, `!src/main.ts`, `!src/**/*.module.ts`, `!src/cors.config.ts`.

Arquivos `.ts` em `src/`: 73. Elegíveis para medição: 41.

| Padrão excluído | Arquivos afetados | Motivo | Justificativa técnica |
|---|---:|---|---|
| `!src/**/*.spec.ts` | 25 | Arquivos de teste | Testes unitários do Jest; não são código de produção. |
| `!src/main.ts` | 1 | Bootstrap da aplicação | Carrega o .env, cria a aplicação Nest, monta o Swagger e chama listen. Nenhum teste sobe esse arquivo. |
| `!src/**/*.module.ts` | 5 | Composição do NestJS | Só declaram @Module com imports, controllers, providers e exports, sem lógica. |
| `!src/cors.config.ts` | 1 | Configuração | Origens, métodos e headers de CORS lidos do ambiente, sem regra de negócio. |

<details><summary>Arquivos excluídos</summary>

- `!src/**/*.spec.ts`: `src/app.controller.spec.ts`, `src/auth/access-token.guard.spec.ts`, `src/auth/auth.service.spec.ts`, `src/auth/roles.guard.spec.ts`, `src/database/database.service.spec.ts`, `src/studies/assessment-results.service.spec.ts`, `src/studies/candidates.assessment.dto.spec.ts`, `src/studies/candidates.assessment.service.spec.ts`, `src/studies/candidates.authorization.spec.ts`, `src/studies/candidates.dto.spec.ts`, `src/studies/candidates.link.spec.ts`, `src/studies/candidates.service.spec.ts`, `src/studies/criteria.dto.spec.ts`, `src/studies/criteria.service.spec.ts`, `src/studies/participant-consents.service.spec.ts`, `src/studies/participant-self-service.dto.spec.ts`, `src/studies/participant-self-service.service.spec.ts`, `src/studies/participant-visits.dto.spec.ts`, `src/studies/participant-visits.service.spec.ts`, `src/studies/studies.dto.spec.ts`, `src/studies/studies.service.spec.ts`, `src/studies/visits.dto.spec.ts`, `src/studies/visits.service.spec.ts`, `src/users/users.controller.spec.ts`, `src/users/users.service.spec.ts`
- `!src/main.ts`: `src/main.ts`
- `!src/**/*.module.ts`: `src/app.module.ts`, `src/auth/auth.module.ts`, `src/database/database.module.ts`, `src/studies/studies.module.ts`, `src/users/users.module.ts`
- `!src/cors.config.ts`: `src/cors.config.ts`

</details>

## Integridade da medição

- Todos os 41 arquivos elegíveis estão no denominador: 34 vieram do relatório do Jest e 7 só declaram tipos, conferidos pela compilação. Nenhum arquivo fora da regra aparece no relatório.
- Os totais do coverage-summary.json conferem com o recálculo feito a partir do coverage-final.json.
- Todas as exclusões têm justificativa registrada.

## Conclusão

APROVADO: cobertura global de linhas de 96,03%, com meta de 80%.

