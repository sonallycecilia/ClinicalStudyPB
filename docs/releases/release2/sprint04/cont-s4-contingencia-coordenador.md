# ClinicalStudyPB — Padronização da autorização por estudo e conclusão da gestão de vínculos do Coordenador

**Release 2 · Sprint 4 · PBI de contingência · Prioridade alta · Regras de autorização por estudo**

## Objetivo e diagnóstico

Garantir que o Coordenador veja e opere apenas os estudos aos quais está vinculado. A auditoria de código identificou a tabela `estudos_coordenadores` e uma rota de atribuição. A principal falha é o uso inconsistente desse vínculo. Hoje, um Coordenador pode conseguir cadastrar um candidato em um estudo e receber `403` ao abrir o painel desse mesmo estudo.

| Área | Evidência da auditoria | Trabalho restante |
|---|---|---|
| Pesquisador | RF04–RF07 e RF14 implementados para o responsável | Testar regressão e aplicar V3 ao recrutamento |
| Administração (RF01) | Atribuição disponível na API. Listagem e remoção não localizadas | Verificar e completar a API e criar a interface administrativa |
| Estudos e critérios | Visitas previstas validam vínculo. Critérios e listagens têm lacunas. Detalhe geral restrito ao Pesquisador | Filtrar consultas e oferecer detalhe para leitura ao Coordenador vinculado |
| Recrutamento (RF08–RF11) | Fluxos existentes, com autorização ampla | Aplicar a política aprovada para vínculo, perfil e fase |
| Visitas (RF12–RF13) | Escrita sem validação de vínculo. A Web oferece apenas recrutamento | Validar vínculo e permitir acompanhamento também em execução, conforme a API |
| Histórico e retirada (RF15–RF16) | Pedidos já validam vínculo. Histórico, listagens de participantes e retirada direta têm lacunas | Corrigir esses caminhos e testar os pedidos existentes |
| Painel e relatório (RF21–RF22) | Operações validam vínculo. O seletor oferece estudos que retornam `403` | Filtrar a origem das opções, inclusive `/studies/acompanhamento` |

O diagnóstico vem de uma revisão de código em modo leitura. Os cenários abaixo orientam a validação funcional.

## S4-CONT-PO-01 · Regras de negócio e aceite

**Estado da entrega:** V2–V4 aprovadas pela PO. Para V1, a PO prefere um Coordenador por estudo se isso simplificar o desenvolvimento. A especificação adota esse limite como referência, sujeito à conferência do esquema e dos vínculos existentes. Aceite funcional pendente.

### Regras documentadas

- **Vínculo e acesso.** O contrato `contratos-api-rf19-rf22.md` confirma que o Administrador vincula o Coordenador ao estudo. Cada consulta ou ação exige conta ativa, vínculo vigente e pertencimento do recurso ao estudo. A API deve aplicar a mesma regra em listagens, consultas por ID e gravações.
- **Pedidos do aplicativo.** O Coordenador vinculado aceita ou recusa o reagendamento (RF19) e efetiva a retirada solicitada (RF20). RF20 não oferece recusa. A propriedade do estudo, por si só, não autoriza essas operações. Validar essa permissão antes de chamar a rotina compartilhada de retirada.
- **Pesquisador.** Preservar RF04–RF07 e RF14. Manter RF12, RF13 e a retirada direta de RF16 no estudo próprio conforme a D-04 da Sprint 3 citada pela auditoria. A equipe deve conferir a referência original ao publicar a especificação.

### Decisões da PO

| ID local | Regra de negócio | Consequência para a equipe |
|---|---|---|
| V1 | Cada estudo pode ter zero ou um Coordenador designado por vez. Um Coordenador pode atuar em vários estudos. | Somente o Administrador consulta e gerencia as designações. A troca em um estudo preserva os demais vínculos e o histórico. |
| V2 | Estudos antigos sem Coordenador aguardam designação explícita. Permitir a atribuição já em planejamento. | Sem vínculo, o Coordenador recebe lista vazia ou apenas seus outros estudos. O Pesquisador responsável mantém o acesso previsto. |
| V3 | Reservar RF08–RF11 ao Coordenador vinculado durante recrutamento. | Altera permissões observadas do Pesquisador em RF08 e RF11. Conferir RF09 e RF10 separadamente. Aplicar a restrição na API e na Web. |
| V4 | Adotar a tabela de fases abaixo para o Coordenador. | Registrar a decisão também no contrato RF19–RF22, que ainda aponta essa definição como pendente. |

### Operações por fase do estudo · V4 aprovada

| Operação do Coordenador vinculado | Planejamento | Recrutamento | Execução | Encerrado |
|---|:---:|:---:|:---:|:---:|
| Consultar detalhes, critérios e visitas previstas | Sim | Sim | Sim | Sim |
| Cadastrar, avaliar, registrar consentimento e incluir (RF08–RF11) | Não | Sim | Não | Não |
| Agendar e registrar situação das visitas (RF12–RF13) | Não | Sim | Sim | Não |
| Consultar participantes, histórico e pedidos | Não | Sim | Sim | Sim |
| Registrar retirada direta, decidir reagendamento ou efetivar retirada solicitada | Não | Sim | Sim | Não |
| Consultar painel e gerar relatório (RF21–RF22) | Não | Sim | Sim | Sim |

A fase limita a operação. Continuam valendo as condições do recurso, como participação ativa, vaga disponível e pedido pendente. Antes de encerrar, verificar pedidos pendentes e definir seu tratamento com o PO.

### Critérios de aceite da autorização

1. Com A e B na mesma fase e sob o mesmo Pesquisador, o Coordenador vinculado apenas a A visualiza somente A. Forçar o ID de B ou usar um recurso de B em A deve falhar sem revelar dados ou gravar alterações.
2. Após a revogação, a próxima requisição ao estudo deve ser negada mesmo com sessão aberta. A Web limpa a seleção e os dados anteriores. Os demais vínculos continuam válidos.
3. O Pesquisador proprietário pode registrar retirada direta nas condições de RF16. Ao tentar decidir RF19 ou efetivar RF20 como Pesquisador, recebe negativa e o pedido permanece pendente.
4. Em execução, o seletor de acompanhamento oferece o estudo vinculado para visitas. O seletor de recrutamento o exclui. Verificar as demais fases conforme V4.

## Distribuição das tasks

| ID | Responsável | Entrega | Prioridade | Estimativa |
|---|---|---|:---:|---:|
| S4-CONT-PO-01 | PO / Líder técnico | Regras e aceite | 1 | 1h |
| S4-CONT-BE-01 | Backend | Vínculos e autorização na API | 1 | 4h |
| S4-CONT-WEB1-01 | Web 1 | Gestão de vínculos e consulta de estudos | 1 | 3h |
| S4-CONT-WEB2-01 | Web 2 | Seletores e acompanhamento em execução | 1 | 2h |
| S4-CONT-MOB-01 | Mobile | Regressão dos pedidos mobile | 2 | 1h |
| S4-CONT-QA-01 | QA/DevOps | Testes de autorização e regressão | 1 | 3h |
| | **Total** | | | **14h** |

Prioridade 1 é a mais alta. A estimativa revisada de 14h excede em **2h** a reserva original de 12h. Após o diagnóstico, a equipe deve reestimar as correções e o PO deve conferir a capacidade disponível antes de fechar o escopo.

## Matriz de permissões

O perfil define as ações disponíveis. O vínculo determina em quais estudos o usuário pode exercê-las. O Administrador gerencia os vínculos pelo RF01. As consultas de protocolo, critérios e visitas previstas permitem ao Coordenador executar o fluxo operacional.

| Ação | Pesquisador responsável | Coordenador vinculado |
|---|:---:|:---:|
| Criar estudo (RF04) | Sim | Não |
| Consultar detalhes do estudo | Sim | Sim |
| Editar estudo (RF04) | Sim | Não |
| Definir critérios de elegibilidade (RF05) | Sim | Não |
| Consultar critérios de elegibilidade | Sim | Sim |
| Definir visitas e atividades previstas (RF06) | Sim | Não |
| Consultar visitas e atividades previstas | Sim | Sim |
| Alterar fase do estudo (RF07) | Sim | Não |
| Cadastrar candidatos (RF08) | Não | Sim |
| Avaliar elegibilidade (RF09) | Não | Sim |
| Registrar consentimento simulado (RF10) | Não | Sim |
| Incluir participantes (RF11) | Não | Sim |
| Agendar visitas (RF12) | Sim, conforme D-04 | Sim |
| Registrar realização, ausência ou cancelamento (RF13) | Sim, conforme D-04 | Sim |
| Registrar resultados fictícios das avaliações (RF14) | Sim | Não |
| Consultar histórico de visitas e avaliações (RF15) | Sim | Sim |
| Decidir reagendamento e efetivar retirada solicitada (RF19–RF20) | Não | Sim |
| Registrar retirada direta (RF16) | Sim, conforme D-04 | Sim |
| Consultar painel (RF21) | Sim | Sim |
| Gerar relatório por estudo (RF22) | Sim | Sim |

**Exemplo de fluxo.** O Pesquisador prevê uma avaliação de memória na primeira visita. O Coordenador agenda a visita de Ana, processa eventual reagendamento e registra o comparecimento. O Pesquisador registra o resultado da avaliação. Ambos podem consultar o histórico de Ana naquele estudo.

## Tasks Contigência

### S4-CONT-PO-01 — Formalizar as regras de autorização por estudo

- [x] Consolidar o diagnóstico, as regras por perfil e os critérios de aceite neste documento.
- [x] Distinguir retirada direta de decisão sobre pedido mobile conforme o contrato RF19–RF22.
- [x] Registrar a preferência para V1 e a aprovação de V2–V4.
- [x] Confirmar a viabilidade de V1 com o Backend e conferir a referência da D-04.
- [x] Publicar a versão aprovada e sincronizar as fases com o contrato RF19–RF22.
- [ ] Conferir as evidências de integração e registrar o aceite final.

**Aceite:** a equipe consegue determinar o acesso pelo perfil, vínculo e fase do estudo. As decisões estão versionadas e os cenários integrados foram avaliados pelo PO.

### S4-CONT-BE-01 — Corrigir vínculos e autorização na API

- [ ] Reutilizar `estudos_coordenadores`. Conferir restrições e estudos com múltiplos vínculos vigentes antes de aplicar o limite. Se houver conflito, encaminhar à PO a escolha do responsável e o custo da adaptação, sem excluir vínculos automaticamente.
- [ ] Garantir no banco no máximo uma designação vigente por estudo, inclusive sob concorrência. Fazer a substituição em transação. Se falhar, preservar o vínculo anterior.
- [ ] Revisar guards, controllers, services e consultas de listagem e acesso por ID.
- [ ] Conferir RF04–RF16, RF21–RF22 e o processamento dos pedidos de RF19–RF20.
- [ ] Validar se candidato, participante, visita ou pedido pertence ao estudo autorizado, inclusive quando o cliente altera um ID.
- [ ] Atualizar OpenAPI e testes automatizados de acesso permitido, negado e revogado.

**Aceite:** as listagens retornam somente estudos autorizados. A API rejeita ações indevidas com `403` conforme o contrato, sem gravar alterações. A remoção do vínculo revoga o acesso e preserva os registros históricos.

### S4-CONT-WEB1-01 — Corrigir gestão de vínculos e telas de estudos

- [ ] Exibir o Coordenador atual ou “Sem coordenador”. Usar seleção única e ações de atribuir, substituir e remover. Confirmar a troca indicando os dois nomes.
- [ ] Conferir a listagem por usuário e o estado vazio para Coordenador sem vínculo.
- [ ] Disponibilizar detalhes, critérios, visitas e atividades previstas para consulta pelo Coordenador.
- [ ] Revisar menus, botões, rotas diretas e mensagens de acesso negado para criação, edição e mudança de fase.

**Aceite:** o Administrador gerencia vínculos. O Coordenador consulta os estudos atribuídos e suas definições. O Pesquisador responsável consegue editar o protocolo e gerenciar a fase conforme as regras aprovadas.

### S4-CONT-WEB2-01 — Corrigir os fluxos operacionais do Coordenador

- [ ] Usar somente estudos autorizados nos seletores de recrutamento, participantes, visitas, retiradas, painel e relatório.
- [ ] Separar as listas de recrutamento e acompanhamento. Expor agendamento e atualização de visitas em recrutamento e execução conforme contrato.
- [ ] Testar troca de estudo, lista vazia e revogação de vínculo durante uma sessão. Limpar os dados da seleção anterior.

**Aceite:** o seletor oferece apenas estudos válidos para a operação. O Coordenador vinculado consegue acompanhar visitas em execução e abrir painel e relatório sem erros de autorização causados por opções indevidas.

### S4-CONT-MOB-01 — Verificar a integração com o aplicativo do Participante

- [ ] Conferir estudos, visitas e histórico do Participante (RF17–RF18).
- [ ] Testar confirmação de presença, pedido de reagendamento e solicitação de retirada (RF19–RF20).
- [ ] Conferir se cada decisão do Coordenador aparece na participação e na visita correspondentes.
- [ ] Anexar evidências da regressão e registrar eventual falha de integração para correção e reestimativa.

**Aceite:** o Participante consulta os próprios dados e acompanha os pedidos no estudo correto. Uma decisão sobre o estudo A preserva os dados da participação no estudo B.

### S4-CONT-QA-01 — Validar permissões, isolamento entre estudos e regressão

- [ ] Revisar testes, fixtures, seeds e usuários de demonstração conforme a matriz aprovada.
- [ ] Preparar os estudos A e B com o mesmo Pesquisador responsável, ambos em recrutamento, e um Coordenador diferente vinculado a cada um. Incluir outro Pesquisador sem vínculo com A.
- [ ] Executar os cenários abaixo pela API e pelas interfaces aplicáveis.
- [ ] Rodar os testes integrados Web–Backend–Mobile, a regressão e a pipeline de CI.
- [ ] Anexar evidências, registrar falhas com passos de reprodução e repetir os testes após as correções.

**Aceite:** os cenários positivos e negativos têm resultados registrados, as correções foram retestadas e a pipeline passou.

## Cenários mínimos de aceite

| Cenário | Resultado esperado |
|---|---|
| Mesmo Coordenador designado para A e B | Acesso aos dois estudos permitido conforme a fase |
| Administrador substitui o Coordenador apenas em A | O anterior perde acesso a A e mantém B. O novo acessa A |
| Duas atribuições simultâneas ao mesmo estudo | No máximo uma designação vigente, sem sobrescrita silenciosa |
| Falha na substituição | Vínculo anterior preservado |
| Coordenador A consulta o estudo A | Acesso permitido |
| Coordenador A lista os estudos disponíveis | B fica fora da lista |
| Coordenador A troca o ID de A pelo de B na URL ou na API | Acesso negado, sem exposição de dados |
| Coordenador A tenta editar o protocolo de A | Alteração bloqueada |
| Coordenador A cadastra candidato válido em A durante recrutamento | Cadastro concluído |
| Pesquisador tenta RF08–RF11 em A | Bloquear as quatro operações mesmo no estudo próprio, sem gravar alterações |
| Pesquisador responsável registra resultado de avaliação válida em A | Resultado salvo |
| Coordenador A tenta registrar resultado de avaliação em A | Gravação bloqueada |
| Pesquisador sem vínculo tenta acessar A | Acesso negado |
| Ambos os perfis autorizados consultam histórico, painel e relatório de A | Dados restritos a A |
| Administrador remove o vínculo do Coordenador A | Próxima tentativa de acesso a A bloqueada |
| Coordenador A tenta processar um pedido de B | Operação negada e pedido preservado |
| Participante solicita reagendamento ou retirada em A e o Coordenador A processa | Aplicativo exibe a atualização em A |

### Cobertura adicional da regressão

- [ ] Administrador lista, adiciona e remove um vínculo. Coordenador sem vínculo recebe lista vazia.
- [ ] Com o vínculo ativo apenas em A, testar critérios, visitas previstas, RF08–RF13, histórico, retirada direta, painel e relatório em A e B. Usar dados válidos e a mesma fase nos dois estudos para isolar o efeito do vínculo.
- [ ] Repetir RF12–RF13 em execução pela Web. Verificar RF12, RF13 e retirada direta pelo Pesquisador responsável conforme D-04.
- [ ] Testar as restrições de planejamento e encerramento. Confirmar que operações negadas preservam os dados.
- [ ] Atualizar o teste que permite cadastro sem vínculo e as massas de teste que usam Coordenador sem designação, mantendo casos negativos explícitos.

## Ordem de execução e dependências

**Divisão sugerida:** Letícia assume PO (1h), Backend (4h) e Web 1 (3h), totalizando 8h estimadas. Web 2 (2h) pode avançar em paralelo. A estimativa se baseia na auditoria e depende da estrutura dos componentes compartilhados.

| Frente | Insumo necessário | Como validar de forma independente |
|---|---|---|
| Backend + Web 1 | Contrato de listagem, atribuição, remoção e consulta de detalhes | Criar A e B, atribuir A pela tela administrativa, conferir leitura do detalhe e testar a revogação pela API e pela Web 1. |
| Web 2 | Formato das listas de recrutamento e acompanhamento e fases aprovadas | Usar respostas simuladas ou dados de teste com vínculo criado pela API. Validar os seletores sem esperar a tela administrativa. |
| Aceite integrado | API e ambas as interfaces disponíveis | Atribuir pela Web 1, operar pela Web 2 e revogar pela Web 1. Confirmar a negativa na próxima ação da Web 2. |

Combinar antes dos commits quem altera o cliente HTTP, tipos, rotas e hooks compartilhados. Publicar primeiro os formatos de resposta, os filtros por fase e o tratamento de lista vazia e de acesso negado.

O diagnóstico das seis áreas pode começar em paralelo. A publicação das regras pelo PO libera as correções. QA pode preparar os cenários enquanto a equipe implementa as mudanças.

```mermaid
flowchart TD
    P["PO publica as regras"] --> B["Backend"]
    P --> W1["Web 1"]
    P --> W2["Web 2"]
    P --> M["Mobile"]
    P --> Q["QA prepara cenários"]
    B --> I["Integração"]
    W1 --> I
    W2 --> I
    M --> I
    Q --> T["QA executa testes integrados"]
    I --> T
    T --> A["PO verifica evidências e decide o aceite"]
```

## Registro de conclusão de cada task

- **Diagnóstico** — comportamento observado, cenário de reprodução e regra esperada.
- **Correção** — alterações realizadas e link do PR, ou justificativa para manter a implementação verificada.
- **Validação** — perfil, vínculo, fase do estudo, resultado obtido e evidência do teste.
- **Pendências** — divergências em aberto, impacto e responsável pelo acompanhamento.
