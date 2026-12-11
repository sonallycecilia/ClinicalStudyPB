import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { databaseTestApp } from './database-test-app.js';
import { DatabaseService } from '../src/database/database.service.js';
import { ParticipantSelfServiceClock } from '../src/studies/participant-self-service.service.js';
import { UsersService } from '../src/users/users.service.js';
import type { UserRole } from '../src/users/user.types.js';
import type { PublicUser } from '../src/users/user.types.js';

const fixedNow = new Date('2030-01-15T12:00:00.000Z');
const studyInput = {
  title: 'Estudo de autoatendimento',
  objective: 'Validar consultas fictícias do participante.',
  startDate: '2020-01-01',
  endDate: '2099-12-31',
  participantLimit: 30,
  participantsLinked: 0,
};

describe('Consultas autenticadas do participante (E2E)', () => {
  let fixture: Awaited<ReturnType<typeof databaseTestApp>>;
  let researcher: PublicUser;
  let researcherToken: string;
  let accountSequence = 0;
  const api = () => fixture.app.getHttpServer();
  const bearer = (token: string) => 'Bearer ' + token;

  async function login(email: string): Promise<string> {
    const response = await request(api())
      .post('/auth/login')
      .send({ email, password: 'Senha123!' })
      .expect(201);
    return response.body.accessToken as string;
  }

  async function createAccount(role: UserRole) {
    accountSequence += 1;
    const user = await fixture.app.get(UsersService).create({
      name: `Conta Teste ${accountSequence}`,
      email: `self-service-${accountSequence}@example.test`,
      phone: '83999990000',
      password: 'Senha123!',
      role,
    });
    return { user, token: await login(user.email) };
  }

  async function createStudy(title: string): Promise<{ id: string }> {
    const response = await request(api())
      .post('/studies')
      .set('Authorization', bearer(researcherToken))
      .send({ ...studyInput, title })
      .expect(201);
    return response.body as { id: string };
  }

  async function createLinkedParticipation(
    studyId: string,
    userId: string,
    name: string,
    status: 'Ativo' | 'Retirado' | 'Concluído' = 'Ativo',
    includedAt = '2020-01-01',
  ) {
    const database = fixture.app.get(DatabaseService);
    const candidate = await database.query<{ id: string }>(
      `INSERT INTO candidatos
         (id_estudo, id_usuario, nome, email, status_recrutamento)
       VALUES ($1, $2, $3, $4, 'Incluído')
       RETURNING id_candidato::text AS id`,
      [
        studyId,
        userId,
        name,
        `${name.toLowerCase().replaceAll(' ', '.')}@example.test`,
      ],
    );
    const candidateId = candidate.rows[0]!.id;
    const participation = await database.query<{ id: string }>(
      `INSERT INTO participacoes_estudo
         (id_candidato, data_inclusao, status, data_retirada)
       VALUES (
         $1, $2, $3,
         CASE WHEN $3::varchar = 'Retirado' THEN '2023-01-01'::date ELSE NULL END
       )
       RETURNING id_participacao::text AS id`,
      [candidateId, includedAt, status],
    );
    return {
      candidateId,
      participationId: participation.rows[0]!.id,
    };
  }

  async function createPlannedVisit(studyId: string, order: number) {
    const response = await request(api())
      .post(`/studies/${studyId}/visits`)
      .set('Authorization', bearer(researcherToken))
      .send({
        name: `Visita ${order}`,
        order,
        intervalDays: 0,
        description: 'Visita fictícia de teste.',
      })
      .expect(201);
    return response.body as { id: string };
  }

  async function insertScheduledVisit(
    participationId: string,
    plannedVisitId: string,
    scheduledAt: string,
    status: 'Agendada' | 'Realizada' | 'Ausente' | 'Cancelada',
    observation = 'Anotação interna não retornada ao participante.',
  ): Promise<{ id: string }> {
    const database = fixture.app.get(DatabaseService);
    const result = await database.query<{ id: string }>(
      `INSERT INTO visitas
         (id_participacao, id_visita_prevista, data_agendada,
          data_realizacao, status, observacao)
       VALUES (
         $1, $2, $3::timestamptz,
         CASE WHEN $4 = 'Realizada' THEN $3::timestamptz ELSE NULL END,
         $4, $5
       )
       RETURNING id_visita::text AS id`,
      [participationId, plannedVisitId, scheduledAt, status, observation],
    );
    return result.rows[0]!;
  }

  beforeAll(async () => {
    fixture = await databaseTestApp();
    researcher = await fixture.app.get(UsersService).create({
      name: 'Pesquisador de Teste',
      email: 'self-service-researcher@example.test',
      phone: '83999990000',
      password: 'Senha123!',
      role: 'Pesquisador',
    });
    researcherToken = await login(researcher.email);
  });

  afterAll(async () => {
    await fixture?.app.close();
    await fixture?.cleanup();
  });

  async function linkCoordinator(studyId: string, coordinatorId: string) {
    const administrator = await createAccount('Administrador');
    await request(api())
      .put(`/studies/${studyId}/coordinators/${coordinatorId}`)
      .set('Authorization', bearer(administrator.token))
      .expect(200);
  }

  it('4137 protege pedidos e relatórios contra IDs de outro estudo', async () => {
    const study = await createStudy('4137 estudo de origem');
    const other = await createStudy('4137 outro estudo');
    const participant = await createAccount('Participante');
    const coordinator = await createAccount('Coordenador');
    const { participationId } = await createLinkedParticipation(
      study.id,
      participant.user.id,
      'Candidato 4137',
    );
    const planned = await createPlannedVisit(study.id, 1);
    const visit = await insertScheduledVisit(
      participationId,
      planned.id,
      '2098-01-03T12:00:00Z',
      'Agendada',
    );
    for (const id of [study.id, other.id]) {
      await request(api())
        .patch(`/studies/${id}/status`)
        .set('Authorization', bearer(researcherToken))
        .send({ status: 'recrutamento' })
        .expect(200);
    }
    await linkCoordinator(other.id, coordinator.user.id);
    const participantHeader = bearer(participant.token);
    const coordinatorHeader = bearer(coordinator.token);
    const { body: withdrawal } = await request(api())
      .post(`/me/participations/${participationId}/withdrawal-requests`)
      .set('Authorization', participantHeader)
      .expect(201);
    const { body: reschedule } = await request(api())
      .post(`/me/visits/${visit.id}/reschedule-requests`)
      .set('Authorization', participantHeader)
      .send({ reason: 'Conflito', suggestedDate: '2098-01-04' })
      .expect(201);

    await request(api())
      .get(`/studies/${study.id}/report`)
      .set('Authorization', coordinatorHeader)
      .expect(403);
    await request(api())
      .get(`/studies/${randomUUID()}/report`)
      .set('Authorization', bearer(researcherToken))
      .expect(404);
    await request(api())
      .get(`/studies/${other.id}/reschedule-requests?status=inválido`)
      .set('Authorization', coordinatorHeader)
      .expect(400);
    await request(api())
      .put(
        `/studies/${other.id}/withdrawal-requests/${withdrawal.requestId}/completion`,
      )
      .set('Authorization', coordinatorHeader)
      .expect(404);
    await request(api())
      .patch(`/studies/${other.id}/reschedule-requests/${reschedule.requestId}`)
      .set('Authorization', coordinatorHeader)
      .send({ status: 'Aceita' })
      .expect(404);

    await linkCoordinator(study.id, coordinator.user.id);
    const withdrawalPath = `/studies/${study.id}/withdrawal-requests`;
    const reschedulePath = `/studies/${study.id}/reschedule-requests`;
    const listedWithdrawals = await request(api())
      .get(withdrawalPath)
      .set('Authorization', coordinatorHeader)
      .expect(200);
    expect(listedWithdrawals.body).toEqual([
      expect.objectContaining({
        ...withdrawal,
        participantName: 'Candidato 4137',
      }),
    ]);
    const listedReschedules = await request(api())
      .get(reschedulePath)
      .set('Authorization', coordinatorHeader)
      .expect(200);
    expect(listedReschedules.body).toEqual([
      expect.objectContaining({
        ...reschedule,
        participationId,
        participantName: 'Candidato 4137',
        visitName: 'Visita 1',
      }),
    ]);

    const db = fixture.app.get(DatabaseService);
    // Força erro após o UPDATE da participação e verifica o rollback da auditoria.
    await db.query(`ALTER TABLE solicitacoes_retirada
      ADD CONSTRAINT teste_4137_processamento CHECK (processada_em IS NULL) NOT VALID`);
    try {
      await request(api())
        .put(`${withdrawalPath}/${withdrawal.requestId}/completion`)
        .set('Authorization', coordinatorHeader)
        .expect(500);
    } finally {
      await db.query(
        'ALTER TABLE solicitacoes_retirada DROP CONSTRAINT teste_4137_processamento',
      );
    }
    const pendingWithdrawals = await request(api())
      .get(withdrawalPath)
      .set('Authorization', coordinatorHeader)
      .expect(200);
    expect(pendingWithdrawals.body).toEqual([
      expect.objectContaining({
        ...withdrawal,
        participantName: 'Candidato 4137',
      }),
    ]);
    const audit = await db.query(
      `SELECT 1 FROM auditoria
       WHERE entidade_id IN ($1, $2)`,
      [participationId, withdrawal.requestId],
    );
    expect(audit.rows).toEqual([]);

    await db.query(
      "UPDATE visitas SET status = 'Cancelada' WHERE id_visita = $1",
      [visit.id],
    );
    await request(api())
      .patch(`${reschedulePath}/${reschedule.requestId}`)
      .set('Authorization', coordinatorHeader)
      .send({ status: 'Aceita' })
      .expect(409);
    const pendingReschedules = await request(api())
      .get(reschedulePath)
      .set('Authorization', coordinatorHeader)
      .expect(200);
    expect(pendingReschedules.body).toEqual([
      expect.objectContaining({
        ...reschedule,
        participationId,
        participantName: 'Candidato 4137',
        visitName: 'Visita 1',
      }),
    ]);

    await db.query(
      "UPDATE participacoes_estudo SET status = 'Concluído' WHERE id_participacao = $1",
      [participationId],
    );
    await request(api())
      .put(`${withdrawalPath}/${withdrawal.requestId}/completion`)
      .set('Authorization', coordinatorHeader)
      .expect(409);
    const { rows } = await db.query(
      'SELECT processada_em FROM solicitacoes_retirada WHERE id_solicitacao = $1',
      [withdrawal.requestId],
    );
    expect(rows).toEqual([{ processada_em: null }]);
  });

  it('RF21 agrega contagens sem duplicar participantes por visita', async () => {
    const study = await createStudy('RF21 indicadores');
    const participant = await createAccount('Participante');
    const outsider = await createAccount('Pesquisador');
    const coordinator = await createAccount('Coordenador');
    const path = `/studies/${study.id}/dashboard`;
    const read = (token: string) =>
      request(api()).get(path).set('Authorization', bearer(token));

    await request(api()).get(path).expect(401);
    await read(participant.token).expect(403);
    await read(outsider.token).expect(403);
    await read(coordinator.token).expect(403);
    await read(researcherToken).expect(200, {
      studyId: study.id,
      candidateCount: 0,
      includedCount: 0,
      availableSlots: 30,
      completedVisitCount: 0,
      pendingVisitCount: 0,
      withdrawalRatePercent: null,
    });
    const planned = await createPlannedVisit(study.id, 1);
    const active = await createLinkedParticipation(
      study.id,
      participant.user.id,
      'Candidato RF21 ativo',
    );
    const withdrawn = await createAccount('Participante');
    await createLinkedParticipation(
      study.id,
      withdrawn.user.id,
      'Candidato RF21 retirado',
      'Retirado',
    );
    await fixture.app
      .get(DatabaseService)
      .query(
        "INSERT INTO candidatos (id_estudo, nome) VALUES ($1, 'Candidato sem inclusão')",
        [study.id],
      );
    await insertScheduledVisit(
      active.participationId,
      planned.id,
      '2020-01-03T12:00:00Z',
      'Realizada',
    );
    await insertScheduledVisit(
      active.participationId,
      planned.id,
      '2098-01-04T12:00:00Z',
      'Agendada',
    );
    await insertScheduledVisit(
      active.participationId,
      planned.id,
      '2098-01-05T12:00:00Z',
      'Cancelada',
    );

    await request(api())
      .patch(`/studies/${study.id}/status`)
      .set('Authorization', bearer(researcherToken))
      .send({ status: 'recrutamento' })
      .expect(200);
    await read(coordinator.token).expect(403);
    await linkCoordinator(study.id, coordinator.user.id);
    const dashboard = await read(coordinator.token).expect(200, {
      studyId: study.id,
      candidateCount: 3,
      includedCount: 2,
      availableSlots: 28,
      completedVisitCount: 1,
      pendingVisitCount: 1,
      withdrawalRatePercent: 50,
    });
    const report = await request(api())
      .get(`/studies/${study.id}/report`)
      .set('Authorization', bearer(coordinator.token))
      .expect(200);
    const { studyId: _, ...summary } = dashboard.body;
    expect(report.body.summary).toEqual(summary);
    expect(
      report.body.recruitment.reduce(
        (sum: number, item: { count: number }) => sum + item.count,
        0,
      ),
    ).toBe(3);
    expect(
      report.body.visits.reduce(
        (sum: number, item: { count: number }) => sum + item.count,
        0,
      ),
    ).toBe(3);
  });

  it.each(['planejamento', 'recrutamento', 'execução', 'encerrado'])(
    'aplica a matriz V4 para o Coordenador ativo em %s',
    async (phase) => {
      const coordinator = await createAccount('Coordenador');
      const participant = await createAccount('Participante');
      const study = await createStudy(`V4 ${phase}`);
      const { participationId } = await createLinkedParticipation(
        study.id,
        participant.user.id,
        `Participante V4 ${phase}`,
      );
      const plannedVisit = await createPlannedVisit(study.id, 1);
      const scheduledVisit = await insertScheduledVisit(
        participationId,
        plannedVisit.id,
        '2098-01-03T12:00:00Z',
        'Agendada',
      );
      await request(api())
        .patch(`/studies/${study.id}/status`)
        .set('Authorization', bearer(researcherToken))
        .send({ status: 'recrutamento' })
        .expect(200);
      const { body: withdrawal } = await request(api())
        .post(`/me/participations/${participationId}/withdrawal-requests`)
        .set('Authorization', bearer(participant.token))
        .send({ reason: 'Solicitação V4' })
        .expect(201);
      const { body: reschedule } = await request(api())
        .post(`/me/visits/${scheduledVisit.id}/reschedule-requests`)
        .set('Authorization', bearer(participant.token))
        .send({ reason: 'Conflito V4', suggestedDate: '2098-01-04' })
        .expect(201);

      const database = fixture.app.get(DatabaseService);
      const paths = {
        study: `/studies/${study.id}`,
        participants: `/studies/${study.id}/participants`,
        history: `/studies/${study.id}/participants/${participationId}/history`,
        reschedules: `/studies/${study.id}/reschedule-requests`,
        withdrawals: `/studies/${study.id}/withdrawal-requests`,
        decision: `/studies/${study.id}/reschedule-requests/${reschedule.requestId}`,
        completion: `/studies/${study.id}/withdrawal-requests/${withdrawal.requestId}/completion`,
        dashboard: `/studies/${study.id}/dashboard`,
        report: `/studies/${study.id}/report`,
      };
      const readState = async () => {
        const rescheduleState = await database.query(
          `SELECT s.status, v.data_agendada AS "scheduledAt"
           FROM solicitacoes_visita s
           JOIN visitas v ON v.id_visita = s.id_visita
           WHERE s.id_solicitacao = $1`,
          [reschedule.requestId],
        );
        const withdrawalState = await database.query(
          `SELECT s.processada_em AS "completedAt", p.status AS "participationStatus"
           FROM solicitacoes_retirada s
           JOIN participacoes_estudo p ON p.id_participacao = s.id_participacao
           WHERE s.id_solicitacao = $1`,
          [withdrawal.requestId],
        );
        return { reschedule: rescheduleState.rows, withdrawal: withdrawalState.rows };
      };
      const coordinatorRequest = (method: 'get' | 'patch' | 'put', path: string) =>
        request(api())[method](path).set('Authorization', bearer(coordinator.token));

      const unlinkedState = await readState();
      for (const path of [
        paths.study,
        paths.participants,
        paths.history,
        paths.reschedules,
        paths.withdrawals,
        paths.dashboard,
        paths.report,
      ]) await coordinatorRequest('get', path).expect(403);
      await coordinatorRequest('patch', paths.decision)
        .send({ status: 'Recusada' }).expect(403);
      await coordinatorRequest('put', paths.completion).expect(403);
      expect(await readState()).toEqual(unlinkedState);

      await linkCoordinator(study.id, coordinator.user.id);
      if (phase !== 'recrutamento') {
        await database.query(
          'UPDATE estudos SET status = $2 WHERE id_estudo = $1',
          [study.id, phase],
        );
      }

      const writeAllowed = phase === 'recrutamento' || phase === 'execução';
      const trackingAllowed = phase !== 'planejamento';
      await coordinatorRequest('get', paths.study).expect(200)
        .expect(({ body }) => expect(body.status).toBe(phase));
      const participantList = coordinatorRequest('get', paths.participants);
      const history = coordinatorRequest('get', paths.history);
      const reschedules = coordinatorRequest('get', paths.reschedules);
      const withdrawals = coordinatorRequest('get', paths.withdrawals);
      const dashboard = coordinatorRequest('get', paths.dashboard);
      const report = coordinatorRequest('get', paths.report);

      if (trackingAllowed) {
        await participantList.expect(200);
        await history.expect(200);
        await reschedules.expect(200).expect(({ body }) =>
          expect(body).toEqual(expect.arrayContaining([
            expect.objectContaining({ requestId: reschedule.requestId }),
          ])),
        );
        await withdrawals.expect(200).expect(({ body }) =>
          expect(body).toEqual(expect.arrayContaining([
            expect.objectContaining({ requestId: withdrawal.requestId }),
          ])),
        );
        await dashboard.expect(200);
        await report.expect(200);
      } else {
        await participantList.expect(403);
        await history.expect(403);
        await reschedules.expect(403);
        await withdrawals.expect(403);
        await dashboard.expect(403);
        await report.expect(403);
      }

      const beforeDecisions = await readState();
      const decision = coordinatorRequest('patch', paths.decision)
        .send({ status: 'Recusada' });
      const completion = coordinatorRequest('put', paths.completion);
      await decision.expect(writeAllowed ? 200 : 403);
      await completion.expect(writeAllowed ? 200 : 403);
      const afterDecisions = await readState();
      if (writeAllowed) {
        expect(afterDecisions.reschedule[0]).toMatchObject({ status: 'Recusada' });
        expect(afterDecisions.withdrawal[0]).toMatchObject({
          participationStatus: 'Retirado',
        });
        expect(afterDecisions.withdrawal[0]?.completedAt).not.toBeNull();
      } else {
        expect(afterDecisions).toEqual(beforeDecisions);
      }

      const administrator = await createAccount('Administrador');
      await request(api())
        .delete(`/studies/${study.id}/coordinators`)
        .set('Authorization', bearer(administrator.token))
        .expect(200);
      const revokedState = await readState();
      for (const path of [
        paths.study,
        paths.participants,
        paths.history,
        paths.reschedules,
        paths.withdrawals,
        paths.dashboard,
        paths.report,
      ]) await coordinatorRequest('get', path).expect(403);
      await coordinatorRequest('patch', paths.decision)
        .send({ status: 'Recusada' }).expect(403);
      await coordinatorRequest('put', paths.completion).expect(403);
      expect(await readState()).toEqual(revokedState);
    },
  );

  it('RF20 mantém um pedido pendente até o processamento por RF16', async () => {
    const participant = await createAccount('Participante');
    const outsider = await createAccount('Participante');
    const coordinator = await createAccount('Coordenador');
    const study = await createStudy('RF20 retirada voluntária');
    const { participationId, candidateId } = await createLinkedParticipation(
      study.id,
      participant.user.id,
      'Candidato RF20',
    );
    await request(api())
      .patch(`/studies/${study.id}/status`)
      .set('Authorization', bearer(researcherToken))
      .send({ status: 'recrutamento' })
      .expect(200);

    const path = `/me/participations/${participationId}/withdrawal-requests`;
    const queue = `/studies/${study.id}/withdrawal-requests`;
    const own = () =>
      request(api()).post(path).set('Authorization', bearer(participant.token));
    const list = () =>
      request(api()).get(queue).set('Authorization', bearer(coordinator.token));
    await request(api())
      .post(path)
      .send({ reason: 'Mudança de horário' })
      .expect(401);
    await request(api())
      .post(path)
      .set('Authorization', bearer(outsider.token))
      .send({ reason: 'Mudança de horário' })
      .expect(404);
    await own().send({ reason: '   ' }).expect(400);
    const { body: pending } = await own().expect(201);
    const { body: retry } = await own().expect(200);
    expect(retry).toEqual(pending);
    expect(pending).toMatchObject({
      participationId,
      requestStatus: 'Pendente',
      reason: null,
    });
    await own().send({ reason: 'Outro motivo' }).expect(409);
    await list().expect(403);
    await linkCoordinator(study.id, coordinator.user.id);
    const pendingList = await list().expect(200);
    expect(pendingList.body).toEqual([
      expect.objectContaining({
        ...pending,
        participantName: 'Candidato RF20',
      }),
    ]);

    const completion = `${queue}/${pending.requestId}/completion`;
    await request(api())
      .put(completion)
      .set('Authorization', bearer(researcherToken))
      .expect(403);
    const complete = () =>
      request(api())
        .put(completion)
        .set('Authorization', bearer(coordinator.token));
    const simultaneousCompletions = await Promise.all([
      complete(),
      complete(),
    ]);
    expect(simultaneousCompletions.map(({ status }) => status)).toEqual([
      200,
      200,
    ]);
    const { body: done } = simultaneousCompletions[0]!;
    expect(simultaneousCompletions[1]!.body).toEqual(done);
    expect(done).toMatchObject({
      requestStatus: 'Efetivada',
      participationStatus: 'Retirado',
    });
    await complete().expect(200, done);
    await list().expect(200, []);
    const auditRows = await fixture.app.get(DatabaseService).query<{
      actorId: string;
      action: string;
      entity: string;
      entityId: string;
      details: { estado_anterior: string; estado_novo: string };
    }>(
      `SELECT id_usuario::text AS "actorId", acao AS action,
              entidade AS entity, entidade_id::text AS "entityId",
              detalhes::jsonb AS details
       FROM auditoria
       WHERE entidade_id IN ($1, $2)
       ORDER BY entidade`,
      [participationId, pending.requestId],
    );
    expect(auditRows.rows).toHaveLength(2);
    expect(auditRows.rows).toEqual(expect.arrayContaining([
      expect.objectContaining({
        actorId: coordinator.user.id,
        entity: 'participacoes_estudo',
        entityId: participationId,
        details: { estado_anterior: 'Ativo', estado_novo: 'Retirado' },
      }),
      expect.objectContaining({
        actorId: coordinator.user.id,
        action: 'EFETIVAR_RETIRADA',
        entity: 'solicitacoes_retirada',
        entityId: pending.requestId,
        details: expect.objectContaining({
          estado_anterior: 'Pendente',
          estado_novo: 'Efetivada',
        }),
      }),
    ]));
    const mobile = await request(api())
      .get('/me/studies')
      .set('Authorization', bearer(participant.token))
      .expect(200);
    expect(mobile.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          participationId,
          participationStatus: 'Retirado',
        }),
      ]),
    );
    const { rows } = await fixture.app
      .get(DatabaseService)
      .query(
        'SELECT status_recrutamento FROM candidatos WHERE id_candidato = $1',
        [candidateId],
      );
    expect(rows).toEqual([{ status_recrutamento: 'Incluído' }]);
  });

  it('RF19 aplica a decisão do Coordenador vinculado e invalida só a confirmação antiga', async () => {
    const study = await createStudy('RF19 contrato PO');
    const participant = await createAccount('Participante');
    const coordinator = await createAccount('Coordenador');
    const { participationId } = await createLinkedParticipation(
      study.id,
      participant.user.id,
      'Candidato RF19 PO',
    );
    const planned = await createPlannedVisit(study.id, 1);
    const visit = await insertScheduledVisit(
      participationId,
      planned.id,
      '2098-01-03T12:00:00Z',
      'Agendada',
    );
    await request(api())
      .patch(`/studies/${study.id}/status`)
      .set('Authorization', bearer(researcherToken))
      .send({ status: 'recrutamento' })
      .expect(200);
    const participantHeader = bearer(participant.token);
    const coordinatorHeader = bearer(coordinator.token);
    const current = `/me/visits/${visit.id}`;
    const team = `/studies/${study.id}/reschedule-requests`;
    const confirm = () =>
      request(api())
        .put(`${current}/confirmation`)
        .set('Authorization', participantHeader);
    const { body: confirmed } = await confirm().expect(200);
    await confirm().expect(200, confirmed);

    const ask = (suggestedDate: string) =>
      request(api())
        .post(`${current}/reschedule-requests`)
        .set('Authorization', participantHeader)
        .send({ reason: 'Conflito', suggestedDate });
    await ask('2098-01-03').expect(400);
    const { body: pending } = await ask('2098-01-04').expect(201);
    await ask('2098-01-04').expect(200, pending);
    await request(api())
      .get(team)
      .set('Authorization', coordinatorHeader)
      .expect(403);
    const protocol = `/studies/${study.id}/visits`;
    await request(api())
      .get(protocol)
      .set('Authorization', coordinatorHeader)
      .expect(403);
    await linkCoordinator(study.id, coordinator.user.id);
    await request(api())
      .get(protocol)
      .set('Authorization', coordinatorHeader)
      .expect(200);
    const listedPending = await request(api())
      .get(`${team}?status=Pendente`)
      .set('Authorization', coordinatorHeader)
      .expect(200);
    expect(listedPending.body).toEqual([
      expect.objectContaining({
        ...pending,
        participationId,
        participantName: 'Candidato RF19 PO',
        visitName: 'Visita 1',
      }),
    ]);
    const decide = (id: string, status: string) =>
      request(api())
        .patch(`${team}/${id}`)
        .set('Authorization', coordinatorHeader)
        .send({ status });
    await decide(pending.requestId, 'Recusada').expect(200);
    await confirm().expect(200, confirmed);
    const { body: next } = await ask('2098-01-05').expect(201);
    const concurrentAccepts = await Promise.all([
      decide(next.requestId, 'Aceita'),
      decide(next.requestId, 'Aceita'),
    ]);
    expect(concurrentAccepts.map(({ status }) => status)).toEqual([200, 200]);
    const { body: accepted } = concurrentAccepts[0]!;
    expect(concurrentAccepts[1]!.body).toEqual(accepted);
    expect(accepted.scheduledDate).toBe('2098-01-05');
    await decide(next.requestId, 'Aceita').expect(200, accepted);
    await decide(next.requestId, 'Recusada').expect(409);
    const rescheduleAudits = await fixture.app.get(DatabaseService).query<{
      actorId: string;
      action: string;
      details: { estado_anterior: string; estado_novo: string };
    }>(
      `SELECT id_usuario::text AS "actorId", acao AS action,
              detalhes::jsonb AS details
       FROM auditoria WHERE entidade_id = $1 AND entidade = 'solicitacoes_visita'`,
      [next.requestId],
    );
    expect(rescheduleAudits.rows).toEqual([{
      actorId: coordinator.user.id,
      action: 'DECIDIR_REAGENDAMENTO',
      details: expect.objectContaining({
        estado_anterior: 'Pendente',
        estado_novo: 'Aceita',
      }),
    }]);
    const refusalAudit = await fixture.app.get(DatabaseService).query<{
      actorId: string;
      action: string;
      details: { estado_anterior: string; estado_novo: string };
    }>(
      `SELECT id_usuario::text AS "actorId", acao AS action,
              detalhes::jsonb AS details
       FROM auditoria WHERE entidade_id = $1 AND entidade = 'solicitacoes_visita'`,
      [pending.requestId],
    );
    expect(refusalAudit.rows).toEqual([{
      actorId: coordinator.user.id,
      action: 'DECIDIR_REAGENDAMENTO',
      details: expect.objectContaining({
        estado_anterior: 'Pendente',
        estado_novo: 'Recusada',
      }),
    }]);
    const { body: visits } = await request(api())
      .get('/me/visits?scope=upcoming')
      .set('Authorization', participantHeader)
      .expect(200);
    expect(visits).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: visit.id,
          scheduledDate: '2098-01-05',
          attendanceConfirmed: false,
          confirmedAt: null,
          latestRescheduleRequest: expect.objectContaining({
            requestStatus: 'Aceita',
          }),
        }),
      ]),
    );
    const { body: renewed } = await confirm().expect(200);
    expect(renewed.scheduledDate).toBe('2098-01-05');
    expect(renewed.attendanceConfirmed).toBe(true);
    const { body: contested } = await ask('2098-01-06').expect(201);
    const concurrentOppositeDecisions = await Promise.all([
      decide(contested.requestId, 'Aceita'),
      decide(contested.requestId, 'Recusada'),
    ]);
    expect(
      concurrentOppositeDecisions
        .map(({ status }) => status)
        .sort((a, b) => a - b),
    ).toEqual([200, 409]);
    const contestedDecision = concurrentOppositeDecisions.find(
      ({ status }) => status === 200,
    )!;
    const contestedAudit = await fixture.app.get(DatabaseService).query<{
      actorId: string;
      action: string;
      details: { estado_anterior: string; estado_novo: string };
    }>(
      `SELECT id_usuario::text AS "actorId", acao AS action,
              detalhes::jsonb AS details
       FROM auditoria WHERE entidade_id = $1 AND entidade = 'solicitacoes_visita'`,
      [contested.requestId],
    );
    expect(contestedAudit.rows).toEqual([{
      actorId: coordinator.user.id,
      action: 'DECIDIR_REAGENDAMENTO',
      details: expect.objectContaining({
        estado_anterior: 'Pendente',
        estado_novo: contestedDecision.body.requestStatus,
      }),
    }]);
  });

  // DV-04 (S4-PO-03): RF16 e RF20 em ambas as ordens e em concorrência.
  async function withdrawalCase(title: string, withRequest: boolean) {
    const participant = await createAccount('Participante');
    const coordinator = await createAccount('Coordenador');
    const study = await createStudy(title);
    const { participationId } = await createLinkedParticipation(
      study.id,
      participant.user.id,
      `Candidato ${title}`,
    );
    await request(api())
      .patch(`/studies/${study.id}/status`)
      .set('Authorization', bearer(researcherToken))
      .send({ status: 'recrutamento' })
      .expect(200);
    await linkCoordinator(study.id, coordinator.user.id);
    const ownRequest = () =>
      request(api())
        .post(`/me/participations/${participationId}/withdrawal-requests`)
        .set('Authorization', bearer(participant.token));
    const pending = withRequest
      ? ((await ownRequest().expect(201)).body as { requestId: string })
      : null;
    const db = fixture.app.get(DatabaseService);
    const {
      rows: [{ today }],
    } = await db.query<{ today: string }>(
      `SELECT (clock_timestamp() AT TIME ZONE 'America/Sao_Paulo')::date::text AS today`,
    );
    const directWithdrawal = () =>
      request(api())
        .post(`/studies/${study.id}/participants/${participationId}/withdrawal`)
        .set('Authorization', bearer(researcherToken))
        .send({ withdrawalDate: today, reason: `Retirada direta ${title}` });
    const completion = (requestId: string) =>
      request(api())
        .put(`/studies/${study.id}/withdrawal-requests/${requestId}/completion`)
        .set('Authorization', bearer(coordinator.token));
    const queue = (status = 'Pendente') =>
      request(api())
        .get(
          `/studies/${study.id}/withdrawal-requests?status=${encodeURIComponent(status)}`,
        )
        .set('Authorization', bearer(coordinator.token));
    async function finalState() {
      const {
        rows: [participation],
      } = await db.query<{ status: string; recruitmentStatus: string }>(
        `SELECT p.status, c.status_recrutamento AS "recruitmentStatus"
         FROM participacoes_estudo p
         JOIN candidatos c ON c.id_candidato = p.id_candidato
         WHERE p.id_participacao = $1`,
        [participationId],
      );
      const { rows: requests } = await db.query<{
        requestId: string;
        requestStatus: string;
        completedAt: Date | null;
      }>(
        `SELECT "requestId"::text, "requestStatus", "completedAt"
         FROM pedidos_retirada_api WHERE "participationId" = $1`,
        [participationId],
      );
      const { rows: withdrawalAudit } = await db.query(
        `SELECT acao FROM auditoria
         WHERE entidade = 'participacoes_estudo' AND entidade_id = $1`,
        [participationId],
      );
      const { rows: requestAudit } = await db.query<{ action: string }>(
        `SELECT a.acao AS action FROM auditoria a
         JOIN solicitacoes_retirada s ON s.id_solicitacao = a.entidade_id
         WHERE a.entidade = 'solicitacoes_retirada' AND s.id_participacao = $1`,
        [participationId],
      );
      const { body: mobile } = await request(api())
        .get('/me/studies')
        .set('Authorization', bearer(participant.token))
        .expect(200);
      const mobileItem = (
        mobile as {
          participationId: string;
          participationStatus: string;
          withdrawalRequest: { requestStatus: string } | null;
        }[]
      ).find((item) => item.participationId === participationId);
      return {
        participation,
        requests,
        withdrawalAudit,
        requestAudit: requestAudit.map(({ action }) => action),
        mobileItem,
      };
    }
    return {
      pending,
      ownRequest,
      directWithdrawal,
      completion,
      queue,
      finalState,
    };
  }

  function expectSingleWithdrawal(state: Awaited<
    ReturnType<Awaited<ReturnType<typeof withdrawalCase>>['finalState']>
  >) {
    expect(state.participation).toEqual({
      status: 'Retirado',
      recruitmentStatus: 'Incluído',
    });
    // Uma única retirada auditada: a mudança Ativo → Retirado da participação.
    expect(state.withdrawalAudit).toEqual([{ acao: 'ALTERAR_SITUACAO' }]);
    expect(state.requests.every(({ requestStatus }) => requestStatus !== 'Pendente')).toBe(true);
    expect(state.mobileItem?.participationStatus).toBe('Retirado');
  }

  it('DV-04 · RF20 pendente e depois RF16 encerra o pedido na mesma transação', async () => {
    const flow = await withdrawalCase('DV04 RF20 depois RF16', true);
    await flow.queue().expect(200).expect(({ body }) => expect(body).toHaveLength(1));

    await flow.directWithdrawal().expect(201);

    await flow.queue().expect(200, []);
    const closed = await flow.queue('Encerrada por retirada direta').expect(200);
    expect(closed.body).toEqual([
      expect.objectContaining({
        requestId: flow.pending!.requestId,
        requestStatus: 'Encerrada por retirada direta',
        participationStatus: 'Retirado',
        reason: null,
      }),
    ]);
    expect(closed.body[0].completedAt).not.toBeNull();

    // O Coordenador que tentar efetivar recebe o estado final, sem nova retirada.
    const late = await flow.completion(flow.pending!.requestId).expect(200);
    expect(late.body).toEqual(closed.body[0]);
    // O participante não consegue reabrir o pedido.
    await flow.ownRequest().expect(409);

    const state = await flow.finalState();
    expectSingleWithdrawal(state);
    expect(state.requests).toEqual([
      expect.objectContaining({ requestStatus: 'Encerrada por retirada direta' }),
    ]);
    expect(state.requestAudit).toEqual(['ENCERRAR_PEDIDO_RETIRADA']);
    expect(state.mobileItem?.withdrawalRequest).toMatchObject({
      requestStatus: 'Encerrada por retirada direta',
    });
  });

  it('DV-04 · RF16 antes de qualquer pedido impede o RF20 sem criar pedido', async () => {
    const flow = await withdrawalCase('DV04 RF16 antes do pedido', false);
    await flow.directWithdrawal().expect(201);
    await flow.ownRequest().expect(409);
    await flow.directWithdrawal().expect(400);

    const state = await flow.finalState();
    expectSingleWithdrawal(state);
    expect(state.requests).toEqual([]);
    expect(state.requestAudit).toEqual([]);
    expect(state.mobileItem?.withdrawalRequest).toBeNull();
  });

  it('DV-04 · RF20 efetivado e depois RF16 mantém uma única retirada', async () => {
    const flow = await withdrawalCase('DV04 RF20 efetivado depois RF16', true);
    await flow
      .completion(flow.pending!.requestId)
      .expect(200)
      .expect(({ body }) => expect(body.requestStatus).toBe('Efetivada'));
    await flow
      .directWithdrawal()
      .expect(400)
      .expect(({ body }) => expect(body.code).toBe('PARTICIPATION_NOT_ACTIVE'));

    const state = await flow.finalState();
    expectSingleWithdrawal(state);
    expect(state.requests).toEqual([
      expect.objectContaining({ requestStatus: 'Efetivada' }),
    ]);
    expect(state.requestAudit).toEqual(['EFETIVAR_RETIRADA']);
  });

  it('serializa RF16 e a efetivação RF20 concorrentes sem retirar a participação duas vezes', async () => {
    for (let round = 1; round <= 5; round += 1) {
      const flow = await withdrawalCase(`DV04 concorrencia efetivacao ${round}`, true);
      const [direct, completion] = await Promise.all([
        flow.directWithdrawal(),
        flow.completion(flow.pending!.requestId),
      ]);
      const state = await flow.finalState();
      expectSingleWithdrawal(state);
      await flow.queue().expect(200, []);
      if (direct.status === 201) {
        // RF16 venceu: o pedido foi encerrado e a efetivação devolve o estado final.
        expect(completion.status).toBe(200);
        expect(completion.body.requestStatus).toBe('Encerrada por retirada direta');
        expect(state.requestAudit).toEqual(['ENCERRAR_PEDIDO_RETIRADA']);
      } else {
        // RF20 venceu: a retirada direta encontra a participação já retirada.
        expect(direct.status).toBe(400);
        expect(completion.status).toBe(200);
        expect(completion.body.requestStatus).toBe('Efetivada');
        expect(state.requestAudit).toEqual(['EFETIVAR_RETIRADA']);
      }
    }
  }, 30_000);

  it('serializa RF16 e a solicitação RF20 concorrentes sem deixar pedido pendente', async () => {
    for (let round = 1; round <= 5; round += 1) {
      const flow = await withdrawalCase(`DV04 concorrencia solicitacao ${round}`, false);
      const [direct, created] = await Promise.all([
        flow.directWithdrawal(),
        flow.ownRequest(),
      ]);
      expect(direct.status).toBe(201);
      const state = await flow.finalState();
      expectSingleWithdrawal(state);
      await flow.queue().expect(200, []);
      if (created.status === 201) {
        // O pedido chegou primeiro e foi encerrado pela retirada direta.
        expect(state.requests).toEqual([
          expect.objectContaining({ requestStatus: 'Encerrada por retirada direta' }),
        ]);
        expect(state.requestAudit).toEqual(['ENCERRAR_PEDIDO_RETIRADA']);
      } else {
        expect(created.status).toBe(409);
        expect(state.requests).toEqual([]);
        expect(state.requestAudit).toEqual([]);
      }
    }
  }, 30_000);

  it('serializa a decisão do reagendamento com a atualização operacional da visita', async () => {
    const participant = await createAccount('Participante');
    const coordinator = await createAccount('Coordenador');
    const study = await createStudy('RF19 visita concorrente');
    const { participationId } = await createLinkedParticipation(
      study.id,
      participant.user.id,
      'Candidato visita concorrente',
    );
    const planned = await createPlannedVisit(study.id, 1);
    const visit = await insertScheduledVisit(
      participationId,
      planned.id,
      '2098-01-03T12:00:00Z',
      'Agendada',
    );
    await request(api())
      .patch(`/studies/${study.id}/status`)
      .set('Authorization', bearer(researcherToken))
      .send({ status: 'recrutamento' })
      .expect(200);
    const { body: pending } = await request(api())
      .post(`/me/visits/${visit.id}/reschedule-requests`)
      .set('Authorization', bearer(participant.token))
      .send({ reason: 'Conflito', suggestedDate: '2098-01-04' })
      .expect(201);
    await linkCoordinator(study.id, coordinator.user.id);

    const operations = await Promise.all([
      request(api())
        .patch(`/studies/${study.id}/reschedule-requests/${pending.requestId}`)
        .set('Authorization', bearer(coordinator.token))
        .send({ status: 'Aceita' }),
      request(api())
        .patch(`/studies/${study.id}/scheduled-visits/${visit.id}/status`)
        .set('Authorization', bearer(researcherToken))
        .send({ status: 'Cancelada' }),
    ]);
    expect([200, 409]).toContain(operations[0]!.status);
    expect(operations[1]!.status).toBe(200);
    const { rows: [finalState] } = await fixture.app
      .get(DatabaseService)
      .query<{ requestStatus: string; visitStatus: string; scheduledAt: Date }>(
        `SELECT s.status AS "requestStatus", v.status AS "visitStatus",
                v.data_agendada AS "scheduledAt"
         FROM solicitacoes_visita s
         JOIN visitas v ON v.id_visita = s.id_visita
         WHERE s.id_solicitacao = $1`,
        [pending.requestId],
      );
    expect(finalState).toMatchObject({
      requestStatus: operations[0]!.status === 200 ? 'Aceita' : 'Pendente',
      visitStatus: 'Cancelada',
    });
    expect(finalState.scheduledAt.toISOString().slice(0, 10)).toBe(
      operations[0]!.status === 200 ? '2098-01-04' : '2098-01-03',
    );
    const { rows: audit } = await fixture.app.get(DatabaseService).query(
      `SELECT id_auditoria FROM auditoria
       WHERE entidade = 'solicitacoes_visita' AND entidade_id = $1`,
      [pending.requestId],
    );
    expect(audit).toHaveLength(operations[0]!.status === 200 ? 1 : 0);
  });

  it('RF19 confirma presença e persiste um único pedido pendente sem alterar a visita', async () => {
    const participant = await createAccount('Participante');
    const other = await createAccount('Participante');
    const study = await createStudy('RF19 visita própria');
    const { participationId } = await createLinkedParticipation(
      study.id,
      participant.user.id,
      'Candidato RF19',
    );
    const planned = await createPlannedVisit(study.id, 1);
    const scheduledAt = '2098-01-20T12:00:00.000Z';
    const visit = await insertScheduledVisit(
      participationId,
      planned.id,
      scheduledAt,
      'Agendada',
    );
    const confirmPath = `/me/visits/${visit.id}/confirm`;
    const reschedulePath = `/me/visits/${visit.id}/reschedule`;
    const reschedule = {
      reason: 'Conflito de horário',
      suggestedAt: '2098-01-22T09:30:00-03:00',
    };

    await request(api()).post(confirmPath).expect(401);
    await request(api())
      .post(confirmPath)
      .set('Authorization', bearer(researcherToken))
      .expect(403);
    await request(api())
      .post(confirmPath)
      .set('Authorization', bearer(other.token))
      .expect(404);
    await request(api())
      .post(reschedulePath)
      .set('Authorization', bearer(other.token))
      .send(reschedule)
      .expect(404);

    const ownRequest = (path: string) =>
      request(api()).post(path).set('Authorization', bearer(participant.token));
    const confirmations = await Promise.all([
      ownRequest(confirmPath).expect(200),
      ownRequest(confirmPath).expect(200),
    ]);
    expect(confirmations[0]!.body).toMatchObject({
      visitId: visit.id,
      status: 'Aceita',
    });
    expect(confirmations[1]!.body).toEqual(confirmations[0]!.body);

    await ownRequest(reschedulePath)
      .send({ ...reschedule, reason: '   ' })
      .expect(400);
    await ownRequest(reschedulePath)
      .send({ ...reschedule, suggestedAt: '2020-01-01T09:30:00-03:00' })
      .expect(400);
    await ownRequest(reschedulePath)
      .send({ ...reschedule, userId: other.user.id })
      .expect(400);

    const pending = await ownRequest(reschedulePath)
      .send(reschedule)
      .expect(201);
    expect(pending.body).toMatchObject({
      visitId: visit.id,
      status: 'Pendente',
      reason: reschedule.reason,
      suggestedAt: '2098-01-22T12:30:00.000Z',
    });
    const retry = await ownRequest(reschedulePath).send(reschedule).expect(201);
    expect(retry.body).toEqual(pending.body);
    await ownRequest(reschedulePath)
      .send({ ...reschedule, reason: 'Outro motivo' })
      .expect(409);

    const database = fixture.app.get(DatabaseService);
    const requests = await database.query(
      'SELECT tipo, id_usuario FROM solicitacoes_visita WHERE id_visita = $1 ORDER BY tipo',
      [visit.id],
    );
    expect(requests.rows).toEqual([
      { tipo: 'Confirmação', id_usuario: participant.user.id },
      { tipo: 'Reagendamento', id_usuario: participant.user.id },
    ]);
    const storedVisit = await database.query(
      'SELECT status, data_agendada, data_realizacao FROM visitas WHERE id_visita = $1',
      [visit.id],
    );
    expect(storedVisit.rows[0]).toEqual({
      status: 'Agendada',
      data_agendada: new Date(scheduledAt),
      data_realizacao: null,
    });
  });

  it('RF19 bloqueia ações em visita passada, realizada ou de participação encerrada', async () => {
    const participant = await createAccount('Participante');
    const study = await createStudy('RF19 visita indisponível');
    const active = await createLinkedParticipation(
      study.id,
      participant.user.id,
      'Candidato ativo RF19',
    );
    const planned = await createPlannedVisit(study.id, 1);
    const past = await insertScheduledVisit(
      active.participationId,
      planned.id,
      '2020-01-02T12:00:00Z',
      'Agendada',
    );
    const realized = await insertScheduledVisit(
      active.participationId,
      planned.id,
      '2020-01-03T12:00:00Z',
      'Realizada',
    );
    const future = await insertScheduledVisit(
      active.participationId,
      planned.id,
      '2098-01-20T12:00:00Z',
      'Agendada',
    );
    const authorization = bearer(participant.token);
    for (const visit of [past, realized]) {
      await request(api())
        .post(`/me/visits/${visit.id}/confirm`)
        .set('Authorization', authorization)
        .expect(409);
    }
    await fixture.app
      .get(DatabaseService)
      .query(
        "UPDATE participacoes_estudo SET status = 'Concluído' WHERE id_participacao = $1",
        [active.participationId],
      );
    await request(api())
      .post(`/me/visits/${future.id}/reschedule`)
      .set('Authorization', authorization)
      .send({
        reason: 'Conflito de horário',
        suggestedAt: '2098-01-22T12:30:00Z',
      })
      .expect(409);
  });

  it('E09 lista as participações próprias nos três estados, ordena e retorna vazio sem vínculo', async () => {
    const participant = await createAccount('Participante');
    const otherParticipant = await createAccount('Participante');
    const olderStudy = await createStudy('E09 estudo antigo');
    const newestStudy = await createStudy('E09 estudo recente');
    const middleStudy = await createStudy('E09 estudo intermediário');
    const foreignStudy = await createStudy('E09 estudo de outra conta');
    await createLinkedParticipation(
      olderStudy.id,
      participant.user.id,
      'Candidato E09 antigo',
      'Ativo',
      '2020-01-01',
    );
    await createLinkedParticipation(
      newestStudy.id,
      participant.user.id,
      'Candidato E09 retirado',
      'Retirado',
      '2022-01-01',
    );
    await createLinkedParticipation(
      middleStudy.id,
      participant.user.id,
      'Candidato E09 concluído',
      'Concluído',
      '2021-01-01',
    );
    await createLinkedParticipation(
      foreignStudy.id,
      otherParticipant.user.id,
      'Candidato E09 estrangeiro',
    );
    const unlinkedStudy = await createStudy(
      'E09 candidato sem conta vinculada',
    );
    const database = fixture.app.get(DatabaseService);
    const unlinkedCandidate = await database.query<{ id: string }>(
      `INSERT INTO candidatos (id_estudo, nome, email, status_recrutamento)
       VALUES ($1, 'Candidato sem vínculo', 'sem-vinculo@example.test', 'Incluído')
       RETURNING id_candidato::text AS id`,
      [unlinkedStudy.id],
    );
    await database.query(
      `INSERT INTO participacoes_estudo
         (id_candidato, data_inclusao, status)
       VALUES ($1, '2020-01-01', 'Ativo')`,
      [unlinkedCandidate.rows[0]!.id],
    );

    await request(api())
      .get('/me/studies')
      .set('Authorization', bearer(participant.token))
      .expect(200)
      .expect(({ body }) => {
        expect(body).toHaveLength(3);
        expect(
          body.map((item: { study: { id: string } }) => item.study.id),
        ).toEqual([newestStudy.id, middleStudy.id, olderStudy.id]);
        expect(
          body.map(
            (item: { participationStatus: string }) => item.participationStatus,
          ),
        ).toEqual(['Retirado', 'Concluído', 'Ativo']);
        expect(body[0]).toMatchObject({
          includedAt: '2022-01-01',
          withdrawnAt: '2023-01-01',
          study: {
            id: newestStudy.id,
            title: 'E09 estudo recente',
            researcher: 'Pesquisador de Teste',
          },
        });
        for (const item of body) {
          expect(item).not.toHaveProperty('candidateId');
          expect(item).not.toHaveProperty('email');
          expect(item).not.toHaveProperty('researcherId');
          expect(item.study).not.toHaveProperty('participantLimit');
          expect(item.study).not.toHaveProperty('participantsLinked');
        }
      });

    await request(api())
      .get('/me/studies')
      .set('Authorization', bearer(otherParticipant.token))
      .expect(200)
      .expect(({ body }) => {
        expect(body).toHaveLength(1);
        expect(body[0].study.id).toBe(foreignStudy.id);
      });

    const unlinked = await createAccount('Participante');
    await request(api())
      .get('/me/studies')
      .set('Authorization', bearer(unlinked.token))
      .expect(200)
      .expect(({ body }) => expect(body).toEqual([]));

    await request(api())
      .get('/me/studies?userId=00000000-0000-4000-8000-000000000001')
      .set('Authorization', bearer(participant.token))
      .expect(400);
  });

  it('E10 aplica os escopos temporais, estados, ordenação, isolamento e integridade dos vínculos', async () => {
    const participant = await createAccount('Participante');
    const otherParticipant = await createAccount('Participante');
    const activeStudy = await createStudy('E10 estudo ativo');
    const withdrawnStudy = await createStudy('E10 estudo retirado');
    const emptyStudy = await createStudy('E10 estudo sem visitas');
    const foreignStudy = await createStudy('E10 estudo alheio');
    const active = await createLinkedParticipation(
      activeStudy.id,
      participant.user.id,
      'Participante E10 ativo',
    );
    const otherInSameStudy = await createLinkedParticipation(
      activeStudy.id,
      otherParticipant.user.id,
      'Participante E10 de outra conta',
    );
    const withdrawn = await createLinkedParticipation(
      withdrawnStudy.id,
      participant.user.id,
      'Participante E10 retirado',
      'Retirado',
    );
    await createLinkedParticipation(
      emptyStudy.id,
      participant.user.id,
      'Participante E10 sem visitas',
    );
    const foreign = await createLinkedParticipation(
      foreignStudy.id,
      otherParticipant.user.id,
      'Participante E10 estudo alheio',
    );

    const activePlans = await Promise.all(
      Array.from({ length: 7 }, (_, index) =>
        createPlannedVisit(activeStudy.id, index + 1),
      ),
    );
    const withdrawnPlans = await Promise.all([
      createPlannedVisit(withdrawnStudy.id, 1),
      createPlannedVisit(withdrawnStudy.id, 2),
    ]);
    const foreignPlan = await createPlannedVisit(foreignStudy.id, 1);
    const activity = await request(api())
      .post(
        `/studies/${activeStudy.id}/visits/${activePlans[3]!.id}/activities`,
      )
      .set('Authorization', bearer(researcherToken))
      .send({ name: 'Avaliação fictícia', type: 'Exame' })
      .expect(201);
    const activeFuture = await insertScheduledVisit(
      active.participationId,
      activePlans[0]!.id,
      '2030-01-15T12:00:01.000Z',
      'Agendada',
    );
    await insertScheduledVisit(
      active.participationId,
      activePlans[1]!.id,
      '2030-01-15T11:59:59.000Z',
      'Agendada',
    );
    await insertScheduledVisit(
      active.participationId,
      activePlans[2]!.id,
      '2030-01-15T12:00:00.000Z',
      'Agendada',
    );
    const realized = await insertScheduledVisit(
      active.participationId,
      activePlans[3]!.id,
      '2030-01-15T11:00:00.000Z',
      'Realizada',
    );
    await insertScheduledVisit(
      active.participationId,
      activePlans[4]!.id,
      '2030-01-15T10:00:00.000Z',
      'Ausente',
    );
    await insertScheduledVisit(
      active.participationId,
      activePlans[5]!.id,
      '2030-01-15T09:00:00.000Z',
      'Cancelada',
    );
    const foreignMismatch = await insertScheduledVisit(
      active.participationId,
      foreignPlan.id,
      '2030-01-15T13:00:00.000Z',
      'Agendada',
    );
    await insertScheduledVisit(
      otherInSameStudy.participationId,
      activePlans[6]!.id,
      '2030-01-15T12:30:00.000Z',
      'Agendada',
    );
    const withdrawnFuture = await insertScheduledVisit(
      withdrawn.participationId,
      withdrawnPlans[0]!.id,
      '2030-01-15T14:00:00.000Z',
      'Agendada',
    );
    await insertScheduledVisit(
      withdrawn.participationId,
      withdrawnPlans[1]!.id,
      '2030-01-15T11:00:00.000Z',
      'Agendada',
    );
    await insertScheduledVisit(
      foreign.participationId,
      foreignPlan.id,
      '2030-01-15T15:00:00.000Z',
      'Agendada',
    );

    await fixture.app.get(DatabaseService).query(
      `INSERT INTO resultados_avaliacao
         (id_visita, id_atividade, id_registrado_por, valor_ficticio)
       VALUES ($1, $2, $3, 'resultado fictício')`,
      [realized.id, activity.body.id, researcher.id],
    );

    const clock = fixture.app.get(ParticipantSelfServiceClock);
    const originalNow = clock.now.bind(clock);
    clock.now = () => fixedNow;
    try {
      await request(api())
        .get(`/me/visits?scope=upcoming&studyId=${activeStudy.id}`)
        .set('Authorization', bearer(participant.token))
        .expect(200)
        .expect(({ body }) => {
          expect(body.map((visit: { id: string }) => visit.id)).toEqual([
            activeFuture.id,
          ]);
          expect(body.map((visit: { id: string }) => visit.id)).not.toContain(
            foreignMismatch.id,
          );
          expect(body[0]).toMatchObject({
            studyId: activeStudy.id,
            status: 'Agendada',
            scheduledAt: '2030-01-15T12:00:01.000Z',
            realizedAt: null,
          });
        });

      await request(api())
        .get('/me/visits?scope=upcoming')
        .set('Authorization', bearer(participant.token))
        .expect(200)
        .expect(({ body }) => {
          expect(body.map((visit: { id: string }) => visit.id)).toEqual([
            activeFuture.id,
            withdrawnFuture.id,
          ]);
          expect(
            body.map(
              (visit: { participationId: string }) => visit.participationId,
            ),
          ).toEqual([active.participationId, withdrawn.participationId]);
          expect(body.map((visit: { id: string }) => visit.id)).not.toContain(
            foreignMismatch.id,
          );
        });

      await request(api())
        .get(`/me/visits?scope=history&studyId=${activeStudy.id}`)
        .set('Authorization', bearer(participant.token))
        .expect(200)
        .expect(({ body }) => {
          expect(body.map((visit: { status: string }) => visit.status)).toEqual(
            ['Realizada', 'Ausente', 'Cancelada'],
          );
          expect(
            body.map((visit: { scheduledAt: string }) => visit.scheduledAt),
          ).toEqual([
            '2030-01-15T11:00:00.000Z',
            '2030-01-15T10:00:00.000Z',
            '2030-01-15T09:00:00.000Z',
          ]);
          expect(body[0]).not.toHaveProperty('observation');
          expect(body[0]).not.toHaveProperty('results');
          expect(body[0]).not.toHaveProperty('email');
        });

      await request(api())
        .get(`/me/visits?scope=upcoming&studyId=${emptyStudy.id}`)
        .set('Authorization', bearer(participant.token))
        .expect(200)
        .expect(({ body }) => expect(body).toEqual([]));

      await request(api())
        .get(`/me/visits?scope=upcoming&studyId=${foreignStudy.id}`)
        .set('Authorization', bearer(participant.token))
        .expect(404)
        .expect(({ body }) =>
          expect(body.message).toBe(
            'Estudo não encontrado entre as suas participações.',
          ),
        );
    } finally {
      clock.now = originalNow;
    }
  });

  it('E09 e E10 exigem autenticação e perfil Participante e validam as queries', async () => {
    const participant = await createAccount('Participante');
    const study = await createStudy('E10 validação de query');
    const researcherAccount = await createAccount('Pesquisador');
    const adminAccount = await createAccount('Administrador');
    const coordinatorAccount = await createAccount('Coordenador');

    await request(api()).get('/me/studies').expect(401);
    await request(api())
      .get('/me/studies')
      .set('Authorization', bearer('token-inválido'))
      .expect(401);
    for (const token of [
      researcherAccount.token,
      adminAccount.token,
      coordinatorAccount.token,
    ]) {
      await request(api())
        .get('/me/studies')
        .set('Authorization', bearer(token))
        .expect(403);
      await request(api())
        .get('/me/visits?scope=history')
        .set('Authorization', bearer(token))
        .expect(403);
    }

    await request(api())
      .get('/me/visits')
      .set('Authorization', bearer(participant.token))
      .expect(400);
    await request(api())
      .get('/me/visits?scope=recent')
      .set('Authorization', bearer(participant.token))
      .expect(400);
    for (const key of ['userId', 'candidateId', 'participationId']) {
      await request(api())
        .get(`/me/studies?${key}=00000000-0000-4000-8000-000000000001`)
        .set('Authorization', bearer(participant.token))
        .expect(400);
    }
    await request(api())
      .get('/me/visits?scope=history&studyId=nao-e-uuid')
      .set('Authorization', bearer(participant.token))
      .expect(400);
    for (const key of ['userId', 'candidateId', 'participationId']) {
      await request(api())
        .get(
          `/me/visits?scope=history&${key}=00000000-0000-4000-8000-000000000001`,
        )
        .set('Authorization', bearer(participant.token))
        .expect(400);
    }

    const database = fixture.app.get(DatabaseService);
    await database.query(
      `UPDATE usuarios SET status = 'Inativo' WHERE id_usuario = $1`,
      [participant.user.id],
    );
    try {
      await request(api())
        .get('/me/studies')
        .set('Authorization', bearer(participant.token))
        .expect(401);
      await request(api())
        .get(`/me/visits?scope=history&studyId=${study.id}`)
        .set('Authorization', bearer(participant.token))
        .expect(401);
    } finally {
      await database.query(
        `UPDATE usuarios SET status = 'Ativo' WHERE id_usuario = $1`,
        [participant.user.id],
      );
    }
  });
});
