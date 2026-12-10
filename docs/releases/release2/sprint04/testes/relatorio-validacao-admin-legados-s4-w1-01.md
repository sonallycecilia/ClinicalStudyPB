# Relatório de validação de administração e dados legados (S4-W1-01)

Os testes foram feitos em 09/12/2026, nas telas reais da Web local, com a API e o PostgreSQL de desenvolvimento, na branch `feature/web-sonally`. O código validado está no commit `e35ef77`. Foram usados dados novos, criados durante o teste, e dados antigos, que já estavam na base. Todos os dados são fictícios. A task encontrou uma regressão na Web com candidatos legados e a corrigiu. Também criou um relatório somente leitura de contas ambíguas para decisão do Administrador.

## 1. Identificação

| Campo | Valor |
|---|---|
| Projeto | ClinicalStudyPB |
| Release | Release 2 |
| Sprint | Sprint 4 (24/11 a 07/12/2026) |
| Task | S4-W1-01: Validar administração e dados legados |
| Descrição no planejamento | "Testar criação, ativação e vínculo a partir das telas reais com dados antigos e novos. Verificar o bloqueio de avanço dos legados sem vínculo e corrigir regressões web." ([planejamento](../planejamento.md)) |
| Item pai | S4-INT: Integrar API, Web e Mobile |
| Pré-requisitos | S3C-W1-01 (Admin cria conta Participante) e S3C-BE-02 (vínculo obrigatório no cadastro de candidato) |
| Entrega relacionada | S4-QA-05: Executar regressão final e fechar evidências |
| Decisões aplicadas | D03 (associação da conta) e D10 (candidatos legados sem conta), da [especificação de aceite SC3](../especificacao-de-contratos-e-aceite-po-sc3.md) |
| Responsável | Sonally (Web 1) |
| Data da execução | 09/12/2026 |
| Branch / commit | `feature/web-sonally` / `e35ef77` |

## 2. Objetivo

Verificar nas telas reais que:

1. o Administrador cria, inativa e reativa contas Participante, e a tela recusa e-mail duplicado;
2. o seletor de contas do Coordenador acompanha essas mudanças;
3. candidatos legados sem conta (D10) continuam consultáveis, mas não podem avançar nas etapas que exigem vínculo;
4. contas que possam ser ambíguas sejam identificadas para decisão do Administrador, sem nenhum vínculo automático.

## 3. Ambiente de testes

| Item | Valor |
|---|---|
| Web | Vite em `localhost:5173` |
| API | NestJS em `localhost:3000` |
| Banco | PostgreSQL de desenvolvimento (Docker, porta 5433) |
| Contas | Seed de demonstração: `ana.souza` (Administrador) e `rafael.lima` (Coordenador) `@clinicalstudypb.test` |
| Dados antigos | 5 candidatos legados do EST-003: 1 em avaliação e 4 incluídos (3 com participação ativa e 1 retirada) |

## 4. Cenários e resultados

| ID | Perfil | Cenário | Resultado |
|---|---|---|---|
| S4-W1-01-01 | Admin | Criar conta com perfil Participante | Aprovado. A conta aparece como Participante Ativo, com o aviso de que o uso é pelo aplicativo mobile |
| S4-W1-01-02 | Admin | Criar outra conta com o mesmo e-mail, em maiúsculas | Aprovado. A tela recusa com "Já existe uma conta com este e-mail." e nada é gravado |
| S4-W1-01-03 | Coordenador | Cadastro de candidato: a conta nova aparece no seletor | Aprovado. Mostra nome e e-mail completo (D03) |
| S4-W1-01-04 | Admin | Inativar a conta pela edição ("Situação da conta") | Aprovado |
| S4-W1-01-05 | Coordenador | Recarregar o cadastro de candidato | Aprovado. A conta inativa some do seletor |
| S4-W1-01-06 | Admin | Reativar a conta | Aprovado. A conta volta ao seletor |
| S4-W1-01-07 | Coordenador | Abrir um candidato legado (sem conta) | Reprovado na execução. Regressão corrigida (seção 5). A correção está coberta por testes automatizados |
| S4-W1-01-08 | Coordenador | Abrir um candidato vinculado | Aprovado. As três etapas continuam disponíveis |

**Para o QA reproduzir o S4-W1-01-07:**
1. Na Web, entre como Coordenador e abra Candidatos e participantes.
2. Escolha um estudo com candidato antigo sem conta e abra os Detalhes.

Pela API, esse candidato deve continuar recusando avaliação, consentimento e inclusão com `422`.

## 5. Defeitos encontrados e correções

### 5.1 Candidato legado tratado como vinculado (D10)

**Antes da correção:**
- O legado aparecia igual a um candidato com conta.
- Os botões *Avaliar elegibilidade*, *Registrar consentimento* e *Incluir participante* ficavam ativos.
- Ao enviar, a API recusava com `422 CANDIDATO_SEM_VINCULO`.
- A tela mostrava a mensagem genérica "Não foi possível concluir a avaliação… tente novamente". Ela convidava a repetir uma operação que nunca vai passar.

**Depois da correção:**
- A Web lê o `id_usuario` que a API já devolve na listagem de candidatos.
- Na lista, o legado aparece com a marca "Legado sem conta · somente consulta".
- Nos detalhes, os dados continuam consultáveis, aparece o aviso da D10 e as três etapas ficam desabilitadas.
- Se uma lista desatualizada ainda permitir o envio, o `422 CANDIDATO_SEM_VINCULO` mostra a mesma explicação nas três etapas, em vez da mensagem genérica.
- Candidatos com conta não mudam.

Arquivos alterados: `web/src/candidates/candidatesApi.ts` e `web/src/pages/coordenatorPage.tsx`. Entraram 6 testes novos, entre o cliente de API e a página.

### 5.2 Contas homônimas criadas pela massa de QA

Execuções repetidas da massa da S4-W1-04 criavam participantes com o mesmo nome. O script `backend/scripts/seed-qa-rf12-rf15.mjs` passou a acrescentar um sufixo da execução ao nome. Os pares antigos continuam na base local até o Administrador decidir.

## 6. Contas ambíguas para decisão do Administrador

A D10 proíbe associar contas a legados por nome ou e-mail. Por isso, a identificação é feita por um relatório **somente leitura**, que aponta os casos e deixa a decisão para o Administrador:

```bash
cd backend
npm run report:contas-ambiguas
npm run report:contas-ambiguas -- --json relatorio.json   # também em JSON
```

| Categoria | Por que é ambígua | Decisão sugerida ao Admin |
|---|---|---|
| Legado com e-mail igual ao de uma conta | Pode ser a mesma pessoa, mas a D10 proíbe o vínculo automático | Confirmar a pessoa. Se for ela, cadastrar um novo candidato com a conta, e o legado fica como histórico. Se a conta não for de Participante ativo, decidir se cria uma |
| Legado sem e-mail correspondente, com nome igual ao de uma conta de Participante | O nome sozinho não identifica a pessoa, e pode haver várias contas com o mesmo nome | Confirmar com a pessoa antes de qualquer cadastro |
| Contas de Participante homônimas | No seletor do Coordenador, só o e-mail diferencia as contas | Conferir se são pessoas diferentes ou contas duplicadas |
| Candidato vinculado a conta inativa ou de outro perfil | O participante não consegue usar o aplicativo | Reativar a conta ou decidir o encaminhamento |
| Legado sem nenhuma correspondência | Apenas informativo | Fica como legado (D10) |

A comparação ignora acentos, maiúsculas e espaços repetidos. A classificação fica em `backend/scripts/lib-contas-ambiguas.mjs`, com 6 testes que cobrem todas as categorias.

**Resultado na base local em 09/12/2026:** 17 candidatos (5 legados) e 17 contas.
- 4 pares de contas homônimas, todos vindos da massa de QA (seção 5.2).
- Nenhum legado com e-mail ou nome igual ao de uma conta.
- Nenhum vínculo com conta inválida.

O relatório deve ser rodado na base usada na regressão, porque a base local não representa os dados de produção.

## 7. Resultados das suítes

| Suíte | Resultado |
|---|---|
| Vitest (web) | 873/873, sendo 6 novos |
| Classificador de contas ambíguas (`node:test`) | 6/6 |
| Cypress (API e banco reais) | 35/35 em 6 specs: `fluxo-acesso-usuarios`, `rf08-candidatos`, `rf09-elegibilidade`, `rf10-consentimento`, `rf11-inclusao` e `s4-qa-02-fluxo-completo` |

```bash
# em web/
npx vitest run
npx cypress run --spec "cypress/e2e/fluxo-acesso-usuarios.cy.ts,cypress/e2e/rf08-candidatos.cy.ts,cypress/e2e/rf09-elegibilidade.cy.ts,cypress/e2e/rf10-consentimento.cy.ts,cypress/e2e/rf11-inclusao.cy.ts,cypress/e2e/s4-qa-02-fluxo-completo.cy.ts"
# em backend/
node --test scripts/lib-contas-ambiguas.test.mjs
npm run report:contas-ambiguas
```

## 8. Pendências e observações

- A conta de teste "Conta S4W101 …", criada no S4-W1-01-01, ficou ativa na base local.
- Os 4 pares de contas homônimas da base local aguardam decisão do Administrador.

## 9. Critérios de aceite

| Critério | Situação |
|---|---|
| Criação de conta testada pela tela real | Atendido (S4-W1-01-01 e S4-W1-01-02) |
| Ativação e inativação refletidas no vínculo | Atendido (S4-W1-01-03 a S4-W1-01-06) |
| Dados antigos e novos exercitados | Atendido. Legados do EST-003 e contas criadas no teste |
| Bloqueio de avanço dos legados sem vínculo | Atendido após a correção 5.1 |
| Contas ambíguas identificadas para decisão do Admin | Atendido. Relatório somente leitura (seção 6) |
| Regressões web corrigidas | Atendido (seção 5) |

## 10. Conclusão

No commit `e35ef77`, a administração de contas Participante funciona pelas telas reais, e o seletor do Coordenador acompanha a criação, a inativação e a reativação. O candidato legado sem conta passou a ser identificado na lista e nos detalhes e fica bloqueado nas etapas que exigem vínculo, como define a D10.

| Indicador | Valor |
|---|---|
| Cenários da task | 8 executados: 7 aprovados e 1 reprovado e corrigido |
| Defeitos corrigidos | 2 (seções 5.1 e 5.2) |
| Vitest | 873/873 |
| Cypress | 35/35 |
