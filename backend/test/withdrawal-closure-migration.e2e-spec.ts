import { randomUUID } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import pg from 'pg';

// DV-04: a migration 027 encerra somente pedidos RF20 presos cuja retirada direta
// (RF16) é comprovada pela auditoria da API. Os demais ficam para conciliação.
describe('Migration 027 — pedidos de retirada presos após RF16', () => {
  let client: pg.Client | undefined;
  let schema: string | undefined;
  const notices: string[] = [];
  const directory = new URL('../migrations/', import.meta.url);
  const id = (suffix: number) =>
    `00000000-0000-4000-8000-${String(suffix).padStart(12, '0')}`;
  const actor = id(1);

  async function apply(filter: (name: string) => boolean) {
    const files = (await readdir(directory))
      .filter((name) => name.endsWith('.sql') && filter(name))
      .sort();
    for (const file of files) {
      await client!.query(await readFile(new URL(file, directory), 'utf8'));
    }
  }

  async function participation(
    suffix: number,
    status: 'Ativo' | 'Retirado' | 'Concluído',
    withdrawnAt: string | null,
  ) {
    await client!.query(
      `INSERT INTO candidatos (id_candidato, id_estudo, nome, status_recrutamento)
       VALUES ($1, $2, $3, 'Incluído')`,
      [id(suffix), id(2), `Candidato ${suffix}`],
    );
    await client!.query(
      `INSERT INTO participacoes_estudo
         (id_participacao, id_candidato, data_inclusao, status, data_retirada)
       VALUES ($1, $2, '2026-11-01', $3, $4)`,
      [id(suffix + 100), id(suffix), status, withdrawnAt],
    );
    return id(suffix + 100);
  }

  async function withdrawalRequest(
    suffix: number,
    participationId: string,
    processedAt: string | null = null,
  ) {
    await client!.query(
      `INSERT INTO solicitacoes_retirada
         (id_solicitacao, id_participacao, motivo, solicitada_em, processada_em)
       VALUES ($1, $2, NULL, '2026-12-02T13:00:00Z', $3)`,
      [id(suffix), participationId, processedAt],
    );
    return id(suffix);
  }

  async function audit(
    entity: string,
    entityId: string,
    action: string,
    at: string,
    details: string,
    actorId: string | null = actor,
  ) {
    await client!.query(
      `INSERT INTO auditoria (id_usuario, acao, entidade, entidade_id, data_hora, detalhes)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [actorId, action, entity, entityId, at, details],
    );
  }
  const withdrawn = '{"estado_anterior":"Ativo","estado_novo":"Retirado"}';

  beforeAll(async () => {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error(
        'O teste da migration 027 exige DATABASE_URL de um banco PostgreSQL de testes.',
      );
    }
    schema = `test_withdrawal_closure_${randomUUID().replaceAll('-', '')}`;
    client = new pg.Client({ connectionString });
    client.on('notice', (notice) => notices.push(notice.message ?? ''));
    await client.connect();
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET search_path TO "${schema}"`);
    await apply((name) => name < '027_');

    await client.query(
      `INSERT INTO usuarios (id_usuario, nome, email, senha_hash, senha_salt, perfil)
       VALUES ($1, 'Pesquisadora Teste', 'migracao-027@example.test', 'h', 's', 'Pesquisador')`,
      [actor],
    );
    await client.query(
      `INSERT INTO estudos (id_estudo, codigo, titulo, objetivo, id_pesquisador,
                            data_inicio, data_fim, limite_participantes)
       VALUES ($1, 'EST-027', 'Estudo 027', 'Objetivo fictício', $2,
               '2026-01-01', '2027-12-31', 10)`,
      [id(2), actor],
    );
  });

  afterAll(async () => {
    try {
      if (client && schema) await client.query(`DROP SCHEMA "${schema}" CASCADE`);
    } finally {
      await client?.end();
    }
  });

  it('encerra só os pedidos com retirada direta comprovada e mantém os ambíguos', async () => {
    // Comprovável: RF16 auditado pela API depois do pedido.
    const audited = await participation(10, 'Retirado', '2026-12-04');
    const auditedRequest = await withdrawalRequest(20, audited);
    await audit('participacoes_estudo', audited, 'ALTERAR_SITUACAO', '2026-12-04T15:30:00Z', withdrawn);
    // Comprovável: transação RF16 iniciada antes do commit do pedido concorrente.
    const racing = await participation(11, 'Retirado', '2026-12-02');
    const racingRequest = await withdrawalRequest(21, racing);
    await audit('participacoes_estudo', racing, 'ALTERAR_SITUACAO', '2026-12-02T12:59:59Z', withdrawn);

    // Ambíguos: mantidos como Pendente.
    const noAudit = await withdrawalRequest(22, await participation(12, 'Retirado', '2026-12-01'));
    const noActorParticipation = await participation(13, 'Retirado', '2026-12-04');
    const noActor = await withdrawalRequest(23, noActorParticipation);
    await audit('participacoes_estudo', noActorParticipation, 'ALTERAR_SITUACAO', '2026-12-04T15:30:00Z', withdrawn, null);
    const freeTextParticipation = await participation(14, 'Retirado', '2026-12-04');
    const freeText = await withdrawalRequest(24, freeTextParticipation);
    await audit('participacoes_estudo', freeTextParticipation, 'ALTERAR_SITUACAO', '2026-12-04T15:30:00Z', 'retirado manualmente');
    const effectedParticipation = await participation(15, 'Retirado', '2026-12-04');
    const effected = await withdrawalRequest(25, effectedParticipation);
    await audit('participacoes_estudo', effectedParticipation, 'ALTERAR_SITUACAO', '2026-12-04T15:30:00Z', withdrawn);
    await audit('solicitacoes_retirada', effected, 'EFETIVAR_RETIRADA', '2026-12-04T15:30:00Z', '{"estado_novo":"Efetivada"}');
    const concluded = await withdrawalRequest(26, await participation(16, 'Concluído', null));

    // Fora do escopo: pendente ativo e pedido já efetivado.
    const active = await withdrawalRequest(27, await participation(17, 'Ativo', null));
    const completed = await withdrawalRequest(
      28,
      await participation(18, 'Retirado', '2026-12-03'),
      '2026-12-03T14:00:00Z',
    );

    await apply((name) => name.startsWith('027_'));

    const { rows } = await client!.query<{
      requestId: string;
      requestStatus: string;
      completedAt: Date | null;
    }>(
      `SELECT "requestId"::text, "requestStatus", "completedAt"
       FROM pedidos_retirada_api ORDER BY "requestId"`,
    );
    const byId = Object.fromEntries(rows.map((row) => [row.requestId, row]));
    expect(byId[auditedRequest]).toMatchObject({
      requestStatus: 'Encerrada por retirada direta',
      completedAt: new Date('2026-12-04T15:30:00Z'),
    });
    expect(byId[racingRequest]).toMatchObject({
      requestStatus: 'Encerrada por retirada direta',
      completedAt: new Date('2026-12-02T13:00:00Z'),
    });
    for (const pending of [noAudit, noActor, freeText, effected, concluded, active]) {
      expect(byId[pending]).toMatchObject({ requestStatus: 'Pendente', completedAt: null });
    }
    expect(byId[completed]).toMatchObject({
      requestStatus: 'Efetivada',
      completedAt: new Date('2026-12-03T14:00:00Z'),
    });

    // Os ambíguos são registrados para conciliação; o pendente ativo não.
    const notice = notices.find((message) => message.startsWith('DV-04:'));
    expect(notice).toBeDefined();
    for (const pending of [noAudit, noActor, freeText, effected, concluded]) {
      expect(notice).toContain(pending);
    }
    expect(notice).not.toContain(active);

    // A migration não grava eventos: não há ator de auditoria na sessão.
    const { rows: requestAudit } = await client!.query(
      `SELECT 1 FROM auditoria
       WHERE entidade = 'solicitacoes_retirada' AND acao <> 'EFETIVAR_RETIRADA'`,
    );
    expect(requestAudit).toHaveLength(0);

    await expect(
      client!.query(
        `UPDATE solicitacoes_retirada SET encerrada_por_retirada_direta = true
         WHERE id_solicitacao = $1`,
        [active],
      ),
    ).rejects.toThrow(/solicitacoes_retirada_encerramento_coerente/);
  });
});
