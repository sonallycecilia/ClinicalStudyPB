/**
 * Relatório SOMENTE LEITURA de contas e candidatos ambíguos para decisão do Administrador (S4-W1-01).
 *
 * D10: candidatos legados (sem id_usuario) ficam como estão; a equipe NÃO associa contas por nome ou e-mail.
 * Este relatório apenas aponta os casos em que o Administrador precisa decidir o que fazer
 * (ex.: cadastrar o candidato de novo com a conta certa, corrigir ou inativar contas).
 * Nada é gravado: a consulta roda em uma transação READ ONLY.
 *
 * Uso (em backend/):
 *   npm run report:contas-ambiguas
 *   npm run report:contas-ambiguas -- --json relatorio.json
 */
import { existsSync, writeFileSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import pg from 'pg';
import { classifyAccounts } from './lib-contas-ambiguas.mjs';

if (existsSync('.env')) loadEnvFile('.env');
if (!process.env.DATABASE_URL) throw new Error('Configure DATABASE_URL antes de gerar o relatório.');
const jsonIndex = process.argv.indexOf('--json');
const jsonFile = jsonIndex >= 0 ? process.argv[jsonIndex + 1] : null;

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
let candidates;
let accounts;
try {
  await client.connect();
  await client.query('BEGIN READ ONLY');
  ({ rows: candidates } = await client.query(
    `SELECT c.id_candidato::text AS "candidateId", c.nome AS name, c.email, c.status_recrutamento AS status,
            c.id_usuario::text AS "accountId", e.codigo AS "studyCode", e.titulo AS "studyTitle", e.status AS "studyStatus",
            p.status AS "participationStatus"
     FROM candidatos c
     JOIN estudos e ON e.id_estudo = c.id_estudo
     LEFT JOIN participacoes_estudo p ON p.id_candidato = c.id_candidato
     ORDER BY e.codigo, c.nome`,
  ));
  ({ rows: accounts } = await client.query(
    `SELECT id_usuario::text AS id, nome AS name, email, perfil AS role, status FROM usuarios ORDER BY nome`,
  ));
  await client.query('COMMIT');
} finally {
  await client.end();
}

const { findings, legacy } = classifyAccounts(candidates, accounts);

const sections = [
  ['legadoComEmailDeConta', 'Legados com e-mail igual ao de uma conta'],
  ['legadoComNomeDeConta', 'Legados sem e-mail correspondente, com nome igual ao de conta de Participante'],
  ['contasHomonimas', 'Contas de Participante homônimas'],
  ['vinculoComContaInvalida', 'Candidatos vinculados a conta inativa ou de outro perfil'],
  ['legadoSemCorrespondencia', 'Legados sem nenhuma conta correspondente (apenas informativo)'],
];
console.log(`Relatório de contas ambíguas — ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}`);
console.log(`Candidatos: ${candidates.length} (legados sem conta: ${legacy.length}). Contas: ${accounts.length}.`);
for (const [key, title] of sections) {
  const items = findings[key];
  console.log(`\n## ${title}: ${items.length}`);
  for (const item of items) {
    const { decisao, candidateId, contaId, contaIds, ...shown } = item;
    console.log(`- ${Object.values(shown).map((value) => Array.isArray(value) ? value.join(' | ') : value).join(' · ')}`);
    console.log(`  Decisão do Admin: ${decisao}`);
  }
}
const pending = findings.legadoComEmailDeConta.length + findings.legadoComNomeDeConta.length + findings.contasHomonimas.length + findings.vinculoComContaInvalida.length;
console.log(`\nCasos que pedem decisão do Admin: ${pending}. Nenhum dado foi alterado.`);
if (jsonFile) {
  writeFileSync(jsonFile, `${JSON.stringify({ generatedAt: new Date().toISOString(), totals: { candidates: candidates.length, legacy: legacy.length, accounts: accounts.length, pending }, findings }, null, 2)}\n`);
  console.log(`JSON gravado em ${jsonFile}`);
}
