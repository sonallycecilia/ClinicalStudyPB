# Evidências — S4-MOB-06

## Identificação

- Task: S4-MOB-06 — Testar componentes do aplicativo
- Release: Release 2
- Sprint: 4
- Branch: `mobile-integracao-2`
- SHA: `9af9fe0d1ce5f2d3966512e55ea5dbdbb134da39`
- Data: 2026-12-08
- Ambiente: Windows, Jest 30.5.2, jest-expo 58, React Native Testing Library 14.1.0

## Objetivo

Validar os componentes já integrados da S3C-MOB-01, S4-MOB-01, S4-MOB-02 e S4-MOB-03 por meio de testes Jest e React Native Testing Library. Não foram criados adaptadores ou fluxos de produção.

## Cenários

| Caso | Testes relevantes | Resultado |
|---|---|---|
| Aceite do termo | Termo pendente, bloqueio, ação de aceite, persistência, falha, nova tentativa, reconsulta e duplo toque | Aprovado |
| Data inválida no reagendamento | Mensagens locais, botão desabilitado, ausência de chamada ao serviço e preservação da data vigente | Aprovado |
| Duplo toque na confirmação | Um acionamento cria uma requisição, estado `sending` é exibido e resposta atualiza a interface | Aprovado |
| Retirada pendente | Confirmação explícita, envio real via serviço mockado na fronteira HTTP, estado pendente, participação ativa, efetivação posterior e falha | Aprovado |

## Testes focados

Arquivos executados:

- `src/routes/__tests__/consent-navigation.test.tsx`
- `src/routes/__tests__/visits-navigation.test.tsx`
- `src/visits/__tests__/VisitsContext.test.tsx`
- `src/screens/__tests__/WithdrawalRequestScreen.test.tsx`
- `src/withdrawal/__tests__/participantWithdrawalApi.test.ts`

Resultado: 5 suites aprovadas, 52 testes aprovados.

## Regressão completa

Resultado: 20 suites aprovadas, 198 testes aprovados.

## Verificações estáticas

- `npm.cmd exec -- tsc --noEmit`: aprovado.
- `npm.cmd exec -- expo lint`: aprovado.

## Defeitos e correções

Nenhum defeito real de aplicação foi encontrado.

Durante o desenvolvimento desta evidência, um novo teste de reagendamento usava texto exato demais para localizar a data vigente; o teste foi ajustado para verificar o texto composto da data sem alterar o comportamento da aplicação.

## Limitações

- Não foi instalado ou executado emulador Android.
- Não foram realizados testes visuais ou E2E em dispositivo.
- Os mocks HTTP usados nos testes de componente simulam respostas na fronteira dos serviços; não substituem nem reintroduzem adaptadores de produção.

## Arquivos de execução

- `jest.log.txt`
- `typecheck.log.txt`
- `lint.log.txt`
