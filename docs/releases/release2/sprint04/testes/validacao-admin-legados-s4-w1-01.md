# Validação de administração e dados legados (S4-W1-01)

Entrega da task **S4-W1-01 · Validar administração e dados legados**, que alimenta a S4-QA-05.
Pré-requisitos atendidos: S3C-W1-01 (Admin cria conta de Participante) e S3C-BE-02 (vínculo obrigatório no cadastro de candidato).
Dados 100% fictícios.

## 1. O que foi testado nas telas reais (09/12/2026)

O teste foi feito na Web local (`localhost:5173`), com a API e o PostgreSQL reais. Cobriu dados novos, criados durante o teste, e dados antigos, que já estavam na base.

| # | Perfil | Cenário | Resultado |
|---|---|---|---|
| 1 | Admin | Criar conta com perfil Participante | OK. A conta aparece como Participante Ativo, com o aviso de que o uso é pelo aplicativo mobile |
| 2 | Admin | Criar outra conta com o mesmo e-mail, em maiúsculas | OK. Recusa na própria tela: "Já existe uma conta com este e-mail." Nada é gravado |
| 3 | Coordenador | Cadastro de candidato: a conta nova aparece no seletor | OK. Mostra nome e e-mail completo (D03) |
| 4 | Admin | Inativar a conta pela edição ("Situação da conta") | OK |
| 5 | Coordenador | Recarregar o cadastro de candidato | OK. A conta inativa some do seletor |
| 6 | Admin | Reativar a conta | OK. Ela volta ao seletor |
| 7 | Coordenador | Abrir um candidato **legado** (sem conta) | **Regressão, corrigida.** Ver a seção 2 |
| 8 | Coordenador | Abrir um candidato **vinculado** | OK. As três etapas continuam disponíveis |

Os dados antigos usados foram 5 candidatos legados do EST-003 na base local: 1 em avaliação e 4 incluídos, sendo 3 com participação ativa e 1 retirada.

## 2. Regressão corrigida na Web: candidato legado (D10)

**Antes:**
- O legado aparecia igual a um candidato com conta.
- Os botões *Avaliar elegibilidade*, *Registrar consentimento* e *Incluir participante* ficavam ativos.
- Ao enviar, a API recusava com `422 CANDIDATO_SEM_VINCULO`, e a tela mostrava a mensagem genérica "Não foi possível concluir a avaliação… tente novamente", que convidava a repetir uma operação que nunca vai passar.

**Depois:**
- A Web lê o `id_usuario` que a API já devolve na listagem de candidatos.
- Na lista, o legado aparece com a marca **"Legado sem conta · somente consulta"**.
- Nos detalhes, os dados continuam consultáveis, aparece o aviso da D10 e as três etapas ficam desabilitadas.
- Se uma lista desatualizada ainda permitir o envio, o `422 CANDIDATO_SEM_VINCULO` nas três etapas mostra a mesma explicação, em vez da mensagem genérica.
- Candidatos com conta não mudam.

Arquivos: `web/src/candidates/candidatesApi.ts` e `web/src/pages/coordenatorPage.tsx`. Testes: 6 novos, entre o cliente de API e a página.

**Para o QA reproduzir:** na Web, como Coordenador, abra Candidatos e participantes, escolha um estudo com candidato antigo sem conta e abra os Detalhes. Pela API, o mesmo candidato deve continuar recusando avaliação, consentimento e inclusão com `422`.

## 3. Contas ambíguas para decisão do Admin

A D10 proíbe associar contas a legados por nome ou e-mail. Por isso a identificação é feita por um relatório **somente leitura**, que aponta os casos e deixa a decisão para o Administrador:

```bash
cd backend
npm run report:contas-ambiguas
npm run report:contas-ambiguas -- --json relatorio.json   # também em JSON
```

| Categoria | Por que é ambígua | Decisão sugerida ao Admin |
|---|---|---|
| Legado com e-mail igual ao de uma conta | Pode ser a mesma pessoa, mas a D10 proíbe vincular automaticamente | Confirmar a pessoa. Se for ela, cadastrar um novo candidato com a conta; o legado fica como histórico. Se a conta não for de Participante ativo, decidir se cria uma |
| Legado sem e-mail correspondente, com nome igual ao de conta de Participante | O nome sozinho não identifica a pessoa; pode haver várias contas com o mesmo nome | Confirmar com a pessoa antes de qualquer cadastro |
| Contas de Participante homônimas | No seletor do Coordenador, só o e-mail diferencia as contas | Conferir se são pessoas distintas ou contas duplicadas |
| Candidato vinculado a conta inativa ou de outro perfil | O participante não consegue usar o aplicativo | Reativar a conta ou decidir o encaminhamento |
| Legado sem nenhuma correspondência | Apenas informativo | Fica como legado (D10) |

A comparação ignora acentos, maiúsculas e espaços repetidos. A classificação está em `backend/scripts/lib-contas-ambiguas.mjs`, com 6 testes que cobrem todas as categorias: `node --test scripts/lib-contas-ambiguas.test.mjs`.

**Resultado na base local (09/12/2026):** 17 candidatos (5 legados) e 17 contas.
- **4 pares de contas homônimas**, todos criados por execuções repetidas da massa de QA da S4-W1-04. Corrigido na origem: agora o script põe um sufixo da execução no nome do participante. Os pares antigos continuam na base local até o Admin decidir.
- Nenhum legado com e-mail ou nome igual ao de uma conta.
- Nenhum vínculo com conta inválida.

Rode o relatório na base que será usada na regressão, porque a base local não representa os dados de produção.

## 4. Automação executada

- Vitest web: **873 testes** passando (6 novos).
- Teste do classificador do relatório: 6 testes passando.
- Cypress (API e banco reais): `fluxo-acesso-usuarios`, `rf08-candidatos`, `rf09-elegibilidade`, `rf10-consentimento`, `rf11-inclusao` e `s4-qa-02-fluxo-completo`. São 35 testes, todos passando.
