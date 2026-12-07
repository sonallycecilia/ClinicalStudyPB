import { api, login } from '../support/rf05-rf11';
import type { Study } from '../support/rf05-rf11';

describe('Sprint 4: retirada e indicadores', () => {
  it('retorna os indicadores do estudo vazio e aplica as permissões', () => {
    login('researcher').then(({ accessToken }) => {
      api<Study>('POST', '/studies', accessToken, {
        title: `Cypress RF21 ${Date.now()}`,
        objective: 'Verificar os indicadores de um estudo de teste vazio.',
        startDate: '2020-01-01',
        endDate: '2099-12-31',
        participantLimit: 5,
        participantsLinked: 0,
      }).then(({ status, body }) => {
        expect(status).to.equal(201);
        const studyId = body.id;
        const path = `/studies/${studyId}/dashboard`;
        api('GET', path, accessToken).then(({ status, body }) => {
          expect(status).to.equal(200);
          expect(body).to.deep.equal({
            studyId, candidateCount: 0, includedCount: 0, availableSlots: 5,
            completedVisitCount: 0, pendingVisitCount: 0, withdrawalRatePercent: null,
          });
        });
        login('coordinator').then(({ accessToken: coordinator }) => {
          api('GET', path, coordinator).its('status').should('eq', 403);
        });
      });
    });
  });

  it('retorna 404 no relatório com um UUID sem estudo', () => {
    login('researcher').then(({ accessToken }) => {
      api('GET', '/studies/3fa85f64-5717-4562-b3fc-2c963f66afa6/report', accessToken)
        .its('status').should('eq', 404);
    });
  });

  it('exige sessão e perfil participante para solicitar retirada', () => {
    const path = '/me/participations/3fa85f64-5717-4562-b3fc-2c963f66afa6/withdrawal-requests';
    const body = { reason: 'Teste RF20' };
    api('POST', path, undefined, body).its('status').should('eq', 401);
    login('researcher').then(({ accessToken }) => {
      api('POST', path, accessToken, body).its('status').should('eq', 403);
    });
  });
});
