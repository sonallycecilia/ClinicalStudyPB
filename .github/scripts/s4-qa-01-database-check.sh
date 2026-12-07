#!/usr/bin/env bash
# S4-QA-01: aplica migrations e seed com os scripts do backend e confere o resultado.
# Uso: s4-qa-01-database-check.sh <id do container postgres> <pasta de evidências>
# Requer DATABASE_URL, PGUSER_CI e PGDATABASE_CI no ambiente. Executar a partir de backend/.
set -euo pipefail

container="$1"
out="$2"
mkdir -p "$out"

psql_ci() {
  docker exec -i "$container" psql -v ON_ERROR_STOP=1 -U "$PGUSER_CI" -d "$PGDATABASE_CI" -At "$@"
}

echo "== Disponibilidade do PostgreSQL"
for attempt in $(seq 1 30); do
  if docker exec "$container" pg_isready -U "$PGUSER_CI" -d "$PGDATABASE_CI" > "$out/pg_isready.txt" 2>&1; then
    break
  fi
  if [ "$attempt" -eq 30 ]; then cat "$out/pg_isready.txt"; exit 1; fi
  sleep 2
done
cat "$out/pg_isready.txt"
psql_ci -c "SELECT version()" | tee "$out/postgres-version.txt"

echo "== Migrations (1ª execução)"
npm run db:migrate 2>&1 | tee "$out/migrate-1.log"

expected=$(find migrations -maxdepth 1 -type f -regextype posix-extended -regex '.*/[0-9]+_[A-Za-z0-9_-]+\.sql' | wc -l)
applied=$(psql_ci -c "SELECT count(*) FROM schema_migrations")
psql_ci -c "SELECT nome || ' ' || checksum FROM schema_migrations ORDER BY nome" > "$out/schema-migrations.txt"
echo "Arquivos de migration: $expected | registradas em schema_migrations: $applied" | tee "$out/migrations-resumo.txt"
if [ "$expected" -eq 0 ] || [ "$expected" != "$applied" ]; then
  echo "::error::Quantidade de migrations aplicadas difere dos arquivos existentes."
  exit 1
fi

echo "== Migrations (2ª execução, nada deve ser aplicado)"
npm run db:migrate 2>&1 | tee "$out/migrate-2.log"
if grep -q '^Aplicada:' "$out/migrate-2.log"; then
  echo "::error::A segunda execução das migrations aplicou arquivos novamente."
  exit 1
fi

echo "== Schema"
docker exec "$container" pg_dump --schema-only --no-owner --no-privileges -U "$PGUSER_CI" -d "$PGDATABASE_CI" > "$out/schema.sql"
psql_ci -c "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name" \
  | tee "$out/tabelas.txt"
for table in usuarios sessoes estudos criterios_elegibilidade visitas_previstas atividades_visita candidatos \
  avaliacoes_elegibilidade consentimentos participacoes_estudo visitas resultados_avaliacao solicitacoes_visita \
  auditoria aceites_participante schema_migrations; do
  if ! grep -qx "$table" "$out/tabelas.txt"; then
    echo "::error::Tabela esperada ausente: $table"
    exit 1
  fi
done

echo "== Seed de demonstração (1ª e 2ª execução)"
ALLOW_DEMO_SEED=true NODE_ENV=test npm run db:seed:demo 2>&1 | tee "$out/seed-1.log"
counts_1=$(psql_ci -c "SELECT (SELECT count(*) FROM usuarios) || ' ' || (SELECT count(*) FROM estudos)")
ALLOW_DEMO_SEED=true NODE_ENV=test npm run db:seed:demo 2>&1 | tee "$out/seed-2.log"
counts_2=$(psql_ci -c "SELECT (SELECT count(*) FROM usuarios) || ' ' || (SELECT count(*) FROM estudos)")

psql_ci -c "SELECT perfil || ' ' || count(*) FROM usuarios GROUP BY perfil ORDER BY perfil" | tee "$out/seed-usuarios-por-perfil.txt"
psql_ci -c "SELECT codigo || ' ' || status || ' ' || limite_participantes FROM estudos ORDER BY codigo" | tee "$out/seed-estudos.txt"
{
  echo "Contagem (usuarios estudos) após 1º seed: $counts_1"
  echo "Contagem (usuarios estudos) após 2º seed: $counts_2"
} | tee "$out/seed-resumo.txt"

for role in Administrador Pesquisador Coordenador Participante; do
  if ! grep -qx "$role 1" "$out/seed-usuarios-por-perfil.txt"; then
    echo "::error::O seed não criou exatamente uma conta $role."
    exit 1
  fi
done
for code in EST-001 EST-002 EST-003; do
  if ! grep -q "^$code " "$out/seed-estudos.txt"; then
    echo "::error::Estudo de demonstração ausente: $code"
    exit 1
  fi
done
if [ "$counts_1" != "$counts_2" ]; then
  echo "::error::A segunda execução do seed alterou a quantidade de registros."
  exit 1
fi

echo "== Proteção do seed sem ALLOW_DEMO_SEED"
if ALLOW_DEMO_SEED=false npm run db:seed:demo > "$out/seed-sem-permissao.log" 2>&1; then
  echo "::error::O seed rodou sem ALLOW_DEMO_SEED=true."
  exit 1
fi
grep -q 'ALLOW_DEMO_SEED=true' "$out/seed-sem-permissao.log"
echo "Seed recusado sem ALLOW_DEMO_SEED=true, como esperado." | tee -a "$out/seed-resumo.txt"

echo "Banco verificado."
