# Evidências · DV-01 e DV-04 (S4-PO-03)

Execução local em 11/12/2026, na branch `fix/s4-dv01-dv04` (base `origin/main` `181fa5f`) com as alterações ainda sem commit. Banco: PostgreSQL 17 (`postgres:17-bookworm`) descartável no Docker. Cada suíte E2E usa um schema temporário.

| Arquivo | Conteúdo | Resultado |
|---|---|---|
| [00-backend-build-lint.txt](./00-backend-build-lint.txt) | `nest build` e `oxlint --type-aware` | Aprovado |
| [01-backend-unitarios.txt](./01-backend-unitarios.txt) | Jest unitário do backend | 25 suítes, 292/292 |
| [02-backend-e2e.txt](./02-backend-e2e.txt) | Jest E2E do backend com PostgreSQL | 15 suítes, 184/184 |
| [02b-backend-e2e-dv04-por-teste.txt](./02b-backend-e2e-dv04-por-teste.txt) | Resultado por teste das suítes de RF20 e da migration 027 | 20/20 |
| [03-mobile-jest.txt](./03-mobile-jest.txt) | Jest do Mobile com `--runInBand` | 22 suítes, 235/235 |
| [04-mobile-lint-typecheck.txt](./04-mobile-lint-typecheck.txt) | `tsc --noEmit` e ESLint do Mobile | Aprovado, sem saída |
| [05-web-vitest.txt](./05-web-vitest.txt) | Vitest da Web | 54 arquivos, 927/927 |
| [06-web-build.txt](./06-web-build.txt) | `tsc --noEmit` e `vite build` | Aprovado |
| [07-migrate-027.txt](./07-migrate-027.txt) | `scripts/migrate.mjs` aplicando 001 a 027 num banco vazio | Aprovado |
| [08-concorrencia-20-rodadas.json](./08-concorrencia-20-rodadas.json) | Resultado de cada rodada de uma cópia temporária dos testes de concorrência, com 20 rodadas | 40/40 sem pedido pendente |
| [09-mobile-jest-paralelo.txt](./09-mobile-jest-paralelo.txt) | Jest do Mobile em paralelo: origin/main × branch, mesmo comando, 3 rodadas cada | 7/7 execuções aprovadas, sem regressão |

## Cenários de RF16 × RF20

| Cenário | Resultado esperado e verificado |
|---|---|
| Pedido RF20 pendente e depois RF16 | Participação `Retirado`. Pedido `Encerrada por retirada direta`, fora da fila `Pendente`. A efetivação tardia devolve `200` com esse estado, e um novo pedido no app recebe `409`. Auditoria: 1 `ALTERAR_SITUACAO` da participação e 1 `ENCERRAR_PEDIDO_RETIRADA`. |
| RF16 antes de qualquer pedido | O pedido RF20 recebe `409`, e um segundo RF16 recebe `400`. Nenhum pedido é criado. Há 1 evento de retirada. |
| RF20 efetivado e depois RF16 | RF16 recebe `400 PARTICIPATION_NOT_ACTIVE`. O pedido fica `Efetivada`, com 1 evento de retirada e 1 `EFETIVAR_RETIRADA`. |
| RF16 e efetivação RF20 simultâneos | Em 20 rodadas, a efetivação venceu 19 vezes e a RF16 venceu 1. Em todas houve 1 retirada, 1 evento de retirada e nenhum pedido `Pendente`. |
| RF16 e solicitação RF20 simultâneas | Em 20 rodadas, o pedido sempre chegou primeiro e foi encerrado pela RF16, sem pedido `Pendente`. A ordem inversa está coberta pelo cenário determinístico “RF16 antes de qualquer pedido”. |
| Migration 027 | Encerra apenas pedidos pendentes cuja participação está `Retirado` **e** tem um `ALTERAR_SITUACAO` para `Retirado` gravado pela API (com ator), sem `EFETIVAR_RETIRADA` do pedido. Usa como data o maior valor entre o horário da auditoria e o da solicitação. Os demais casos (sem auditoria, sem ator, com detalhes ilegíveis, já efetivados ou com participação `Concluído`) ficam `Pendente` e são listados num `NOTICE` para conciliação manual. A migration não grava auditoria. |

## Critério da migration 027

`applyWithdrawal` é o único código que grava `Retirado`. Ele é usado pela RF16 e pela efetivação RF20. A efetivação sempre marcou `processada_em` na mesma transação, e a RF16 sempre rodou com ator de auditoria, ativo desde a migration 019. Em 898129e, a RF16 também marcava `processada_em`. Esses pedidos aparecem como `Efetivada` sem `EFETIVAR_RETIRADA` e não são alterados. Gravações diretas de `Retirado` só aparecem em fixtures E2E e em SQL manual, e nesses casos a origem não pode ser comprovada. Por isso, “`Pendente` + `Retirado`” sozinho não basta, e a migration exige a auditoria da API.

Consulta de conciliação após a migration:

```sql
SELECT s.id_solicitacao, s.id_participacao, p.status, s.solicitada_em
FROM solicitacoes_retirada s
JOIN participacoes_estudo p USING (id_participacao)
WHERE s.processada_em IS NULL AND p.status <> 'Ativo';
```

## Limitações

- O aceite no app (passos 1 a 4 da S4-PO-08) não foi executado: não há emulador Android nem `adb` neste ambiente.
- Numa execução anterior em paralelo, o Jest do Mobile falhou em 6 suítes, inclusive em suítes não alteradas, com `Cannot read properties of null (reading 'useState')`. Na comparação com o mesmo comando ([09](./09-mobile-jest-paralelo.txt)), a origin/main e a branch passaram nas 3 rodadas cada. A falha é intermitente e não é regressão.
- Não foi simulado um banco legado real produzido pela API antiga. A 027 foi validada com dados montados no schema das migrations 001 a 026.
