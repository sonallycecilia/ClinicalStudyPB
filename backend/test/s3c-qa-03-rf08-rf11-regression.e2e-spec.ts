import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { databaseTestApp } from './database-test-app.js';
import { DatabaseService } from '../src/database/database.service.js';
import { UsersService } from '../src/users/users.service.js';
import type { PublicUser, UserRole } from '../src/users/user.types.js';

// S3C-QA-03 (Release 2, Sprint 4): regressão RF08–RF11 com a jornada real da conta.
// Só o Administrador inicial é criado pelo service. As demais contas passam por POST /users,
// e a lotação do cenário 04 é real (limite 1 ocupado por uma inclusão feita pela API).
describe('S3C-QA-03 — regressão RF08–RF11 com jornada real da conta e integridade no PostgreSQL', () => {
  let fixture: Awaited<ReturnType<typeof databaseTestApp>>;
  const password = 'Senha123!';
  const tokens = {} as Record<Exclude<UserRole, 'Participante'>, string>;
  let coordinator: PublicUser;
  const api = () => fixture.app.getHttpServer();
  const db = () => fixture.app.get(DatabaseService);
  const bearer = (token: string) => `Bearer ${token}`;
  const termVersion = 'termo-simulado-s3c-qa-03-v1';

  async function login(email: string) {
    const response = await request(api()).post('/auth/login').send({ email, password }).expect(201);
    return response.body.accessToken as string;
  }

  // Etapa 01: o Administrador cria a conta pela API e a conta nasce ativa.
  async function adminCreatesAccount(role: UserRole, label: string): Promise<PublicUser> {
    const email = `${label}-${randomUUID()}@s3c-qa-03.test`;
    const created = await request(api()).post('/users').set('Authorization', bearer(tokens.Administrador))
      .send({ name: `Conta ${label}`, email, phone: '83999990000', password, role }).expect(201);
    expect(created.body).toMatchObject({ id: expect.any(String), email, role, status: 'Ativo' });
    await request(api()).get(`/users/${created.body.id}`).set('Authorization', bearer(tokens.Administrador)).expect(200)
      .expect(({ body }) => expect(body).toMatchObject({ id: created.body.id, role, status: 'Ativo' }));
    const stored = await db().query('SELECT perfil, status FROM usuarios WHERE id_usuario = $1', [created.body.id]);
    expect(stored.rows).toEqual([{ perfil: role, status: 'Ativo' }]);
    return created.body as PublicUser;
  }

  // Etapa 02: o Coordenador encontra a conta pelo mesmo UUID, com nome e e-mail.
  async function coordinatorSelects(account: PublicUser) {
    const eligible = await request(api()).get('/users/eligible-participants').set('Authorization', bearer(tokens.Coordenador)).expect(200);
    const selected = (eligible.body as Array<{ id: string; name: string; email: string }>).find(({ id }) => id === account.id);
    expect(selected).toEqual({ id: account.id, name: account.name, email: account.email });
    return selected!.id;
  }

  // Etapa 03: estudo do Pesquisador com capacidade controlada, um critério de cada tipo e fase recrutamento.
  async function prepareStudy(participantLimit: number) {
    const study = await request(api()).post('/studies').set('Authorization', bearer(tokens.Pesquisador)).send({
      title: `Estudo S3C-QA-03 limite ${participantLimit}`, objective: 'Regressão RF08–RF11 da Sprint 4',
      startDate: '2099-01-01', endDate: '2099-12-31', participantLimit, participantsLinked: 0,
    }).expect(201);
    const studyId = study.body.id as string;
    await request(api()).put(`/studies/${studyId}/coordinators/${coordinator.id}`)
      .set('Authorization', bearer(tokens.Administrador)).expect(200);
    const criteria = {} as Record<'Inclusão' | 'Exclusão', string>;
    for (const type of ['Inclusão', 'Exclusão'] as const) {
      const criterion = await request(api()).post(`/studies/${studyId}/criteria`).set('Authorization', bearer(tokens.Pesquisador))
        .send({ type, description: `Critério de ${type} S3C-QA-03` }).expect(201);
      criteria[type] = criterion.body.id;
    }
    await request(api()).patch(`/studies/${studyId}/status`).set('Authorization', bearer(tokens.Pesquisador))
      .send({ status: 'recrutamento' }).expect(200);
    await request(api()).get(`/studies/${studyId}/criteria`).set('Authorization', bearer(tokens.Coordenador)).expect(200)
      .expect(({ body }) => expect(body.map((item: { id: string }) => item.id).sort()).toEqual(Object.values(criteria).sort()));
    return { studyId, criteria };
  }

  // Etapa 04: cadastro com o UUID selecionado e conferência do vínculo na API e no banco.
  async function registerCandidate(studyId: string, accountId: string, name: string) {
    const created = await request(api()).post(`/studies/${studyId}/candidates`).set('Authorization', bearer(tokens.Coordenador))
      .send({ id_usuario: accountId, name }).expect(201);
    expect(created.body).toMatchObject({ studyId, id_usuario: accountId, name, status: 'Em avaliação' });
    await request(api()).get(`/studies/${studyId}/candidates`).set('Authorization', bearer(tokens.Coordenador)).expect(200)
      .expect(({ body }) => expect(body).toContainEqual(created.body));
    const stored = await db().query('SELECT id_estudo::text AS study, id_usuario::text AS account FROM candidatos WHERE id_candidato = $1', [created.body.id]);
    expect(stored.rows).toEqual([{ study: studyId, account: accountId }]);
    return created.body.id as string;
  }

  // Etapa 05: todos os critérios ativos respondidos, inclusão Atende e exclusão Não atende.
  async function evaluateEligible(studyId: string, candidateId: string, criteria: Record<'Inclusão' | 'Exclusão', string>) {
    const path = `/studies/${studyId}/candidates/${candidateId}/eligibility-assessments`;
    const saved = await request(api()).post(path).set('Authorization', bearer(tokens.Coordenador)).send({ evaluations: [
      { criterionId: criteria['Inclusão'], result: 'Atende' }, { criterionId: criteria['Exclusão'], result: 'Não atende' },
    ] }).expect(201);
    expect(saved.body.status).toBe('Elegível');
    expect(saved.body.evaluations).toHaveLength(2);
    await request(api()).get(path).set('Authorization', bearer(tokens.Coordenador)).expect(200)
      .expect(({ body }) => expect(body).toEqual(saved.body));
    const stored = await db().query(
      'SELECT c.tipo, a.resultado, a.id_avaliador::text AS evaluator FROM avaliacoes_elegibilidade a JOIN criterios_elegibilidade c ON c.id_criterio = a.id_criterio WHERE a.id_candidato = $1 ORDER BY c.tipo',
      [candidateId],
    );
    expect(stored.rows).toEqual([
      { tipo: 'Exclusão', resultado: 'Não atende', evaluator: coordinator.id },
      { tipo: 'Inclusão', resultado: 'Atende', evaluator: coordinator.id },
    ]);
    expect((await db().query('SELECT status_recrutamento AS status FROM candidatos WHERE id_candidato = $1', [candidateId])).rows[0]?.status).toBe('Elegível');
  }

  // Etapa 06: consentimento RF10 Registrado, com versão do termo e Coordenador responsável.
  async function registerConsent(studyId: string, candidateId: string) {
    const path = `/studies/${studyId}/candidates/${candidateId}/consents`;
    const saved = await request(api()).post(path).set('Authorization', bearer(tokens.Coordenador))
      .send({ status: 'Registrado', termVersion }).expect(201);
    expect(saved.body).toMatchObject({ studyId, candidateId, status: 'Registrado', termVersion, registrarId: coordinator.id });
    await request(api()).get(path).set('Authorization', bearer(tokens.Coordenador)).expect(200)
      .expect(({ body }) => expect(body).toEqual(saved.body));
    const stored = await db().query('SELECT status, versao_termo, id_registrado_por::text AS registrar FROM consentimentos WHERE id_candidato = $1', [candidateId]);
    expect(stored.rows).toEqual([{ status: 'Registrado', versao_termo: termVersion, registrar: coordinator.id }]);
  }

  const include = (studyId: string, candidateId: string) =>
    request(api()).post(`/studies/${studyId}/candidates/${candidateId}/include`).set('Authorization', bearer(tokens.Coordenador));

  async function linkedCount(studyId: string) {
    const fromApi = await request(api()).get(`/studies/${studyId}`).set('Authorization', bearer(tokens.Pesquisador)).expect(200);
    const fromDb = await db().query('SELECT participantes_vinculados AS linked, limite_participantes AS limit FROM estudos WHERE id_estudo = $1', [studyId]);
    expect({ linked: fromApi.body.participantsLinked, limit: fromApi.body.participantLimit }).toEqual(fromDb.rows[0]);
    return fromDb.rows[0] as { linked: number; limit: number };
  }

  async function candidateState(candidateId: string) {
    const result = await db().query(
      `SELECT c.status_recrutamento AS status, c.id_usuario::text AS account,
        (SELECT count(*)::int FROM participacoes_estudo p WHERE p.id_candidato = c.id_candidato) AS participations,
        (SELECT count(*)::int FROM consentimentos k WHERE k.id_candidato = c.id_candidato) AS consents
       FROM candidatos c WHERE c.id_candidato = $1`, [candidateId]);
    return result.rows[0] as { status: string; account: string; participations: number; consents: number };
  }

  // Conteúdo integral das tabelas de domínio, para provar que a rejeição não gravou nada.
  async function snapshot() {
    const tables = ['candidatos', 'estudos', 'avaliacoes_elegibilidade', 'consentimentos', 'participacoes_estudo', 'aceites_participante', 'auditoria'];
    const result: Record<string, unknown[]> = {};
    for (const table of tables) {
      result[table] = (await db().query(`SELECT to_jsonb(t) AS registro FROM ${table} t ORDER BY to_jsonb(t)::text`)).rows;
    }
    return result;
  }

  beforeAll(async () => {
    fixture = await databaseTestApp();
    const admin = await fixture.app.get(UsersService).create({
      name: 'Administrador S3C-QA-03', email: `admin-${randomUUID()}@s3c-qa-03.test`, role: 'Administrador', phone: '83999990000', password,
    });
    tokens.Administrador = await login(admin.email);
    const researcher = await adminCreatesAccount('Pesquisador', 'pesquisador');
    tokens.Pesquisador = await login(researcher.email);
    coordinator = await adminCreatesAccount('Coordenador', 'coordenador');
    tokens.Coordenador = await login(coordinator.email);
  });
  afterAll(async () => { await fixture?.app.close(); await fixture?.cleanup(); });

  it('S3C-QA-03-01 — fluxo completo: conta criada pelo Admin, selecionada pelo Coordenador, avaliada, consentida e incluída', async () => {
    const account = await adminCreatesAccount('Participante', 'participante-01');
    const selectedId = await coordinatorSelects(account);
    expect(selectedId).toBe(account.id);
    const { studyId, criteria } = await prepareStudy(2);
    expect(await linkedCount(studyId)).toEqual({ linked: 0, limit: 2 });

    const candidateId = await registerCandidate(studyId, selectedId, 'Candidato S3C-QA-03-01');
    await evaluateEligible(studyId, candidateId, criteria);
    await registerConsent(studyId, candidateId);

    const included = await include(studyId, candidateId).expect(201);
    expect(included.body).toEqual({
      participationId: expect.any(String), candidateId, studyId, includedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      participationStatus: 'Ativo', participantsLinked: 1, participantLimit: 2,
    });
    expect(await linkedCount(studyId)).toEqual({ linked: 1, limit: 2 });
    expect(await candidateState(candidateId)).toEqual({ status: 'Incluído', account: account.id, participations: 1, consents: 1 });
    const participation = await db().query('SELECT id_participacao::text AS id, status FROM participacoes_estudo WHERE id_candidato = $1', [candidateId]);
    expect(participation.rows).toEqual([{ id: included.body.participationId, status: 'Ativo' }]);
    await request(api()).get(`/studies/${studyId}/candidates`).set('Authorization', bearer(tokens.Coordenador)).expect(200)
      .expect(({ body }) => expect(body.find((item: { id: string }) => item.id === candidateId)).toMatchObject({ id_usuario: account.id, status: 'Incluído' }));

    // Verificação complementar: a mesma identidade enxerga o estudo em /me/studies.
    const participantToken = await login(account.email);
    await request(api()).get('/me/studies').set('Authorization', bearer(participantToken)).expect(200)
      .expect(({ body }) => expect(body).toEqual([expect.objectContaining({
        participationId: included.body.participationId, participationStatus: 'Ativo', study: expect.objectContaining({ id: studyId }),
      })]));
    // RF10 é independente do aceite Mobile (/me/consents): nenhum aceite foi gravado.
    expect((await db().query('SELECT count(*)::int AS total FROM aceites_participante WHERE id_usuario = $1', [account.id])).rows[0]?.total).toBe(0);
  });

  it('S3C-QA-03-02 — sem conta: cadastro rejeitado com 422 e nenhum registro parcial', async () => {
    const { studyId } = await prepareStudy(2);
    const valid = await adminCreatesAccount('Participante', 'participante-02-valido');
    const existingId = await registerCandidate(studyId, await coordinatorSelects(valid), 'Candidato existente S3C-QA-03-02');
    const inactive = await adminCreatesAccount('Participante', 'participante-02-inativo');
    await request(api()).patch(`/users/${inactive.id}`).set('Authorization', bearer(tokens.Administrador)).send({ status: 'Inativo' }).expect(200);
    const eligible = await request(api()).get('/users/eligible-participants').set('Authorization', bearer(tokens.Coordenador)).expect(200);
    expect(eligible.body.map(({ id }: { id: string }) => id)).not.toContain(inactive.id);
    const researcherAccount = await adminCreatesAccount('Pesquisador', 'pesquisador-02');

    const cases: Array<[string, unknown]> = [
      ['ausente', undefined], ['nulo', null], ['vazio', ''], ['UUID inválido', 'nao-e-uuid'],
      ['inexistente', '00000000-0000-4000-8000-000000000099'], ['conta inativa', inactive.id], ['outro perfil', researcherAccount.id],
    ];
    for (const [label, idUsuario] of cases) {
      const before = await snapshot();
      const countBefore = await linkedCount(studyId);
      const body: Record<string, unknown> = { name: `Sem conta (${label})` };
      if (idUsuario !== undefined) body.id_usuario = idUsuario;
      await request(api()).post(`/studies/${studyId}/candidates`).set('Authorization', bearer(tokens.Coordenador)).send(body).expect(422)
        .expect(({ body: error }) => expect(error).toEqual({ codigo: 'CONTA_PARTICIPANTE_INVALIDA', mensagem: 'Selecione uma conta de participante ativa.', campo: 'id_usuario' }));
      expect(await snapshot()).toEqual(before);
      expect(await linkedCount(studyId)).toEqual(countBefore);
    }
    const stored = await db().query('SELECT id_candidato::text AS id, id_usuario::text AS account, status_recrutamento AS status FROM candidatos WHERE id_estudo = $1', [studyId]);
    expect(stored.rows).toEqual([{ id: existingId, account: valid.id, status: 'Em avaliação' }]);
    expect((await db().query("SELECT count(*)::int AS total FROM candidatos WHERE nome LIKE 'Sem conta%'")).rows[0]?.total).toBe(0);
  });

  it('S3C-QA-03-03 — sem consentimento: inclusão rejeitada com CONSENT_MISSING e candidato segue Elegível', async () => {
    const account = await adminCreatesAccount('Participante', 'participante-03');
    const { studyId, criteria } = await prepareStudy(2);
    const candidateId = await registerCandidate(studyId, await coordinatorSelects(account), 'Candidato S3C-QA-03-03');
    await evaluateEligible(studyId, candidateId, criteria);
    await request(api()).get(`/studies/${studyId}/candidates/${candidateId}/consents`).set('Authorization', bearer(tokens.Coordenador)).expect(200)
      .expect(({ body }) => expect(body).toMatchObject({ status: null, termVersion: null, registrarId: null }));

    const before = await snapshot();
    expect(await linkedCount(studyId)).toEqual({ linked: 0, limit: 2 });
    await include(studyId, candidateId).expect(400)
      .expect(({ body }) => expect(body).toMatchObject({ statusCode: 400, code: 'CONSENT_MISSING' }));
    expect(await snapshot()).toEqual(before);
    expect(await linkedCount(studyId)).toEqual({ linked: 0, limit: 2 });
    expect(await candidateState(candidateId)).toEqual({ status: 'Elegível', account: account.id, participations: 0, consents: 0 });
    const participantToken = await login(account.email);
    await request(api()).get('/me/studies').set('Authorization', bearer(participantToken)).expect(200, []);
  });

  it('S3C-QA-03-04 — sem vaga: lotação real com limite 1 rejeita a segunda inclusão com STUDY_FULL', async () => {
    const { studyId, criteria } = await prepareStudy(1);
    const first = await adminCreatesAccount('Participante', 'participante-04-a');
    const firstId = await registerCandidate(studyId, await coordinatorSelects(first), 'Primeiro S3C-QA-03-04');
    await evaluateEligible(studyId, firstId, criteria);
    await registerConsent(studyId, firstId);
    const firstInclusion = await include(studyId, firstId).expect(201);
    expect(await linkedCount(studyId)).toEqual({ linked: 1, limit: 1 });

    const second = await adminCreatesAccount('Participante', 'participante-04-b');
    const secondId = await registerCandidate(studyId, await coordinatorSelects(second), 'Segundo S3C-QA-03-04');
    await evaluateEligible(studyId, secondId, criteria);
    await registerConsent(studyId, secondId);
    expect(await candidateState(secondId)).toEqual({ status: 'Elegível', account: second.id, participations: 0, consents: 1 });

    const before = await snapshot();
    await include(studyId, secondId).expect(400)
      .expect(({ body }) => expect(body).toMatchObject({ statusCode: 400, code: 'STUDY_FULL' }));
    expect(await snapshot()).toEqual(before);
    expect(await linkedCount(studyId)).toEqual({ linked: 1, limit: 1 });
    expect(await candidateState(firstId)).toEqual({ status: 'Incluído', account: first.id, participations: 1, consents: 1 });
    expect(await candidateState(secondId)).toEqual({ status: 'Elegível', account: second.id, participations: 0, consents: 1 });
    const participations = await db().query(
      'SELECT p.id_participacao::text AS id FROM participacoes_estudo p JOIN candidatos c ON c.id_candidato = p.id_candidato WHERE c.id_estudo = $1', [studyId]);
    expect(participations.rows).toEqual([{ id: firstInclusion.body.participationId }]);
  });
});
