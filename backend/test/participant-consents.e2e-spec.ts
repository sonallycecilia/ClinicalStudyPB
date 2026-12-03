import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { jest } from '@jest/globals';
import request from 'supertest';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { databaseTestApp } from './database-test-app.js';
import { DatabaseService } from '../src/database/database.service.js';
import { UsersService } from '../src/users/users.service.js';
import { ParticipantConsentTerm } from '../src/studies/participant-consents.service.js';
import type { UserRole } from '../src/users/user.types.js';

describe('AB#4131 — aceite Mobile por conta, estudo e versão (PostgreSQL)', () => {
  let fixture: Awaited<ReturnType<typeof databaseTestApp>>;
  let db: DatabaseService;
  let ownerId: string;
  let userId: string;
  let userEmail: string;
  let token: string;
  let studyId: string;
  let candidateId: string;
  const api = () => fixture.app.getHttpServer();
  const auth = (value = token) => `Bearer ${value}`;
  const get = (id = studyId, value = token) =>
    request(api())
      .get('/me/consents')
      .query({ estudo_id: id })
      .set('Authorization', auth(value));
  const post = (
    body: object = { estudo_id: studyId, versao: '1.0' },
    value = token,
  ) =>
    request(api())
      .post('/me/consents')
      .set('Authorization', auth(value))
      .send(body);

  async function account(role: UserRole = 'Participante') {
    const user = await fixture.app.get(UsersService).create({
      name: `Conta ${role}`,
      email: `${randomUUID()}@consents.test`,
      role,
      phone: '83999990000',
      password: 'Senha123!',
    });
    const login = await request(api())
      .post('/auth/login')
      .send({ email: user.email, password: 'Senha123!' })
      .expect(201);
    return {
      id: user.id,
      token: login.body.accessToken as string,
      email: user.email,
    };
  }

  async function study() {
    const result = await db.query<{ id: string }>(
      `INSERT INTO estudos (codigo, titulo, objetivo, id_pesquisador, data_inicio, data_fim, limite_participantes)
       VALUES ($1, 'Estudo fictício de aceite', 'Objetivo fictício', $2, '2020-01-01', '2099-12-31', 20)
       RETURNING id_estudo::text AS id`,
      [randomUUID().slice(0, 20), ownerId],
    );
    return result.rows[0]!.id;
  }

  async function link(idStudy: string, idUser: string | null, included = true) {
    const candidate = await db.query<{ id: string }>(
      `INSERT INTO candidatos (id_estudo, id_usuario, nome, email, status_recrutamento)
       VALUES ($1, $2, 'Conta Participante', $3, $4) RETURNING id_candidato::text AS id`,
      [
        idStudy,
        idUser,
        'shared@consents.test',
        included ? 'Incluído' : 'Elegível',
      ],
    );
    const id = candidate.rows[0]!.id;
    if (included)
      await db.query(
        'INSERT INTO participacoes_estudo (id_candidato) VALUES ($1)',
        [id],
      );
    return id;
  }

  beforeAll(async () => {
    fixture = await databaseTestApp();
    db = fixture.app.get(DatabaseService);
    const owner = await account('Pesquisador');
    ownerId = owner.id;
    const participant = await account();
    userId = participant.id;
    userEmail = participant.email;
    token = participant.token;
  });
  beforeEach(async () => {
    studyId = await study();
    candidateId = await link(studyId, userId);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => {
    await fixture?.app.close();
    await fixture?.cleanup();
  });

  it('C01 consulta o texto PO 1.0 pendente, sem registrar aceite ou alterar a inclusão ao adiar', async () => {
    const before = await db.query(
      'SELECT * FROM participacoes_estudo WHERE id_candidato = $1',
      [candidateId],
    );
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await get().expect(200);
      expect(response.body).toMatchObject({
        estudo_id: studyId,
        estudo_nome: 'Estudo fictício de aceite',
        versao: '1.0',
        estado: 'pendente',
      });
      expect(response.body.texto).toBe(
        fixture.app
          .get(ParticipantConsentTerm)
          .current('Estudo fictício de aceite').texto,
      );
      expect(response.body.texto).toContain('Ao selecionar “Li e aceito”');
      expect(response.body).not.toHaveProperty('aceito_em');
    }
    expect(
      (
        await db.query(
          'SELECT * FROM aceites_participante WHERE id_estudo = $1',
          [studyId],
        )
      ).rows,
    ).toEqual([]);
    expect(
      (
        await db.query(
          'SELECT * FROM participacoes_estudo WHERE id_candidato = $1',
          [candidateId],
        )
      ).rows,
    ).toEqual(before.rows);
  });

  it('C02 primeiro aceite 201, consulta 200 e reenvio 200 mantêm registro e instante após reiniciar a API', async () => {
    const before = (
      await db.query<{ instant: Date }>('SELECT clock_timestamp() AS instant')
    ).rows[0]!.instant;
    const saved = await post().expect(201);
    expect(saved.body).toEqual({
      estudo_id: studyId,
      versao: '1.0',
      estado: 'aceito',
      aceito_em: expect.any(String),
    });
    const after = (
      await db.query<{ instant: Date }>('SELECT clock_timestamp() AS instant')
    ).rows[0]!.instant;
    expect(Date.parse(saved.body.aceito_em)).toBeGreaterThanOrEqual(
      before.getTime(),
    );
    expect(Date.parse(saved.body.aceito_em)).toBeLessThanOrEqual(
      after.getTime(),
    );
    const stored = await db.query(
      'SELECT * FROM aceites_participante WHERE id_estudo = $1',
      [studyId],
    );
    await fixture.app.close();
    fixture.app = await fixture.open();
    db = fixture.app.get(DatabaseService);
    const login = await request(api())
      .post('/auth/login')
      .send({ email: userEmail, password: 'Senha123!' })
      .expect(201);
    token = login.body.accessToken as string;
    await get()
      .expect(200)
      .expect(({ body }) => expect(body).toMatchObject(saved.body));
    await post()
      .expect(200)
      .expect(({ body }) => expect(body).toEqual(saved.body));
    expect(
      (
        await db.query(
          'SELECT * FROM aceites_participante WHERE id_estudo = $1',
          [studyId],
        )
      ).rows,
    ).toEqual(stored.rows);
  });

  it('C03 dez envios simultâneos produzem um 201, nove 200 e um único registro e instante', async () => {
    const responses = await Promise.all(
      Array.from({ length: 10 }, () => post()),
    );
    expect(
      responses.filter((response) => response.status === 201),
    ).toHaveLength(1);
    expect(
      responses.filter((response) => response.status === 200),
    ).toHaveLength(9);
    expect(
      responses.every(
        (response) =>
          JSON.stringify(response.body) === JSON.stringify(responses[0]!.body),
      ),
    ).toBe(true);
    expect(
      (
        await db.query(
          'SELECT * FROM aceites_participante WHERE id_estudo = $1',
          [studyId],
        )
      ).rows,
    ).toHaveLength(1);
  });

  it('C04 isola contas diferentes incluídas no mesmo estudo', async () => {
    const other = await account();
    await link(studyId, other.id);
    await post().expect(201);
    await get(studyId, other.token)
      .expect(200)
      .expect(({ body }) => expect(body.estado).toBe('pendente'));
    await post({ estudo_id: studyId, versao: '1.0' }, other.token).expect(201);
    expect(
      (
        await db.query(
          'SELECT DISTINCT id_usuario FROM aceites_participante WHERE id_estudo = $1',
          [studyId],
        )
      ).rows,
    ).toHaveLength(2);
  });

  it('C05 D01 isola dois estudos da mesma conta', async () => {
    const otherStudy = await study();
    await link(otherStudy, userId);
    await post().expect(201);
    await get(otherStudy)
      .expect(200)
      .expect(({ body }) => expect(body.estado).toBe('pendente'));
    await post({ estudo_id: otherStudy, versao: '1.0' }).expect(201);
    await get()
      .expect(200)
      .expect(({ body }) => expect(body.estado).toBe('aceito'));
  });

  it('C06 aceite antigo permanece histórico e não libera versão vigente; conflito permite nova leitura', async () => {
    await db.query(
      `INSERT INTO aceites_participante (id_usuario, id_estudo, versao_termo, aceito_em)
      VALUES ($1, $2, '0.9', '2026-11-01T12:00:00Z')`,
      [userId, studyId],
    );
    await get()
      .expect(200)
      .expect(({ body }) => expect(body.estado).toBe('pendente'));
    const saved = await post().expect(201);
    const term = fixture.app.get(ParticipantConsentTerm);
    jest
      .spyOn(term, 'current')
      .mockReturnValue({
        versao: '2.0',
        texto: 'Texto fictício da nova versão apenas para teste.',
      });
    await get()
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({ versao: '2.0', estado: 'pendente' }),
      );
    await post()
      .expect(409)
      .expect(({ body }) =>
        expect(body).toMatchObject({ estudo_id: studyId, ...term.current('') }),
      );
    await post({ estudo_id: studyId, versao: '2.0' }).expect(201);
    const stored = await db.query(
      'SELECT versao_termo, aceito_em FROM aceites_participante WHERE id_estudo = $1 ORDER BY versao_termo',
      [studyId],
    );
    expect(stored.rows.map((row) => row.versao_termo)).toEqual([
      '0.9',
      '1.0',
      '2.0',
    ]);
    expect(stored.rows[1]!.aceito_em.toISOString()).toBe(saved.body.aceito_em);
  });

  it('C07 rejeita estudo inexistente, de outra conta e candidato ainda não incluído com 403', async () => {
    const other = await account();
    const foreignStudy = await study();
    await link(foreignStudy, other.id);
    const notIncluded = await study();
    await link(notIncluded, userId, false);
    for (const id of [randomUUID(), foreignStudy, notIncluded]) {
      await get(id).expect(403);
      await post({ estudo_id: id, versao: '1.0' }).expect(403);
    }
  });

  it('C08 D10 nunca associa legado sem conta por nome/e-mail e preserva seus registros', async () => {
    const legacyStudy = await study();
    const legacyId = await link(legacyStudy, null);
    const before = await db.query(
      'SELECT * FROM candidatos WHERE id_candidato = $1',
      [legacyId],
    );
    await get(legacyStudy).expect(403);
    await post({ estudo_id: legacyStudy, versao: '1.0' }).expect(403);
    expect(
      (
        await db.query('SELECT * FROM candidatos WHERE id_candidato = $1', [
          legacyId,
        ])
      ).rows,
    ).toEqual(before.rows);
    expect(
      (
        await db.query(
          'SELECT * FROM participacoes_estudo WHERE id_candidato = $1',
          [legacyId],
        )
      ).rows,
    ).toHaveLength(1);
  });

  it('C09 bloqueia todos os demais perfis mesmo se houver inclusão vinculada', async () => {
    for (const role of [
      'Administrador',
      'Pesquisador',
      'Coordenador',
    ] as const) {
      const other = await account(role);
      await link(studyId, other.id);
      await get(studyId, other.token).expect(403);
      await post({ estudo_id: studyId, versao: '1.0' }, other.token).expect(
        403,
      );
    }
  });

  it('C10 exige sessão válida e ativa em ambas as rotas', async () => {
    const inactive = await account();
    await db.query(
      `UPDATE usuarios SET status = 'Inativo' WHERE id_usuario = $1`,
      [inactive.id],
    );
    const expired = await account();
    await db.query(
      "UPDATE sessoes SET expira_em = now() - interval '1 minute' WHERE id_usuario = $1",
      [expired.id],
    );
    for (const value of ['', 'invalid', inactive.token, expired.token]) {
      await get(studyId, value).expect(401);
      await post({ estudo_id: studyId, versao: '1.0' }, value).expect(401);
    }
  });

  it('C11 rejeita versão ausente/inválida e identidade/horário enviados pelo cliente, sem gravar', async () => {
    for (const body of [
      { estudo_id: studyId },
      { estudo_id: studyId, versao: null },
      { estudo_id: studyId, versao: '' },
      { estudo_id: studyId, versao: '   ' },
      { estudo_id: studyId, versao: 1 },
      { estudo_id: studyId, versao: 'x'.repeat(51) },
      { estudo_id: 'invalid', versao: '1.0' },
      { versao: '1.0' },
      { estudo_id: studyId, versao: '1.0', id_usuario: ownerId },
      { estudo_id: studyId, versao: '1.0', aceito_em: '2020-01-01T00:00:00Z' },
    ])
      await post(body).expect(422);
    await post({ estudo_id: studyId, versao: '0.9' }).expect(409);
    await request(api())
      .get('/me/consents')
      .set('Authorization', auth())
      .expect(400);
    await request(api())
      .get('/me/consents')
      .query({ estudo_id: 'invalid' })
      .set('Authorization', auth())
      .expect(400);
    await request(api())
      .get('/me/consents')
      .query({ estudo_id: studyId, id_usuario: ownerId })
      .set('Authorization', auth())
      .expect(400);
    expect(
      (
        await db.query(
          'SELECT * FROM aceites_participante WHERE id_estudo = $1',
          [studyId],
        )
      ).rows,
    ).toEqual([]);
  });

  it('C12 migration preserva dados existentes RF10/RF11 e não converte RF10 em aceite Mobile', async () => {
    await db.query(
      `INSERT INTO consentimentos (id_candidato, status, versao_termo, id_registrado_por)
      VALUES ($1, 'Registrado', 'RF10-v1', $2)`,
      [candidateId, ownerId],
    );
    const tables = [
      'consentimentos',
      'participacoes_estudo',
      'candidatos',
      'estudos',
    ];
    const snapshot = async () =>
      Promise.all(
        tables.map(
          async (table) =>
            (await db.query(`SELECT * FROM ${table} ORDER BY 1`)).rows,
        ),
      );
    const before = await snapshot();
    const migration = await readFile(
      new URL('../migrations/018_aceites_participante.sql', import.meta.url),
      'utf8',
    );
    // Simula a atualização de uma base que já possui RF10 e RF11.
    await db.transaction(async (client) => {
      await client.query('DROP TABLE aceites_participante');
      await client.query(migration);
    });
    expect(await snapshot()).toEqual(before);
    await get()
      .expect(200)
      .expect(({ body }) => expect(body.estado).toBe('pendente'));
    await post().expect(201);
    expect(await snapshot()).toEqual(before);
    await post().expect(200);
    expect(await snapshot()).toEqual(before);
    await expect(
      db.query(
        `INSERT INTO aceites_participante (id_usuario, id_estudo, versao_termo) VALUES ($1, $2, '1.0')`,
        [userId, studyId],
      ),
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('C13 expõe os contratos HTTP, Bearer e modelos no Swagger', () => {
    const document = SwaggerModule.createDocument(
      fixture.app,
      new DocumentBuilder().addBearerAuth(undefined, 'bearer').build(),
    );
    const path = document.paths['/me/consents']!;
    expect(Object.keys(path.get!.responses)).toEqual(
      expect.arrayContaining(['200', '400', '401', '403']),
    );
    expect(Object.keys(path.post!.responses)).toEqual(
      expect.arrayContaining(['200', '201', '401', '403', '409', '422']),
    );
    expect(path.post!.security).toEqual([{ bearer: [] }]);
    expect(
      document.components!.schemas!.AcceptParticipantConsentRequestDto,
    ).toMatchObject({ required: ['estudo_id', 'versao'] });
  });
});
