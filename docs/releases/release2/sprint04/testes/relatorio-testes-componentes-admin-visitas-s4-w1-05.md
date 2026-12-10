# Relatório de testes de componentes de administração e visitas (S4-W1-05)

Os testes foram escritos e executados em 09/12/2026, na branch `feature/web-sonally`, a partir do commit `15ad713`. Entraram 11 testes de componente, com Vitest e Testing Library, cobrindo perfil, erro de vínculo, inclusão e edição de visitas e atividades. Cada área foi verificada depois de uma falha e depois de recarregar a página. Os testes revelaram dois defeitos na Web, que foram corrigidos.

## 1. Identificação

| Campo | Valor |
|---|---|
| Projeto | ClinicalStudyPB |
| Release | Release 2 |
| Sprint | Sprint 4 (24/11 a 07/12/2026) |
| Task | S4-W1-05: Testar componentes de administração e visitas |
| Descrição no planejamento | "Usar Vitest e Testing Library para perfil, erro de vínculo, inclusão e edição de atividades. Cobrir estado após falha e após recarregar." ([planejamento](../planejamento.md)) |
| Item pai | S4-QA: Validar release em CI |
| Pré-requisitos | S3C-W1-01 (Criar conta Participante pelo Admin) e S3C-W1-03 (Editar visita e recarregar atividades) |
| Entrega relacionada | S4-QA-05: Executar regressão final e fechar evidências |
| Responsável | Sonally (Web 1) |
| Data da execução | 09/12/2026 |
| Branch / commit base | `feature/web-sonally` / `15ad713`, mais as alterações desta task |

## 2. Objetivo

Garantir com testes de componente que, depois de uma falha (recusa da API ou queda de conexão) e depois de recarregar a página:

1. a tela mostra só o que o backend gravou;
2. nenhum registro é duplicado;
3. o que o usuário digitou é preservado enquanto o formulário está aberto;
4. nenhuma mensagem de erro antiga sobrevive à recarga.

## 3. Ambiente de testes

| Item | Valor |
|---|---|
| Executor | Vitest, ambiente jsdom |
| Biblioteca | Testing Library (React) |
| API | Simulada em memória, com estado: guarda o que o "backend" gravou e permite injetar recusas e quedas de conexão |
| Recarga | O teste desmonta a tela (`unmount`) e a monta de novo sobre a mesma API em memória. Assim, só o que foi persistido pode aparecer |
| Cypress de regressão | Web em `localhost:5173` e API em `localhost:3000`, com o PostgreSQL de desenvolvimento |

## 4. Cenários e resultados

| ID | Área | Arquivo | Cenário | Resultado |
|---|---|---|---|---|
| S4-W1-05-01 | Perfil (S3C-W1-01) | `web/src/pages/UsersPage.test.tsx` | Depois do 409 de e-mail duplicado, o usuário corrige o e-mail e uma única conta é criada. Na recarga, a lista mostra o perfil Participante vindo da API, e o filtro por perfil funciona | Aprovado |
| S4-W1-05-02 | Perfil | idem | Com falha de conexão no cadastro, o formulário continua preenchido e a mensagem não tem detalhe técnico. Na recarga, nenhuma conta aparece | Reprovado na primeira execução. Aprovado após a correção 5.1 |
| S4-W1-05-03 | Perfil | idem | Com a troca de perfil recusada pela API, o valor digitado é mantido. Na recarga, a linha e o formulário mostram o perfil persistido. Uma nova tentativa válida é salva | Aprovado |
| S4-W1-05-04 | Erro de vínculo | `web/src/pages/candidatesRegistration.test.tsx` | 422 porque a conta participante foi inativada depois de a lista carregar: o erro aparece no campo da conta, uma única vez, e os dados são preservados. Na recarga, a conta não é mais oferecida, e o cadastro com outra conta funciona | Reprovado na primeira execução. Aprovado após a correção 5.2 |
| S4-W1-05-05 | Erro de vínculo | idem | 409 porque a conta já está vinculada a um candidato no estudo: o formulário é mantido. Na recarga, a lista tem um único candidato | Aprovado |
| S4-W1-05-06 | Inclusão (RF11) | `web/src/pages/candidatesInclusion.test.tsx` | Recusa `STUDY_FULL`: na recarga, o candidato continua Elegível e o erro antigo não aparece. Quando a vaga é liberada, a inclusão conclui com o aviso de última vaga | Aprovado |
| S4-W1-05-07 | Inclusão | idem | Recusa 422 `CANDIDATO_SEM_VINCULO` com a listagem antiga: a tela explica o bloqueio. Na recarga, o candidato aparece como legado e a inclusão fica desabilitada | Aprovado |
| S4-W1-05-08 | Edição de visita (S3C-W1-03) | `web/src/components/StudyVisitsSection.test.tsx` | Edição recusada: na recarga, a lista e o formulário mostram os dados persistidos. Uma nova edição sobrevive a outra recarga, e as atividades são mantidas | Aprovado |
| S4-W1-05-09 | Edição de visita | idem | Edição gravada, mas a conexão caiu na resposta: na recarga, a tela mostra o que o backend salvou, sem reenviar | Aprovado |
| S4-W1-05-10 | Atividades (S3C-W1-02) | idem | Atividade recusada: na recarga, só as atividades anteriores aparecem. A nova tentativa aparece uma única vez depois de outra recarga | Aprovado |
| S4-W1-05-11 | Atividades | idem | Atividade gravada, mas a conexão caiu e o diálogo foi fechado: na recarga, ela aparece uma única vez | Aprovado |

Os testes estão nos blocos marcados "(S4-W1-05)" de cada arquivo.

## 5. Defeitos encontrados e correções

### 5.1 Texto técnico na falha de conexão da tela de usuários

Quando a conexão caía ao salvar uma conta, a tela mostrava o texto técnico "Failed to fetch". Agora mostra "Não foi possível comunicar com o servidor. Tente novamente.".

Arquivo alterado: `web/src/pages/UsersPage.tsx`.

### 5.2 Recusa da conta anunciada duas vezes no cadastro de candidato

No 422 da conta participante, a mesma mensagem aparecia duas vezes: como erro do campo e como aviso geral. O leitor de tela também a anunciava duas vezes. Agora o aviso geral é omitido quando só repete o erro do campo. Se as mensagens forem diferentes, as duas continuam aparecendo.

Arquivo alterado: `web/src/candidates/CandidateForm.tsx`.

Com as duas correções removidas, os cenários S4-W1-05-02 e S4-W1-05-04 falham. Isso confirma que os testes detectam esses defeitos.

## 6. Resultados das suítes

| Suíte | Resultado |
|---|---|
| Vitest (web) | 886/886, sendo 11 novos (eram 875) |
| Build (web) | Aprovado |
| Cypress | 28/28: `fluxo-acesso-usuarios` (7), `rf08-candidatos` (6), `rf11-inclusao` (11) e `fluxo-criterios-visitas` (4) |

```bash
# em web/
npx vitest run
npm run build
npx cypress run --spec "cypress/e2e/fluxo-acesso-usuarios.cy.ts,cypress/e2e/rf08-candidatos.cy.ts,cypress/e2e/rf11-inclusao.cy.ts,cypress/e2e/fluxo-criterios-visitas.cy.ts"
```

## 7. Pendências e observações

| ID | Observação | Tipo | Encaminhamento |
|---|---|---|---|
| O-01 | As correções 5.1 e 5.2 não foram reproduzidas manualmente no navegador, porque isso exigiria derrubar a API no meio do envio ou inativar uma conta com o formulário aberto | Limitação de execução | Cobertas pelos testes S4-W1-05-02 e S4-W1-05-04 e pelo Cypress |
| O-02 | Em `candidatesRegistration.test.tsx`, o `beforeEach(() => request.mockReset())` devolve o próprio mock, e o Vitest o chama sem argumentos na limpeza | Cuidado para testes futuros | Mocks desse arquivo não devem lançar erro para caminhos desconhecidos |

## 8. Critérios de aceite

| Critério | Situação |
|---|---|
| Vitest e Testing Library para perfil | Atendido (S4-W1-05-01 a S4-W1-05-03) |
| Erro de vínculo | Atendido (S4-W1-05-04, S4-W1-05-05 e S4-W1-05-07) |
| Inclusão | Atendido (S4-W1-05-06 e S4-W1-05-07) |
| Edição de visitas e atividades | Atendido (S4-W1-05-08 a S4-W1-05-11) |
| Estado após falha | Atendido em todos os cenários |
| Estado após recarregar | Atendido em todos os cenários |

## 9. Conclusão

As quatro áreas da task têm testes que verificam o estado depois de uma falha e depois de recarregar a página. Os testes revelaram dois defeitos, que foram corrigidos, e a suíte completa da Web passa.

| Indicador | Valor |
|---|---|
| Cenários da task | 11 executados: 9 aprovados e 2 reprovados e corrigidos |
| Defeitos corrigidos | 2 (seções 5.1 e 5.2) |
| Vitest | 886/886 |
| Cypress | 28/28 |
