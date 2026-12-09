# Validação de vagas e estados no recrutamento (S4-W1-03)

Registro da task **S4-W1-03 · Validar vagas e estados no recrutamento**, que libera o QA (S4-QA-05).
Objetivo: testar a inclusão na última vaga e o bloqueio quando o estudo está encerrado, corrigir as mensagens e comparar o estado mostrado na Web com a resposta da API.
Dados 100% fictícios.

## 1. Como gerar a massa

Pré-requisitos: API no ar (`localhost:3000`), migrations aplicadas e seed de demonstração. Com `py run.py` ou `docker compose up` isso já acontece.

```bash
cd backend
npm run seed:qa:vagas                         # cria os estudos A e B
npm run seed:qa:vagas -- --out massa.json     # grava também os IDs em JSON
```

- **Estudo A** (`QA Vagas A <data hora>`): está em recrutamento, tem **limite de 2 vagas** e 3 candidatos elegíveis, todos com consentimento e conta vinculada. Nenhum candidato vem incluído.
- **Estudo B** (`QA Vagas B <data hora>`): está em recrutamento e tem 1 candidato elegível com consentimento.
- O Coordenador demo (Rafael) fica vinculado aos dois estudos.
- O script **não inclui ninguém**: as inclusões são justamente o que se testa na Web.
- Os nomes dos candidatos levam um sufixo por execução, então dá para rodar várias vezes.
- Fora de `localhost`, o script só roda com `ALLOW_QA_SEED=true`.

## 2. Roteiro e resultado

Ambiente local, Coordenador `rafael.lima`, Pesquisador `marina.costa`. Massa usada: EST-051 (A) e EST-052 (B).

| # | Passo | Resposta da API | Exibido na Web | Resultado |
|---|-------|-----------------|----------------|-----------|
| 1 | Incluir o 1º candidato do estudo A | 201, `participantsLinked: 1`, `participantLimit: 2` | Confirmação + "Vagas ocupadas: 1 de 2."; linha passa a "Incluído" | OK; texto de vagas conferido por teste automatizado (correção 2) |
| 2 | Incluir o 2º candidato (última vaga) | 201, `participantsLinked: 2`, `participantLimit: 2` | "Vagas ocupadas: 2 de 2 — a última vaga do estudo foi preenchida." | OK; texto de vagas conferido por teste automatizado (correção 2) |
| 3 | Tentar incluir o 3º candidato | 400 `STUDY_FULL` | "O estudo não possui vagas disponíveis."; candidato continua "Elegível" | OK |
| 4 | Abrir a inclusão no estudo B, encerrar o estudo pelo Pesquisador e confirmar | 403 (Coordenador só inclui em estudos em recrutamento) | Mensagem explicando que o estudo saiu do recrutamento | OK (após correção 1) |
| 5 | Clicar em "Atualizar estudos" na tela do Coordenador | `/studies/disponiveis-recrutamento` não lista mais o B | Estudo B some do seletor | OK |
| 6 | Conferir a visão do Pesquisador | A: `recrutamento`, 2/2; B: `encerrado`, 0/5 | A: 2 de 2, 100%, 0 restantes; B: encerrado, 0 de 5 | OK, coincide |

## 3. Correções feitas

1. **Mensagem do 403 na inclusão.** Antes, quando o estudo era encerrado com o modal aberto, a tela dizia "Você não tem permissão para realizar esta inclusão.". Isso induzia o Coordenador a achar que o problema era o perfil dele. Agora a tela diz que a inclusão não é permitida porque o estudo não está mais em recrutamento (por exemplo, foi encerrado) ou está fora do acesso do usuário, e pede para atualizar a lista de estudos.
   - Arquivo: `web/src/candidates/candidatesApi.ts` (`INCLUSION_FORBIDDEN_MESSAGE`).
2. **Vagas na confirmação de inclusão.** Depois de uma inclusão bem-sucedida, o modal volta para os detalhes do candidato. Por isso o bloco "Participantes vinculados / limite do estudo" nunca aparecia. A confirmação agora mostra as vagas devolvidas pela API e avisa quando a última vaga foi preenchida.
   - Arquivo: `web/src/pages/coordenatorPage.tsx` (`CandidateDetailsModal`).

## 4. Testes automatizados

- **Vitest:** os 3 testes que esperavam o texto antigo do 403 foram atualizados. Entraram 2 testes novos sobre as vagas na confirmação (`1 de 5` e `2 de 2`, com o aviso de última vaga). Sem as correções, 5 testes falham. Com as correções, a suíte inteira passa: 875 testes.
- **Cypress:** `rf11-inclusao.cy.ts` (11) e `s4-qa-02-fluxo-completo.cy.ts` (1) passaram.

## 5. Observações (não corrigidas nesta task)

- Depois de um `STUDY_FULL`, o botão "Confirmar inclusão" continua habilitado. Se o usuário clicar de novo, recebe a mesma recusa e nenhum dado é alterado. É um comportamento já coberto pelos testes RF11 ("mantém confirmação após recusa").
- As listas do Coordenador (`/studies/disponiveis-recrutamento` e `/studies/acompanhamento`) não filtram pelos estudos vinculados ao Coordenador. Esse é o achado A1, que fica com S4-CONT-BE-01 e S4-CONT-WEB2-01.
- Quando o estudo é encerrado, o **Pesquisador dono** recebe 400 sem `code` ao tentar incluir. Na Web, essa recusa aparece como a mensagem genérica de inclusão.
