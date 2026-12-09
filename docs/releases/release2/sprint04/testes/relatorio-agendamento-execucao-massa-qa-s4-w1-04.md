# Relatório de integração do agendamento e da execução de visita (S4-W1-04)

O percurso foi feito em 09/12/2026, na Web local, com a API e o PostgreSQL de desenvolvimento, na branch `feature/web-sonally`. O código validado está no commit `349c5a2`. A task entrega ao QA uma massa reproduzível de RF12 a RF15, criada pela API com os perfis reais. Ela também corrigiu o painel do Coordenador, que ignorava estudos em execução. Todos os dados são fictícios.

## 1. Identificação

| Campo | Valor |
|---|---|
| Projeto | ClinicalStudyPB |
| Release | Release 2 |
| Sprint | Sprint 4 (24/11 a 07/12/2026) |
| Task | S4-W1-04: Integrar agendamento e execução de visita |
| Descrição no planejamento | "Percorrer estudo, candidato incluído, agenda, execução, avaliação e histórico RF12–RF15. Ajustar carregamento por perfil e entregar massa reproduzível ao QA." ([planejamento](../planejamento.md)) |
| Item pai | S4-INT: Integrar API, Web e Mobile |
| Pré-requisitos | S3C-W1-03 (Editar visita e recarregar atividades) e S3C-BE-03 (Autorizar leitura de visitas previstas) |
| Entrega relacionada | S4-QA-05: Executar regressão final e fechar evidências |
| Responsável | Sonally (Web 1) |
| Data da execução | 09/12/2026 |
| Branch / commit | `feature/web-sonally` / `349c5a2` |

## 2. Objetivo

1. Percorrer o fluxo estudo → candidato incluído → agenda (RF12) → situação (RF13) → resultados (RF14) → histórico (RF15) com os perfis Pesquisador e Coordenador.
2. Conferir que cada perfil carrega os dados certos, em estudo em recrutamento e em execução.
3. Entregar ao QA uma massa que possa ser recriada a qualquer momento.

## 3. Ambiente de testes

| Item | Valor |
|---|---|
| Web | Vite em `localhost:5173` |
| API | NestJS em `localhost:3000` |
| Banco | PostgreSQL de desenvolvimento (Docker, porta 5433), migrado e com o seed de demonstração |
| Contas | `marina.costa` (Pesquisador) e `rafael.lima` (Coordenador) `@clinicalstudypb.test`, senha `Demo123!` |
| Estudos usados | EST-011 (recrutamento) e EST-012 (execução), criados pela massa. O EST-010 é uma sobra parcial de uma execução interrompida |

## 4. Massa de dados

### 4.1 Como gerar

Pré-requisitos: API no ar, migrations aplicadas e seed de demonstração. Com `py run.py` ou `docker compose up`, isso já acontece.

```bash
cd backend
npm run seed:qa:rf12-rf15                         # estudo termina em recrutamento
npm run seed:qa:rf12-rf15 -- --execucao           # estudo termina em execução
npm run seed:qa:rf12-rf15 -- --out massa.json     # grava também os IDs em JSON
```

- Cada execução cria um estudo novo (`QA RF12-RF15 <data hora>`). Nada que já existe é alterado, então o script pode rodar quantas vezes for preciso.
- Tudo é criado pela API, com o perfil que faz cada passo no uso real. Por isso a massa passa pelas mesmas validações da interface.
- No fim, o script confere o histórico da Ana pelo Pesquisador e pelo Coordenador. Se algo não bater, ele para com erro.
- Fora de `localhost`, o script só roda com `ALLOW_QA_SEED=true`.

### 4.2 O que é criado

| Passo | Perfil | Dados |
|---|---|---|
| Estudo e protocolo | Pesquisador (Marina Costa) | Estudo com 10 vagas e término em 31/12/2099, com 1 critério de inclusão e 1 de exclusão |
| Visitas previstas | Pesquisador | 1. Consulta inicial: Pressão arterial (Exame) e Questionário de sono (Questionário). 2. Retorno, 14 dias: Pressão arterial. 3. Encerramento, 30 dias: Avaliação final, sem agendamento (continua editável) |
| Vínculo | Administrador | Rafael Lima (Coordenador) vinculado ao estudo |
| Candidatos | Coordenador | Ana, Bruno e Carla incluídos. Davi elegível com consentimento, mas não incluído |
| Agenda (RF12) e situação (RF13) | Coordenador | Ver a tabela abaixo |
| Resultados (RF14) | Pesquisador | 2 resultados na visita realizada da Ana |

| Participante | Visita | Situação | Observação |
|---|---|---|---|
| Ana Ribeiro QA | 1. Consulta inicial | Realizada | Resultados: 120/80 mmHg e 7 pontos |
| Ana Ribeiro QA | 2. Retorno | Agendada | Daqui a 14 dias, às 09:00 |
| Bruno Teixeira QA | 1. Consulta inicial | Ausente | Hoje |
| Bruno Teixeira QA | 1. Consulta inicial | Agendada | Daqui a 7 dias, às 09:00 (novo agendamento depois da ausência) |
| Carla Mendes QA | 1. Consulta inicial | Cancelada | Estava marcada para daqui a 3 dias. Sem resultados |

**Nomes:** cada participante recebe no fim do nome os 4 caracteres da execução (por exemplo, `Ana Ribeiro QA n02x`). Assim, rodar o script de novo não cria contas homônimas. Nas tabelas acima, os nomes aparecem sem esse sufixo.

**Contas dos participantes:** os e-mails seguem o formato `qa.<nome>.<sufixo>@example.test`, com a senha `QaDemo123!`. O script imprime os e-mails ao terminar, e eles servem para entrar no app mobile.

## 5. Cenários e resultados

### 5.1 Roteiro do Coordenador (`rafael.lima`)

| ID | Tela | Resultado esperado | Resultado |
|---|---|---|---|
| S4-W1-04-01 | Painel | Em "Próximas visitas" aparecem a Consulta inicial do Bruno (+7 dias) e o Retorno da Ana (+14 dias), também com o estudo em execução | Reprovado na execução. Corrigido (seção 6.1) |
| S4-W1-04-02 | Candidatos e participantes | Davi aparece como Elegível, não incluído. Só vale para estudo em recrutamento, porque a fase de execução não lista candidatos | Aprovado |
| S4-W1-04-03 | Participantes incluídos | Ana, Bruno e Carla aparecem, e Davi não. "Agendar visita" abre o formulário com o estudo e o participante escolhidos | Aprovado |
| S4-W1-04-04 | Visitas e avaliações | Indicadores: 02 agendadas, 01 realizada, 02 ausências e cancelamentos. A visita realizada da Ana mostra os 2 resultados só para consulta, com o aviso de que o registro é feito pelo Pesquisador. O histórico da Ana mostra a visita 1, com resultados, e a visita 2, ainda não realizada | Aprovado, em recrutamento e em execução |

### 5.2 Roteiro do Pesquisador (`marina.costa`), nos detalhes do estudo

| ID | Seção | Resultado esperado | Resultado |
|---|---|---|---|
| S4-W1-04-05 | Critérios e visitas previstas | As 3 visitas e suas atividades aparecem. Consulta inicial e Retorno têm agendamento, então atividades e ordem ficam bloqueadas. Encerramento aceita editar e adicionar atividade | Aprovado |
| S4-W1-04-06 | Visitas agendadas | Aparecem as 5 visitas. Na visita da Ana, "Registrar resultados" abre o painel com "2 de 2 com resultado" | Aprovado |
| S4-W1-04-07 | Histórico por participante | Mesmo conteúdo que o Coordenador vê | Aprovado |
| S4-W1-04-08 | Edição do protocolo | Editar o nome da Encerramento, ou adicionar atividade nela, faz a agenda e o histórico recarregarem sozinhos (S4-W1-02) | Aprovado |

Em todos os cenários, as respostas da API foram conferidas no navegador, e as chamadas do Pesquisador responderam 200.

## 6. Defeitos encontrados e correções

### 6.1 Painel do Coordenador ignorava estudos em execução

"Próximas visitas" carregava só a lista de estudos em recrutamento. O painel passou a usar os estudos em recrutamento e em execução (`useSchedulableStudies`) e ignora os encerrados. Entrou um teste novo no Vitest.

## 7. Resultados das suítes

| Suíte | Resultado |
|---|---|
| Vitest (web) | 867/867, sendo 1 novo |
| Cypress | `rf12-rf13-agendamento-situacao`, `s4-qa-02-fluxo-completo` e `fluxo-criterios-visitas`: todos aprovados |

```bash
# em backend/
npm run seed:qa:rf12-rf15
npm run seed:qa:rf12-rf15 -- --execucao
# em web/
npx vitest run
npx cypress run --spec "cypress/e2e/rf12-rf13-agendamento-situacao.cy.ts,cypress/e2e/s4-qa-02-fluxo-completo.cy.ts,cypress/e2e/fluxo-criterios-visitas.cy.ts"
```

## 8. Pendências e observações

| ID | Observação | Tipo | Encaminhamento |
|---|---|---|---|
| A1 | `GET /studies/acompanhamento` e `GET /studies/disponiveis-recrutamento` devolvem todos os estudos da fase, mas as consultas por estudo exigem o vínculo em `estudos_coordenadores`. No painel, o seletor de monitoramento começou por um estudo encerrado sem vínculo, e `dashboard`, `reschedule-requests` e `withdrawal-requests` responderam 403. O mesmo acontece nos seletores de Visitas e Participantes | Defeito, fora desta task | Já previsto em S4-CONT-BE-01 (filtrar as listagens pelo vínculo) e S4-CONT-WEB2-01 (seletores), na [contingência do Coordenador](../cont-s4-contingencia-coordenador.md). Na regressão, usar estudos criados pela massa, que já têm o vínculo |
| A2 | Em "Visitas agendadas", a visita Realizada mostra o botão "Registrar resultados" mesmo quando todas as atividades já têm resultado. O painel informa "2 de 2 com resultado" e não oferece novo registro | Texto da interface (menor) | Comportamento correto, só o texto confunde |

## 9. Critérios de aceite

| Critério | Situação |
|---|---|
| Percurso estudo → inclusão → agenda → execução → avaliação → histórico | Atendido (seção 5) |
| Carregamento por perfil ajustado | Atendido após a correção 6.1. O A1 fica com a contingência |
| Massa reproduzível entregue ao QA | Atendido (seção 4) |

## 10. Conclusão

No commit `349c5a2`, o fluxo RF12 a RF15 funciona para o Pesquisador e para o Coordenador, em estudo em recrutamento e em execução. O QA tem um comando que recria a massa completa pela API.

| Indicador | Valor |
|---|---|
| Cenários da task | 8 executados: 7 aprovados e 1 reprovado e corrigido |
| Defeitos corrigidos | 1 (seção 6.1) |
| Achados encaminhados | 2 (A1 e A2) |
| Vitest | 867/867 |
| Cypress | 3 specs aprovadas |
