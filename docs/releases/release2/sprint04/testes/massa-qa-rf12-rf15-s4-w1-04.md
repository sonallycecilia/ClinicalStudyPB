# Massa reproduzível RF12–RF15 e percurso integrado (S4-W1-04)

Entrega da task **S4-W1-04 · Integrar agendamento e execução de visita** para o QA (S4-QA-05).
Dados 100% fictícios.

## 1. Como gerar a massa

Pré-requisitos: API no ar (`localhost:3000`), migrations aplicadas e seed de demonstração (contas fictícias). Com `py run.py` ou `docker compose up` isso já acontece.

```bash
cd backend
npm run seed:qa:rf12-rf15                         # estudo termina em recrutamento
npm run seed:qa:rf12-rf15 -- --execucao           # estudo termina em execução
npm run seed:qa:rf12-rf15 -- --out massa.json     # grava também os IDs em JSON
```

- Cada execução cria **um estudo novo** (`QA RF12-RF15 <data hora>`). Nada que já existe é alterado, então dá para rodar quantas vezes precisar.
- Tudo é criado **pela API**, com o perfil que faz cada passo no uso real. Por isso a massa passa pelas mesmas validações da interface.
- No fim, o script confere o histórico da Ana pelo Pesquisador e pelo Coordenador. Se algo não bater, ele para com erro.
- Fora de `localhost` o script se recusa a rodar, a menos que `ALLOW_QA_SEED=true`.

## 2. O que é criado

| Passo | Perfil | Dados |
|---|---|---|
| Estudo e protocolo | Pesquisador (Marina Costa) | Estudo com 10 vagas, término em 31/12/2099. 1 critério de inclusão e 1 de exclusão |
| Visitas previstas | Pesquisador | **1. Consulta inicial**: Pressão arterial (Exame), Questionário de sono (Questionário). **2. Retorno**, 14 dias: Pressão arterial. **3. Encerramento**, 30 dias: Avaliação final, **sem agendamento** (continua editável) |
| Vínculo | Administrador | Rafael Lima (Coordenador) vinculado ao estudo |
| Candidatos | Coordenador | Ana, Bruno e Carla **incluídos**. Davi **elegível com consentimento, não incluído** |
| Agenda (RF12) e situação (RF13) | Coordenador | Ver tabela abaixo |
| Resultados (RF14) | Pesquisador | 2 resultados na visita realizada da Ana |

| Participante | Visita | Situação | Observação |
|---|---|---|---|
| Ana Ribeiro QA | 1. Consulta inicial | Realizada | Resultados: 120/80 mmHg e 7 pontos |
| Ana Ribeiro QA | 2. Retorno | Agendada | Daqui a 14 dias, 09:00 |
| Bruno Teixeira QA | 1. Consulta inicial | Ausente | Hoje |
| Bruno Teixeira QA | 1. Consulta inicial | Agendada | Daqui a 7 dias, 09:00 (novo agendamento após a ausência) |
| Carla Mendes QA | 1. Consulta inicial | Cancelada | Era daqui a 3 dias. Sem resultados |

**Nomes:** cada participante recebe no fim do nome os 4 caracteres da execução (ex.: `Ana Ribeiro QA n02x`), para que rodar o script de novo não crie contas homônimas. Nas tabelas acima, os nomes aparecem sem esse sufixo.

**Contas:** as do seed de demonstração (`marina.costa`, `rafael.lima` `@clinicalstudypb.test`, senha `Demo123!`). Os participantes recebem e-mails `qa.<nome>.<sufixo>@example.test`, com a senha `QaDemo123!`. O script imprime os e-mails ao terminar, e eles servem para o login no app mobile.

## 3. Roteiro de percurso por perfil

**Coordenador** (`rafael.lima`):

1. **Painel**: em "Próximas visitas" aparecem a *Consulta inicial* do Bruno (+7 dias) e o *Retorno* da Ana (+14 dias), **também quando o estudo está em execução**.
2. **Candidatos e participantes**: Davi aparece como Elegível, não incluído. Só vale para estudo em recrutamento, porque a fase de execução não lista candidatos.
3. **Participantes incluídos**: aparecem Ana, Bruno e Carla. Davi não aparece. "Agendar visita" abre o formulário com o estudo e o participante já escolhidos.
4. **Visitas e avaliações**:
   - Indicadores: agendadas 02, realizadas 01, ausências e cancelamentos 02.
   - A visita realizada da Ana mostra os 2 resultados só para consulta, com o aviso de que o registro é feito pelo Pesquisador.
   - O histórico da Ana mostra a visita 1, com resultados, e a visita 2, ainda não realizada.

**Pesquisador** (`marina.costa`), em Estudos clínicos, nos detalhes do estudo:

1. **Critérios e visitas previstas**: as 3 visitas e suas atividades aparecem.
   - *Consulta inicial* e *Retorno* têm agendamento: atividades e ordem ficam bloqueadas.
   - *Encerramento* aceita editar e adicionar atividade.
2. **Visitas agendadas**: aparecem as 5 visitas. Na da Ana, "Registrar resultados" abre o painel com "2 de 2 com resultado".
3. **Histórico por participante**: mostra o mesmo conteúdo que o Coordenador vê.
4. Editar o nome da *Encerramento*, ou adicionar atividade nela, faz a agenda e o histórico recarregarem sozinhos (S4-W1-02).

## 4. Resultado do percurso feito na entrega (09/12/2026)

Percorri o fluxo nos estudos EST-011 (recrutamento) e EST-012 (execução), com os dois perfis, conferindo também as respostas da API no navegador.

| Item | Resultado |
|---|---|
| Pesquisador: estudo, protocolo, agenda, resultados e histórico | OK, todas as chamadas com 200 |
| Coordenador: participantes, visitas, histórico, detalhes com resultados | OK em recrutamento e em execução |
| Coordenador, **Painel → Próximas visitas** | **Corrigido nesta task.** Ignorava estudos em execução, porque carregava só a lista de recrutamento. Agora inclui recrutamento e execução e ignora encerrados |
| Coordenador, Painel (monitoramento) | **Pendente, fora desta task.** Ver o achado A1 |

### Achados para acompanhamento

- **A1 · Estudos sem vínculo nas listas do Coordenador.**
  - `GET /studies/acompanhamento` e `GET /studies/disponiveis-recrutamento` devolvem todos os estudos da fase, mas as consultas por estudo exigem o vínculo em `estudos_coordenadores`.
  - No painel, o seletor de monitoramento partiu de um estudo encerrado sem vínculo, e `dashboard`, `reschedule-requests` e `withdrawal-requests` responderam **403**.
  - O mesmo vale para os seletores de Visitas e Participantes quando o usuário escolhe um estudo sem vínculo.
  - Já está previsto em **S4-CONT-BE-01** (filtrar as listagens pelo vínculo) e **S4-CONT-WEB2-01** (seletores), em [cont-s4-contingencia-coordenador.md](../cont-s4-contingencia-coordenador.md).
  - **Para a regressão:** use estudos criados por este script, porque eles já têm o vínculo.
- **A2 · Texto do botão (menor).** Na seção "Visitas agendadas" do Pesquisador, a visita Realizada mostra "Registrar resultados" mesmo quando todas as atividades já têm resultado. O painel informa "2 de 2 com resultado" e não oferece novo registro, então o comportamento está certo e só o texto do botão confunde.

## 5. Automação

- Vitest web: 867 testes. O novo teste cobre as próximas visitas de estudos em execução no painel (S4-W1-04).
- Cypress que passa pelo mesmo fluxo: `rf12-rf13-agendamento-situacao.cy.ts`, `s4-qa-02-fluxo-completo.cy.ts` e `fluxo-criterios-visitas.cy.ts`. Todos passaram em 09/12/2026.
