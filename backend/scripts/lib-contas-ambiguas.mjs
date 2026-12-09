/** Classificação pura usada por report-contas-ambiguas.mjs (testável sem banco). */
/** Nome comparável: sem acentos, caixa ou espaços repetidos. */
export const normalizeName = (value) => (value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
export const normalizeEmail = (value) => (value ?? '').trim().toLocaleLowerCase('pt-BR');

/**
 * @param candidates linhas com candidateId, name, email, status, accountId, studyCode, studyTitle, studyStatus, participationStatus
 * @param accounts linhas com id, name, email, role, status
 */
export function classifyAccounts(candidates, accounts) {
  const accountsByEmail = new Map(accounts.map((account) => [normalizeEmail(account.email), account]));
  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const participantsByName = new Map();
  for (const account of accounts.filter((item) => item.role === 'Participante')) {
    const key = normalizeName(account.name);
    participantsByName.set(key, [...(participantsByName.get(key) ?? []), account]);
  }
  const describe = (account) => `${account.name} <${account.email}> (${account.role}, ${account.status})`;
  const where = (candidate) => `${candidate.studyCode} "${candidate.studyTitle}" (${candidate.studyStatus})`;
  const situation = (candidate) => candidate.participationStatus ? `${candidate.status}; participação ${candidate.participationStatus}` : candidate.status;

  const legacy = candidates.filter((candidate) => !candidate.accountId);
  const findings = { legadoComEmailDeConta: [], legadoComNomeDeConta: [], legadoSemCorrespondencia: [], contasHomonimas: [], vinculoComContaInvalida: [] };

  for (const candidate of legacy) {
    const byEmail = candidate.email ? accountsByEmail.get(normalizeEmail(candidate.email)) : undefined;
    const byName = participantsByName.get(normalizeName(candidate.name)) ?? [];
    const base = { candidato: candidate.name, candidateId: candidate.candidateId, estudo: where(candidate), situacao: situation(candidate) };
    if (byEmail) {
      findings.legadoComEmailDeConta.push({ ...base, conta: describe(byEmail), contaId: byEmail.id,
        decisao: byEmail.role === 'Participante' && byEmail.status === 'Ativo'
          ? 'Confirmar se é a mesma pessoa. Se for, cadastrar um novo candidato com esta conta; o legado permanece como histórico.'
          : `A conta com este e-mail é ${byEmail.role} ${byEmail.status}: não pode ser vinculada. Decidir se cria uma conta de Participante.` });
    } else if (byName.length > 0) {
      findings.legadoComNomeDeConta.push({ ...base, contas: byName.map(describe), contaIds: byName.map((item) => item.id),
        decisao: byName.length > 1
          ? `${byName.length} contas de Participante com o mesmo nome: identificar a pessoa por outro meio antes de qualquer cadastro.`
          : 'Mesmo nome de uma conta de Participante, sem e-mail para confirmar: verificar com a pessoa antes de qualquer cadastro.' });
    } else {
      findings.legadoSemCorrespondencia.push({ ...base, decisao: 'Nenhuma conta corresponde. Fica como legado (D10), salvo se o Admin criar uma conta.' });
    }
  }

  for (const [, group] of participantsByName) {
    if (group.length > 1) findings.contasHomonimas.push({ nome: group[0].name, contas: group.map(describe), contaIds: group.map((item) => item.id),
      decisao: 'No seletor do Coordenador só o e-mail diferencia estas contas: conferir se são pessoas distintas ou duplicidade.' });
  }

  for (const candidate of candidates.filter((item) => item.accountId)) {
    const account = accountsById.get(candidate.accountId);
    if (!account || account.role !== 'Participante' || account.status !== 'Ativo') {
      findings.vinculoComContaInvalida.push({ candidato: candidate.name, candidateId: candidate.candidateId, estudo: where(candidate), situacao: situation(candidate),
        conta: account ? describe(account) : '(conta inexistente)', decisao: 'A conta vinculada não é de Participante ativo: o participante não acessa o app. Reativar a conta ou decidir o encaminhamento.' });
    }
  }
  return { findings, legacy };
}
