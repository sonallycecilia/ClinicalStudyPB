import {
  api, coordinatorFor, createCandidate, createParticipantAccount, createRecruitingStudy, login, missingId,
} from '../support/rf05-rf11';
import type { Candidate } from '../support/rf05-rf11';

describe('RF08 — cadastro de candidatos', () => {
  it('CT-RF08-01: cadastra candidato com dados válidos vinculado ao estudo selecionado', () => {
    login().then(({ accessToken }) => {
      createRecruitingStudy(accessToken).then((study) => {
        coordinatorFor(study.id).then(({ accessToken: coordinatorToken }) => {
          createCandidate(coordinatorToken, study.id, 'Candidato vinculado').then((candidate) => {
            expect(candidate).to.include({ studyId: study.id, name: 'Candidato vinculado' });
            expect(candidate.email).to.match(/@example\.test$/);
          });
        });
      });
    });
  });

  it('CT-RF08-02: lista candidatos por estudo sem incluir candidatos de outro estudo', () => {
    login().then(({ accessToken }) => {
      createRecruitingStudy(accessToken).then((study) => {
        createRecruitingStudy(accessToken).then((otherStudy) => {
          coordinatorFor(otherStudy.id).then(() => coordinatorFor(study.id)).then(({ accessToken: coordinatorToken }) => {
            createCandidate(coordinatorToken, study.id, 'Candidato do primeiro estudo').then((candidate) => {
              createCandidate(coordinatorToken, otherStudy.id, 'Candidato do segundo estudo').then((otherCandidate) => {
                api<Candidate[]>('GET', `/studies/${study.id}/candidates`, coordinatorToken).then(({ body }) => {
                  expect(body.map(({ id }) => id)).to.deep.equal([candidate.id]);
                  expect(body.every((item) => item.studyId === study.id)).to.equal(true);
                });
                api<Candidate[]>('GET', `/studies/${otherStudy.id}/candidates`, coordinatorToken)
                  .its('body.0.id').should('equal', otherCandidate.id);
              });
            });
          });
        });
      });
    });
  });

  it('CT-RF08-03: impede cadastro sem nome ou com e-mail inválido', () => {
    login().then(({ accessToken }) => {
      createRecruitingStudy(accessToken).then((study) => {
        coordinatorFor(study.id).then(({ accessToken: coordinatorToken }) => {
          createParticipantAccount('Candidato para validação').then((account) => {
            api('POST', `/studies/${study.id}/candidates`, coordinatorToken, {
              id_usuario: account.id, name: '   ',
            }).its('status').should('equal', 400);
            api('POST', `/studies/${study.id}/candidates`, coordinatorToken, {
              id_usuario: account.id, name: 'Candidato válido', email: 'email-invalido',
            }).its('status').should('equal', 400);
          });
        });
      });
    });
  });

  it('CT-RF08-04: impede cadastro de candidato em estudo inexistente', () => {
    login('coordinator').then(({ accessToken }) => {
      createParticipantAccount('Candidato em estudo inexistente').then((account) => {
        api('POST', `/studies/${missingId}/candidates`, accessToken, {
          id_usuario: account.id, name: 'Candidato',
        }).its('status').should('equal', 404);
      });
    });
  });

  it('CT-RF08-06: rejeita cadastro sem conta de Participante vinculada', () => {
    login().then(({ accessToken }) => {
      createRecruitingStudy(accessToken).then((study) => {
        coordinatorFor(study.id).then(({ accessToken: coordinatorToken }) => {
          api('POST', `/studies/${study.id}/candidates`, coordinatorToken, {
            name: 'Candidato sem conta', email: 'sem.conta@example.test',
          }).its('status').should('equal', 422);
        });
      });
    });
  });

  it('CT-RF08-05: bloqueia cadastro e consulta sem sessão ou sem autorização', () => {
    login().then(({ accessToken }) => {
      createRecruitingStudy(accessToken).then((study) => {
        api('GET', `/studies/${study.id}/candidates`).its('status').should('equal', 401);
        api('POST', `/studies/${study.id}/candidates`, undefined, { name: 'Candidato' })
          .its('status').should('equal', 401);
        login('administrator').then(({ accessToken: adminToken }) => {
          api('POST', `/studies/${study.id}/candidates`, adminToken, { name: 'Candidato' })
            .its('status').should('equal', 403);
        });
        // Desde b88197b o Pesquisador dono do estudo também não opera candidatos.
        api('POST', `/studies/${study.id}/candidates`, accessToken, { name: 'Candidato' })
          .its('status').should('equal', 403);
        // Coordenador ainda sem vínculo com o estudo (regra V4).
        login('coordinator').then(({ accessToken: coordinatorToken }) => {
          api('GET', `/studies/${study.id}/candidates`, coordinatorToken).its('status').should('equal', 403);
        });
      });
    });
  });
});
