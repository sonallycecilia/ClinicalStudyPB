// S4-QA-04: relatório da cobertura global de linhas do backend, ligado ao SHA testado.
//
// Uso (a partir de backend/, depois de `npm run test:coverage:all`):
//   node scripts/generate-global-coverage-report.mjs
//
// Lê os resultados que o Jest acabou de gravar em coverage/ (coverage-summary.json e
// coverage-final.json) e as regras de collectCoverageFrom da própria jest-coverage.config.cjs.
// Não roda testes e não usa números de execuções anteriores.
//
// Confere a integridade do denominador: todo arquivo de src/ que a configuração manda medir
// precisa estar no relatório do Jest, e nenhum arquivo fora dessa regra pode aparecer nele.
// Arquivo elegível ausente é falha de medição, e não exclusão implícita.
//
// Saídas: coverage/relatorio-cobertura-global.md e coverage/execucao-cobertura.json.
// Código de saída 1 quando falta resultado do Jest, quando a integridade falha ou quando
// a cobertura global de linhas fica abaixo da meta.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configFile = 'jest-coverage.config.cjs';
const config = createRequire(import.meta.url)(path.join(backendRoot, configFile));
const coverageDir = path.resolve(backendRoot, config.coverageDirectory ?? 'coverage');
const summaryFile = path.join(coverageDir, 'coverage-summary.json');
const finalFile = path.join(coverageDir, 'coverage-final.json');
const reportFile = path.join(coverageDir, 'relatorio-cobertura-global.md');
const metadataFile = path.join(coverageDir, 'execucao-cobertura.json');
const target = config.coverageThreshold?.global?.lines;

// Motivo de cada exclusão aceita. Um padrão de exclusão sem motivo aqui é tratado como falha,
// para que nenhum arquivo saia do denominador sem justificativa registrada.
const exclusionReasons = {
  '!src/**/*.spec.ts': ['Arquivos de teste', 'Testes unitários do Jest; não são código de produção.'],
  '!src/main.ts': ['Bootstrap da aplicação', 'Carrega o .env, cria a aplicação Nest, monta o Swagger e chama listen. Nenhum teste sobe esse arquivo.'],
  '!src/**/*.module.ts': ['Composição do NestJS', 'Só declaram @Module com imports, controllers, providers e exports, sem lógica.'],
  '!src/cors.config.ts': ['Configuração', 'Origens, métodos e headers de CORS lidos do ambiente, sem regra de negócio.'],
};

const moduleLabels = {
  '': 'Aplicação (raiz de src)',
  auth: 'Autenticação (auth)',
  database: 'Persistência (database)',
  studies: 'Estudos e operações clínicas (studies)',
  users: 'Usuários (users)',
  swagger: 'Modelos e validações da API (swagger)',
};

const toPosix = (file) => file.split(path.sep).join('/');
const relative = (file) => toPosix(path.relative(backendRoot, file));

// Converte os globs de collectCoverageFrom (só usam * e **) em expressão regular.
function globToRegExp(glob) {
  let source = '';
  for (let i = 0; i < glob.length; i += 1) {
    const char = glob[i];
    if (char === '*' && glob[i + 1] === '*') {
      source += glob[i + 2] === '/' ? '(?:.*/)?' : '.*';
      i += glob[i + 2] === '/' ? 2 : 1;
    } else if (char === '*') {
      source += '[^/]*';
    } else if (char === '?') {
      source += '[^/]';
    } else {
      source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${source}$`);
}

const patterns = config.collectCoverageFrom ?? [];
const includes = patterns.filter((p) => !p.startsWith('!')).map((p) => ({ p, re: globToRegExp(p) }));
const excludes = patterns.filter((p) => p.startsWith('!')).map((p) => ({ p, re: globToRegExp(p.slice(1)) }));

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [relative(full)];
  });
}

// Inventário montado a cada execução: arquivos novos entram sem mudar este script.
const sourceFiles = walk(path.join(backendRoot, 'src')).sort();
const candidates = sourceFiles.filter((file) => includes.some(({ re }) => re.test(file)));
const eligible = candidates.filter((file) => !excludes.some(({ re }) => re.test(file)));
const excludedByPattern = excludes.map(({ p, re }) => ({
  pattern: p,
  files: candidates.filter((file) => re.test(file)),
  reason: exclusionReasons[p] ?? null,
}));

// Compila o arquivo com o TypeScript do backend e confere se sobra algum código além de `export {}`.
function hasNoRuntimeCode(file) {
  const ts = createRequire(import.meta.url)('typescript');
  const output = ts.transpileModule(fs.readFileSync(path.join(backendRoot, file), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, removeComments: true },
  }).outputText;
  return output.replace(/export\s*\{\s*\};?/g, '').replace(/^\/\/#.*$/gm, '').trim() === '';
}

function git(...args) {
  try {
    return execFileSync('git', args, { cwd: backendRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return null;
  }
}

const env = process.env;
const now = new Date();
const metadata = {
  projeto: 'ClinicalStudyPB',
  release: 'Release 2',
  sprint: 'Sprint 4',
  task: 'S4-QA-04',
  geradoEmUtc: now.toISOString(),
  shaTestado: git('rev-parse', 'HEAD'),
  arvoreComAlteracoesLocais: (git('status', '--porcelain', '--', '.') ?? '') !== '',
  branch: env.GITHUB_HEAD_REF || env.GITHUB_REF_NAME || git('rev-parse', '--abbrev-ref', 'HEAD'),
  githubSha: env.GITHUB_SHA ?? null,
  shaOrigemPr: env.PR_HEAD_SHA || null,
  shaBasePr: env.PR_BASE_SHA || null,
  evento: env.GITHUB_EVENT_NAME ?? 'execução local',
  ref: env.GITHUB_REF ?? null,
  runId: env.GITHUB_RUN_ID ?? null,
  tentativa: env.GITHUB_RUN_ATTEMPT ?? null,
  repositorio: env.GITHUB_REPOSITORY ?? null,
  configuracao: `backend/${configFile}`,
  comando: 'npm run test:coverage:all',
  metaLinhas: target ?? null,
};

const problems = [];
if (typeof target !== 'number') problems.push(`coverageThreshold.global.lines não está definido em ${configFile}.`);
for (const { pattern, files, reason } of excludedByPattern) {
  if (!reason) problems.push(`Padrão de exclusão sem justificativa registrada: \`${pattern}\` (${files.length} arquivo(s)).`);
}

const missingResults = [summaryFile, finalFile].filter((file) => !fs.existsSync(file));
let result = null;

if (missingResults.length === 0) {
  const summary = JSON.parse(fs.readFileSync(summaryFile, 'utf8'));
  const final = JSON.parse(fs.readFileSync(finalFile, 'utf8'));
  const summaryFiles = Object.fromEntries(
    Object.entries(summary).filter(([key]) => key !== 'total').map(([key, value]) => [relative(key), value]),
  );
  const finalFiles = Object.fromEntries(Object.entries(final).map(([key, value]) => [relative(key), value]));

  // Integridade do denominador. O Jest omite do relatório o arquivo que não tem nenhum statement
  // (só tipos e interfaces). Um ausente só é aceito se a compilação com o TypeScript do projeto
  // provar que ele não deixa código em runtime; nesse caso entra como 0/0 na lista própria.
  // Ausente com código executável é falha de integridade.
  const absent = eligible.filter((file) => !(file in finalFiles) || !(file in summaryFiles));
  const typeOnly = [];
  for (const file of absent) {
    if (hasNoRuntimeCode(file)) typeOnly.push(file);
    else problems.push(`Arquivo elegível com código executável ausente do relatório do Jest: \`${file}\`.`);
  }
  const unexpected = [...new Set([...Object.keys(finalFiles), ...Object.keys(summaryFiles)])]
    .filter((file) => !eligible.includes(file)).sort();
  for (const file of unexpected) problems.push(`Arquivo medido que não é elegível pela configuração: \`${file}\`.`);

  // Linhas por arquivo, recalculadas do coverage-final.json do mesmo jeito que o Istanbul:
  // cada statement conta na linha em que começa; a linha está coberta se algum statement dela rodou.
  const perFile = eligible.filter((file) => file in finalFiles).map((file) => {
    const data = finalFiles[file];
    const lines = new Map();
    for (const [id, location] of Object.entries(data.statementMap ?? {})) {
      const line = location.start.line;
      lines.set(line, Math.max(lines.get(line) ?? 0, data.s?.[id] ?? 0));
    }
    const total = lines.size;
    const covered = [...lines.values()].filter((count) => count > 0).length;
    const uncovered = [...lines.entries()].filter(([, count]) => count === 0).map(([line]) => line).sort((a, b) => a - b);
    const jest = summaryFiles[file]?.lines ?? { total: null, covered: null };
    if (jest.total !== total || jest.covered !== covered) {
      problems.push(`Divergência entre coverage-summary.json (${jest.covered}/${jest.total}) e coverage-final.json (${covered}/${total}) em \`${file}\`.`);
    }
    const dir = file.split('/').length > 2 ? file.split('/')[1] : '';
    return { file, dir, total, covered, uncovered };
  });

  const covered = perFile.reduce((sum, item) => sum + item.covered, 0);
  const total = perFile.reduce((sum, item) => sum + item.total, 0);
  const jestTotal = summary.total?.lines ?? {};
  if (jestTotal.total !== total || jestTotal.covered !== covered) {
    problems.push(`Total do Jest (${jestTotal.covered}/${jestTotal.total}) difere da soma por arquivo (${covered}/${total}).`);
  }
  // Comparação sem arredondamento: covered/total >= meta/100  <=>  covered * 100 >= meta * total.
  const meetsTarget = typeof target === 'number' && total > 0 && covered * 100 >= target * total;

  const groups = new Map();
  for (const item of perFile) {
    const group = groups.get(item.dir) ?? { dir: item.dir, files: 0, total: 0, covered: 0 };
    group.files += 1;
    group.total += item.total;
    group.covered += item.covered;
    groups.set(item.dir, group);
  }

  const otherMetrics = Object.fromEntries(['statements', 'branches', 'functions'].map((key) => [key, summary.total?.[key] ?? null]));
  for (const file of typeOnly) {
    const dir = file.split('/').length > 2 ? file.split('/')[1] : '';
    perFile.push({ file, dir, total: 0, covered: 0, uncovered: [], typeOnly: true });
    const group = groups.get(dir) ?? { dir, files: 0, total: 0, covered: 0 };
    group.files += 1;
    groups.set(dir, group);
  }
  perFile.sort((a, b) => a.file.localeCompare(b.file));

  result = { covered, total, percent: total ? (covered / total) * 100 : 0, meetsTarget, perFile, groups: [...groups.values()], otherMetrics, jestPct: jestTotal.pct };
}

// ---------- Relatório Markdown ----------
const pct = (covered, total) => (total ? `${((covered / total) * 100).toFixed(2).replace('.', ',')}%` : 'sem linhas executáveis');
const code = (value) => (value ? `\`${value}\`` : 'não se aplica');
const md = [];
md.push('# Relatório de cobertura global do backend — S4-QA-04', '');
md.push('Gerado por `backend/scripts/generate-global-coverage-report.mjs` a partir dos arquivos que o Jest gravou nesta execução.', '');
md.push('## Identificação da execução', '');
md.push('| Campo | Valor |', '|---|---|');
md.push(`| Projeto | ${metadata.projeto} |`);
md.push(`| Release / Sprint / Task | ${metadata.release} / ${metadata.sprint} / ${metadata.task} |`);
md.push(`| Data e hora (UTC) | ${metadata.geradoEmUtc} |`);
md.push(`| Branch | ${code(metadata.branch)} |`);
md.push(`| Evento | ${metadata.evento} |`);
md.push(`| SHA do checkout testado (\`git rev-parse HEAD\`) | ${code(metadata.shaTestado)} |`);
md.push(`| \`GITHUB_SHA\` | ${code(metadata.githubSha)} |`);
md.push(`| SHA de origem do PR (head) | ${code(metadata.shaOrigemPr)} |`);
md.push(`| SHA da base do PR | ${code(metadata.shaBasePr)} |`);
md.push(`| \`GITHUB_REF\` | ${code(metadata.ref)} |`);
md.push(`| Execução / tentativa | ${metadata.runId ? `${metadata.runId} / ${metadata.tentativa}` : 'execução local'} |`);
md.push(`| Configuração | ${code(metadata.configuracao)} |`);
md.push(`| Comando | ${code(metadata.comando)} (testes unitários e E2E na mesma execução) |`);
md.push('');
if (metadata.shaOrigemPr && metadata.shaOrigemPr !== metadata.shaTestado) {
  md.push(`Em pull request o GitHub testa o merge do PR com a base. Por isso o SHA testado (${code(metadata.shaTestado)}) é diferente do SHA de origem do PR (${code(metadata.shaOrigemPr)}).`, '');
}
if (metadata.arvoreComAlteracoesLocais) {
  md.push('**Atenção:** havia alterações não commitadas em `backend/` durante a medição. O resultado vale para o conteúdo do disco, e não exatamente para o SHA acima.', '');
}

md.push('## Resultado global', '');
if (!result) {
  md.push(`O Jest não gerou ${missingResults.map((file) => `\`${relative(file)}\``).join(' e ')}. Os testes provavelmente falharam antes de gravar a cobertura. Não há percentual a apresentar nesta execução.`, '');
} else {
  md.push('| Métrica | Resultado |', '|---|---:|');
  md.push(`| Linhas cobertas | ${result.covered} |`);
  md.push(`| Linhas instrumentadas | ${result.total} |`);
  md.push(`| Cobertura global de linhas | ${pct(result.covered, result.total)} |`);
  md.push(`| Meta mínima | ${target}% |`);
  md.push(`| Resultado da meta | ${result.meetsTarget ? 'Aprovado' : 'Reprovado'} |`);
  md.push(`| Arquivos no denominador | ${result.perFile.length} |`);
  md.push('');
  md.push(`O percentual é calculado como linhas cobertas ÷ linhas instrumentadas, sem arredondar antes de comparar com a meta. O Jest informou ${String(result.jestPct).replace('.', ',')}% no coverage-summary.json.`, '');
  md.push('Outras métricas, só informativas (a meta desta task é a de linhas):', '');
  md.push('| Métrica | Cobertas / total | Percentual |', '|---|---:|---:|');
  for (const [name, label] of [['statements', 'Statements'], ['branches', 'Branches'], ['functions', 'Functions']]) {
    const metric = result.otherMetrics[name];
    md.push(`| ${label} | ${metric ? `${metric.covered}/${metric.total}` : '—'} | ${metric ? pct(metric.covered, metric.total) : '—'} |`);
  }
  md.push('');

  md.push('## Cobertura por módulo', '');
  md.push('| Módulo | Arquivos | Linhas cobertas | Linhas instrumentadas | Cobertura |', '|---|---:|---:|---:|---:|');
  for (const group of result.groups.sort((a, b) => a.dir.localeCompare(b.dir))) {
    md.push(`| ${moduleLabels[group.dir] ?? `${group.dir} (novo diretório)`} | ${group.files} | ${group.covered} | ${group.total} | ${pct(group.covered, group.total)} |`);
  }
  md.push('');

  const zero = result.perFile.filter((item) => item.total > 0 && item.covered === 0);
  const noCode = result.perFile.filter((item) => item.total === 0);
  const partial = result.perFile.filter((item) => item.covered < item.total && item.covered > 0)
    .sort((a, b) => a.covered / a.total - b.covered / b.total);
  md.push('## Arquivos sem cobertura', '');
  md.push(zero.length ? zero.map((item) => `- \`${item.file}\`: 0/${item.total} linhas`).join('\n') : 'Nenhum arquivo do denominador ficou com cobertura zero.');
  md.push('');
  md.push('## Arquivos com linhas descobertas', '');
  if (partial.length) {
    md.push('| Arquivo | Cobertas / total | Cobertura | Linhas descobertas |', '|---|---:|---:|---|');
    for (const item of partial) md.push(`| \`${item.file}\` | ${item.covered}/${item.total} | ${pct(item.covered, item.total)} | ${item.uncovered.join(', ')} |`);
  } else {
    md.push('Nenhum.');
  }
  md.push('');
  md.push('## Arquivos sem código executável', '');
  md.push('Arquivos elegíveis que só declaram tipos e interfaces. A compilação com o TypeScript do projeto não deixa nenhum código deles em runtime, por isso o Jest não os lista. Foram conferidos um a um por este script e contam 0/0, sem mudar o percentual.', '');
  md.push(noCode.length ? noCode.map((item) => `- \`${item.file}\``).join('\n') : 'Nenhum.');
  md.push('');
  md.push('## Todos os arquivos do denominador', '');
  md.push('| Arquivo | Cobertas / total | Cobertura |', '|---|---:|---:|');
  for (const item of result.perFile) md.push(`| \`${item.file}\` | ${item.covered}/${item.total} | ${item.typeOnly ? 'só tipos (0/0)' : pct(item.covered, item.total)} |`);
  md.push('');
}

md.push('## Regra do denominador e exclusões', '');
md.push(`Padrões de \`collectCoverageFrom\` em \`${configFile}\`: ${patterns.map((p) => `\`${p}\``).join(', ')}.`, '');
md.push(`Arquivos \`.ts\` em \`src/\`: ${sourceFiles.length}. Elegíveis para medição: ${eligible.length}.`, '');
md.push('| Padrão excluído | Arquivos afetados | Motivo | Justificativa técnica |', '|---|---:|---|---|');
for (const { pattern, files, reason } of excludedByPattern) {
  md.push(`| \`${pattern}\` | ${files.length} | ${reason?.[0] ?? '**sem justificativa**'} | ${reason?.[1] ?? '—'} |`);
}
md.push('');
md.push('<details><summary>Arquivos excluídos</summary>', '');
for (const { pattern, files } of excludedByPattern) md.push(`- \`${pattern}\`: ${files.map((file) => `\`${file}\``).join(', ') || 'nenhum'}`);
md.push('', '</details>', '');

md.push('## Integridade da medição', '');
const typeOnlyCount = result?.perFile.filter((item) => item.typeOnly).length ?? 0;
md.push(problems.length ? problems.map((line) => `- ${line}`).join('\n') : `- Todos os ${eligible.length} arquivos elegíveis estão no denominador: ${eligible.length - typeOnlyCount} vieram do relatório do Jest e ${typeOnlyCount} só declaram tipos, conferidos pela compilação. Nenhum arquivo fora da regra aparece no relatório.\n- Os totais do coverage-summary.json conferem com o recálculo feito a partir do coverage-final.json.\n- Todas as exclusões têm justificativa registrada.`);
md.push('');

let verdict;
if (!result) verdict = 'REPROVADO: o Jest não gerou os resultados de cobertura.';
else if (problems.length) verdict = 'REPROVADO: falha de integridade da medição.';
else if (!result.meetsTarget) verdict = `REPROVADO: cobertura global de linhas abaixo de ${target}%.`;
else verdict = `APROVADO: cobertura global de linhas de ${pct(result.covered, result.total)}, com meta de ${target}%.`;
md.push('## Conclusão', '', verdict, '');

fs.mkdirSync(coverageDir, { recursive: true });
fs.writeFileSync(reportFile, `${md.join('\n')}\n`);
fs.writeFileSync(metadataFile, `${JSON.stringify({
  ...metadata,
  resultado: verdict,
  linhasCobertas: result?.covered ?? null,
  linhasInstrumentadas: result?.total ?? null,
  coberturaLinhas: result ? Number(result.percent.toFixed(4)) : null,
  metaAtendida: result?.meetsTarget ?? false,
  arquivosElegiveis: eligible.length,
  modulos: result?.groups.map(({ dir, files, covered, total }) => ({ modulo: dir || '(raiz)', arquivos: files, linhasCobertas: covered, linhasInstrumentadas: total })) ?? [],
  problemas: problems,
}, null, 2)}\n`);

if (env.GITHUB_STEP_SUMMARY) fs.appendFileSync(env.GITHUB_STEP_SUMMARY, `${md.join('\n')}\n`);
console.log(verdict);
console.log(`Relatório: ${relative(reportFile)} | Metadados: ${relative(metadataFile)}`);
process.exitCode = verdict.startsWith('APROVADO') ? 0 : 1;
