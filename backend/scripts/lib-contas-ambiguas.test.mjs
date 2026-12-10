// Executar em backend/: node --test scripts/lib-contas-ambiguas.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyAccounts, normalizeName } from './lib-contas-ambiguas.mjs';

const study = { studyCode: 'EST-001', studyTitle: 'Sono', studyStatus: 'recrutamento' };
const candidate = (overrides) => ({ ...study, candidateId: 'c', name: 'X', email: null, status: 'Novo', accountId: null, participationStatus: null, ...overrides });
const account = (overrides) => ({ id: 'u', name: 'X', email: 'x@example.test', role: 'Participante', status: 'Ativo', ...overrides });

test('compara nomes sem acentos, caixa e espaços extras', () => {
  assert.equal(normalizeName('  João   da SILVA '), normalizeName('joao da silva'));
});

test('legado com e-mail de conta ativa de Participante pede confirmação da pessoa', () => {
  const { findings } = classifyAccounts(
    [candidate({ candidateId: 'c1', name: 'Ana', email: 'ANA@example.test ' })],
    [account({ id: 'u1', name: 'Ana Souza', email: 'ana@example.test' })],
  );
  assert.equal(findings.legadoComEmailDeConta.length, 1);
  assert.equal(findings.legadoComEmailDeConta[0].contaId, 'u1');
  assert.match(findings.legadoComEmailDeConta[0].decisao, /Confirmar se é a mesma pessoa/);
  assert.equal(findings.legadoSemCorrespondencia.length, 0);
});

test('legado com e-mail de conta de outro perfil ou inativa não pode ser vinculado', () => {
  const { findings } = classifyAccounts(
    [candidate({ email: 'p@example.test' }), candidate({ candidateId: 'c2', email: 'i@example.test' })],
    [account({ id: 'u1', email: 'p@example.test', role: 'Pesquisador' }), account({ id: 'u2', email: 'i@example.test', status: 'Inativo' })],
  );
  assert.deepEqual(findings.legadoComEmailDeConta.map((item) => item.decisao.includes('não pode ser vinculada')), [true, true]);
});

test('legado sem e-mail com nome igual a uma ou mais contas de Participante', () => {
  const { findings } = classifyAccounts(
    [candidate({ candidateId: 'c1', name: 'Lúcia Lima' }), candidate({ candidateId: 'c2', name: 'Rui Alves' })],
    [account({ id: 'u1', name: 'lucia lima', email: 'l1@example.test' }),
      account({ id: 'u2', name: 'Rui Alves', email: 'r1@example.test' }), account({ id: 'u3', name: 'Rui  Alves', email: 'r2@example.test' }),
      account({ id: 'u4', name: 'Rui Alves', email: 'r3@example.test', role: 'Coordenador' })],
  );
  const byCandidate = Object.fromEntries(findings.legadoComNomeDeConta.map((item) => [item.candidateId, item]));
  assert.deepEqual(byCandidate.c1.contaIds, ['u1']);
  // Contas de outro perfil não entram na comparação por nome.
  assert.deepEqual(byCandidate.c2.contaIds, ['u2', 'u3']);
  assert.match(byCandidate.c2.decisao, /2 contas de Participante/);
});

test('aponta homônimos entre contas de Participante e vínculos com conta inválida', () => {
  const { findings } = classifyAccounts(
    [candidate({ candidateId: 'c1', accountId: 'u9' }), candidate({ candidateId: 'c2', accountId: 'u3' }), candidate({ candidateId: 'c3', accountId: 'u1' })],
    [account({ id: 'u1', name: 'Bia', email: 'b1@example.test' }), account({ id: 'u2', name: 'BIA', email: 'b2@example.test' }),
      account({ id: 'u3', name: 'Caio', email: 'c@example.test', status: 'Inativo' })],
  );
  assert.equal(findings.contasHomonimas.length, 1);
  assert.deepEqual(findings.contasHomonimas[0].contaIds, ['u1', 'u2']);
  assert.deepEqual(findings.vinculoComContaInvalida.map((item) => item.candidateId), ['c1', 'c2']);
});

test('legado sem correspondência fica apenas como informativo', () => {
  const { findings, legacy } = classifyAccounts([candidate({ name: 'Zeca' })], [account({ name: 'Outro' })]);
  assert.equal(legacy.length, 1);
  assert.equal(findings.legadoSemCorrespondencia.length, 1);
  assert.equal(findings.legadoComEmailDeConta.length + findings.legadoComNomeDeConta.length, 0);
});
