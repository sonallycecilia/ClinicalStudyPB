/**
 * S4-QA-02 (Release 2, Sprint 4): fluxo E2E completo pela interface Web, com API e PostgreSQL reais.
 * Administrador cria a conta Participante → Pesquisador cria o estudo, critérios e visita prevista
 * → Coordenador cadastra o candidato com a conta, avalia, registra o consentimento, inclui,
 * agenda a visita e registra a realização. Todas as escritas passam pela interface; a API é usada
 * só para leituras (GET) de conferência da persistência.
 * Complementa rf12-rf13-agendamento-situacao.cy.ts, que prepara os dados pela API.
 */
import { accounts, api, login } from '../support/rf05-rf11';

type Role = 'administrator' | 'researcher' | 'coordinator';

const landing: Record<Role, string> = {
  administrator: '/usuarios',
  researcher: '/estudos',
  coordinator: '/coordenador/painel',
};

const pad = (value: number) => String(value).padStart(2, '0');
const localDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const localDateTime = (date: Date) => `${localDate(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

// Data e hora no passado recente, sem voltar para o dia anterior (a visita não pode ser anterior à inclusão).
function recentPastDateTime(): string {
  const now = new Date();
  const candidate = new Date(now.getTime() - 2 * 60_000);
  if (localDate(candidate) !== localDate(now)) return `${localDate(now)}T00:00`;
  return localDateTime(candidate);
}

function uiLogin(role: Role, credentials: { email: string; password: string } = accounts[role]) {
  cy.visit('/login', {
    onBeforeLoad(window) {
      window.localStorage.clear();
      window.sessionStorage.clear();
    },
  });
  cy.get('input[autocomplete="username"]').type(credentials.email);
  cy.get('input[autocomplete="current-password"]').type(credentials.password, { log: false });
  cy.contains('button', 'Entrar').click();
  cy.location('pathname', { timeout: 10000 }).should('eq', landing[role]);
}

function openStudyDetails(title: string) {
  cy.get('input[placeholder="Buscar estudo..."]', { timeout: 10000 }).clear().type(title);
  cy.contains('.study-card', title).within(() => {
    cy.get('button[aria-label^="Ações de"]').click();
  });
  cy.contains('button', 'Ver detalhes').click();
  cy.contains('h1', title).should('be.visible');
}

function openCandidateDetails(studyTitle: string, candidateName: string) {
  cy.contains('label', 'Filtrar por estudo', { timeout: 10000 }).find('select').select(studyTitle);
  cy.contains('table[aria-label="Candidatos do estudo"] tbody tr', candidateName, { timeout: 10000 }).within(() => {
    cy.contains('button', 'Detalhes').click();
  });
  cy.get('[role="dialog"]').should('contain.text', 'Detalhes do candidato').and('contain.text', candidateName);
}

describe('S4-QA-02 — fluxo E2E completo da conta à visita Realizada (Web + API + PostgreSQL)', () => {
  it('cria conta, estudo, critérios, visita prevista e candidato, avalia, consente, inclui, agenda, registra Realizada e confirma a persistência', () => {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 100000)}`;
    const participant = {
      name: `Participante S4-QA-02 ${suffix}`,
      email: `s4qa02.${suffix}@example.test`,
      password: `S4qa02-${suffix}!`,
    };
    const studyTitle = `S4-QA-02 Estudo ${suffix}`;
    const inclusionCriterion = `Inclusão S4-QA-02 ${suffix}`;
    const exclusionCriterion = `Exclusão S4-QA-02 ${suffix}`;
    const plannedVisitName = `Visita inicial S4-QA-02 ${suffix}`;
    const activityName = `Aferição S4-QA-02 ${suffix}`;
    const termVersion = 'termo-simulado-s4-qa-02-v1';
    const ids = { account: '', study: '', inclusion: '', exclusion: '', plannedVisit: '', candidate: '', participation: '', scheduledVisit: '' };
    let coordinatorId = '';
    let realizedAtSent = '';

    // Etapa 1 — Administrador cria a conta Participante pela tela de usuários.
    uiLogin('administrator');
    cy.contains('h1', 'Administração de usuários').should('be.visible');
    cy.intercept('POST', '**/users').as('createUser');
    cy.contains('button', 'Novo usuário').click();
    cy.get('[role="dialog"]').should('be.visible').within(() => {
      cy.contains('label', 'Nome completo').find('input').type(participant.name);
      cy.contains('label', 'E-mail').find('input').type(participant.email);
      cy.contains('label', 'Telefone').find('input').type('(83) 91234-5678');
      cy.get('input[autocomplete="new-password"]').type(participant.password, { log: false });
      cy.contains('label', 'Perfil de acesso').find('select').select('Participante');
      cy.contains('button', 'Cadastrar usuário').click();
    });
    cy.wait('@createUser').then(({ request, response }) => {
      expect(request.body.role, 'perfil enviado').to.equal('Participante');
      expect(response?.statusCode, 'POST /users').to.equal(201);
      expect(response?.body).to.include({ email: participant.email, role: 'Participante', status: 'Ativo' });
      ids.account = response?.body.id;
    });
    cy.contains('[role="status"]', 'Usuário cadastrado com sucesso.').should('be.visible');
    cy.contains('tr', participant.email).should('contain.text', participant.name).and('contain.text', 'Participante');
    cy.reload();
    cy.get('input[placeholder="Buscar por nome ou e-mail"]', { timeout: 10000 }).type(participant.email);
    cy.contains('tr', participant.email).should('contain.text', participant.name).and('contain.text', 'Ativo');

    // Etapa 2 — Pesquisador cria o estudo com um critério de inclusão e um de exclusão.
    uiLogin('researcher');
    cy.contains('h2', 'Meus estudos', { timeout: 10000 }).should('be.visible');
    cy.intercept('POST', '**/studies').as('createStudy');
    cy.intercept('POST', '**/studies/*/criteria').as('createCriterion');
    cy.contains('button', 'Cadastrar estudo').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Título do estudo').find('input').type(studyTitle);
      cy.contains('label', 'Objetivo').find('input').type('Validar o fluxo completo de recrutamento e visitas pela interface Web.');
      cy.contains('label', 'Data de início').find('input').clear().type(localDate(new Date()));
      cy.contains('label', 'Data de término').find('input').clear().type('2099-12-31');
      cy.contains('label', 'Limite de participantes').find('input').clear().type('5');
      cy.contains('label', 'Participantes já vinculados').find('input').clear().type('0');
      cy.contains('h4', 'Critérios de inclusão').closest('article').within(() => {
        cy.contains('label', 'Novo critério de inclusão').find('textarea').type(inclusionCriterion);
        cy.contains('button', '+ Adicionar critério').click();
        cy.contains(inclusionCriterion).should('be.visible');
      });
      cy.contains('h4', 'Critérios de exclusão').closest('article').within(() => {
        cy.contains('label', 'Novo critério de exclusão').find('textarea').type(exclusionCriterion);
        cy.contains('button', '+ Adicionar critério').click();
        cy.contains(exclusionCriterion).should('be.visible');
      });
      cy.contains('button', 'Cadastrar estudo').click();
    });
    cy.wait('@createStudy').then(({ response }) => {
      expect(response?.statusCode, 'POST /studies').to.equal(201);
      expect(response?.body).to.include({ title: studyTitle, participantLimit: 5, participantsLinked: 0 });
      ids.study = response?.body.id;
    });
    for (let index = 0; index < 2; index += 1) {
      cy.wait('@createCriterion').then(({ response }) => {
        expect(response?.statusCode, 'POST critério').to.equal(201);
        expect(response?.body.studyId).to.equal(ids.study);
        if (response?.body.type === 'Inclusão') ids.inclusion = response.body.id;
        else ids.exclusion = response?.body.id;
      });
    }
    cy.get('[role="dialog"]').should('contain.text', 'Estudo cadastrado com sucesso!').and('contain.text', studyTitle);
    cy.get('[role="dialog"]').contains('button', 'Ver estudos').click();

    // Etapa 3 — visita prevista com atividade e transição para Recrutamento pela interface.
    openStudyDetails(studyTitle);
    cy.contains('h3', 'Critérios de inclusão').closest('article').should('contain.text', inclusionCriterion);
    cy.contains('h3', 'Critérios de exclusão').closest('article').should('contain.text', exclusionCriterion);
    cy.intercept('POST', '**/studies/*/visits').as('createPlannedVisit');
    cy.contains('button', '+ Cadastrar visita').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Nome da visita').find('input').type(plannedVisitName);
      cy.contains('label', 'Descrição da visita').find('textarea').type('Primeira visita após a inclusão.');
      cy.contains('button', '+ Adicionar atividade').click();
      cy.get('fieldset[aria-label="Atividade 1"]').within(() => {
        cy.contains('label', 'Nome da atividade').find('input').type(activityName);
        cy.contains('label', 'Tipo').find('input').type('Exame');
      });
      cy.contains('button', 'Cadastrar visita').click();
    });
    cy.wait('@createPlannedVisit').then(({ response }) => {
      expect(response?.statusCode, 'POST visita prevista').to.equal(201);
      expect(response?.body).to.include({ studyId: ids.study, name: plannedVisitName, order: 1 });
      ids.plannedVisit = response?.body.id;
    });
    cy.contains('[role="status"]', 'Visita cadastrada com sucesso.').should('be.visible');
    cy.contains('article.study-criteria-group', plannedVisitName).should('contain.text', activityName);

    cy.intercept('PATCH', '**/studies/*/status').as('changeStatus');
    cy.contains('button', 'Alterar estado').click();
    cy.get('[role="dialog"]').contains('button', 'Confirmar alteração').click();
    cy.wait('@changeStatus').then(({ response }) => {
      expect(response?.statusCode, 'PATCH status').to.equal(200);
      expect(response?.body.status).to.equal('recrutamento');
    });
    cy.get('.study-detail-hero').contains('.study-status', 'Recrutamento').should('be.visible');

    cy.reload();
    openStudyDetails(studyTitle);
    cy.get('.study-detail-hero').contains('.study-status', 'Recrutamento').should('be.visible');
    cy.contains('h3', 'Critérios de inclusão').closest('article').should('contain.text', inclusionCriterion);
    cy.contains('h3', 'Critérios de exclusão').closest('article').should('contain.text', exclusionCriterion);
    cy.contains('article.study-criteria-group', plannedVisitName).should('contain.text', activityName);

    // Etapa 4 — Coordenador cadastra o candidato escolhendo a conta criada na etapa 1.
    login('coordinator').then(({ user }) => {
      coordinatorId = user.id;
      expect(coordinatorId, 'id do Coordenador').to.be.a('string').and.not.be.empty;
    });
    uiLogin('coordinator');
    cy.visit('/coordenador/candidatos');
    cy.contains('h1', 'Candidatos e participantes').should('be.visible');
    cy.intercept('POST', '**/studies/*/candidates').as('createCandidate');
    cy.contains('button', 'Novo candidato').click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('#candidate-userId').should('be.enabled').then(() => {
        cy.get('#candidate-userId').select(ids.account);
      });
      cy.get('#candidate-userId option:selected').should('contain.text', participant.name).and('contain.text', participant.email);
      // Nome e e-mail vêm da conta escolhida e são somente leitura (S3C-W2-01, D03).
      cy.get('#candidate-name').should('have.value', participant.name).and('have.attr', 'readonly');
      cy.get('#candidate-studyId').should('be.enabled').select(studyTitle);
      cy.get('#candidate-email').should('have.value', participant.email).and('have.attr', 'readonly');
      cy.contains('button', 'Cadastrar candidato').click();
    });
    cy.wait('@createCandidate').then(({ request, response }) => {
      expect(request.body.id_usuario, 'conta enviada').to.equal(ids.account);
      expect(response?.statusCode, 'POST candidato').to.equal(201);
      expect(response?.body).to.include({ studyId: ids.study, id_usuario: ids.account, name: participant.name, status: 'Em avaliação' });
      ids.candidate = response?.body.id;
    });
    cy.contains('[role="status"]', 'Candidato cadastrado com sucesso!').should('be.visible');
    cy.reload();
    cy.contains('h1', 'Candidatos e participantes').should('be.visible');
    cy.contains('label', 'Filtrar por estudo', { timeout: 10000 }).find('select').select(studyTitle);
    cy.contains('table[aria-label="Candidatos do estudo"] tbody tr', participant.name)
      .should('contain.text', studyTitle).and('contain.text', 'Em avaliação');

    // Etapa 5 — avaliação de elegibilidade: inclusão Atende, exclusão Não atende.
    openCandidateDetails(studyTitle, participant.name);
    cy.intercept('POST', '**/candidates/*/eligibility-assessments').as('assess');
    cy.get('[role="dialog"]').contains('button', 'Avaliar elegibilidade').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('fieldset', inclusionCriterion).contains('label', 'Atende').find('input[type="radio"]').check();
      cy.contains('fieldset', exclusionCriterion).contains('label', 'Não atende').find('input[type="radio"]').check();
      cy.contains('button', 'Registrar avaliação').click();
    });
    cy.wait('@assess').then(({ response }) => {
      expect(response?.statusCode, 'POST avaliação').to.equal(201);
      expect(response?.body).to.include({ candidateId: ids.candidate, studyId: ids.study, status: 'Elegível' });
      expect(response?.body.evaluations).to.have.length(2);
    });
    cy.get('[role="dialog"]').should('contain.text', 'Avaliação registrada com sucesso!').and('contain.text', 'Elegível');

    // Etapa 6 — consentimento simulado Registrado.
    cy.intercept('POST', '**/candidates/*/consents').as('consent');
    cy.get('[role="dialog"]').contains('button', 'Registrar consentimento').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Registrado').find('input[type="radio"]').check();
      cy.contains('label', 'Versão do termo simulado').invoke('attr', 'for').then((id) => {
        cy.get(`#${id}`).type(termVersion);
      });
      cy.contains('label', 'Observações (opcional)').invoke('attr', 'for').then((id) => {
        cy.get(`#${id}`).type('Registro acadêmico simulado do teste S4-QA-02.');
      });
      cy.contains('button', 'Registrar consentimento').click();
    });
    cy.wait('@consent').then(({ response }) => {
      expect(response?.statusCode, 'POST consentimento').to.equal(201);
      expect(response?.body).to.include({ candidateId: ids.candidate, studyId: ids.study, status: 'Registrado', termVersion, registrarId: coordinatorId });
    });
    cy.get('[role="dialog"]').should('contain.text', 'Consentimento simulado registrado com sucesso!');

    // Etapa 7 — inclusão.
    cy.intercept('POST', '**/candidates/*/include').as('include');
    cy.get('[role="dialog"]').contains('button', 'Incluir participante').click();
    cy.get('[role="dialog"]').contains('button', 'Confirmar inclusão').click();
    cy.wait('@include').then(({ response }) => {
      expect(response?.statusCode, 'POST inclusão').to.equal(201);
      expect(response?.body).to.include({ candidateId: ids.candidate, studyId: ids.study, participationStatus: 'Ativo', participantsLinked: 1, participantLimit: 5 });
      ids.participation = response?.body.participationId;
    });
    // Após a inclusão o modal volta aos detalhes com o aviso; o contador é conferido na resposta e no GET final.
    cy.contains('[role="dialog"] [role="status"]', 'Participante incluído com sucesso!').should('be.visible');
    cy.get('[role="dialog"]').should('contain.text', 'Incluído');
    cy.get('[role="dialog"]').contains('button', 'Incluir participante').should('be.disabled');
    cy.get('[role="dialog"] button[aria-label="Fechar"]').click();
    cy.reload();
    cy.contains('label', 'Filtrar por estudo', { timeout: 10000 }).find('select').select(studyTitle);
    cy.contains('table[aria-label="Candidatos do estudo"] tbody tr', participant.name).should('contain.text', 'Incluído');

    // Etapa 8 — agendamento da visita na página de visitas do Coordenador.
    const scheduledAt = recentPastDateTime();
    cy.get('nav[aria-label="Menu do perfil Coordenador"]').contains('a', 'Visitas e avaliações').click();
    cy.location('pathname').should('eq', '/coordenador/visitas');
    cy.contains('h1', 'Visitas e avaliações').should('be.visible');
    cy.intercept('POST', '**/studies/*/scheduled-visits').as('schedule');
    cy.contains('button', 'Agendar visita').click();
    cy.get('[role="dialog"]').within(() => {
      cy.get('#schedule-study').select(studyTitle);
      cy.get('#schedule-participant').should('be.enabled').select(participant.name);
      cy.get('#schedule-planned-visit').should('be.enabled').select(`1. ${plannedVisitName}`);
      cy.get('#schedule-date').type(scheduledAt);
      cy.contains('button', 'Agendar visita').click();
    });
    cy.wait('@schedule').then(({ response }) => {
      expect(response?.statusCode, 'POST agendamento').to.equal(201);
      expect(response?.body).to.include({ studyId: ids.study, participationId: ids.participation, plannedVisitId: ids.plannedVisit, status: 'Agendada' });
      expect(response?.body.id).to.be.a('string');
      ids.scheduledVisit = response?.body.id;
    });
    cy.contains('[role="status"]', `Visita agendada com sucesso! ${participant.name} · ${plannedVisitName}`).should('be.visible');
    cy.contains('table[aria-label="Agenda de visitas"] tbody tr', participant.name)
      .should('contain.text', plannedVisitName).and('contain.text', 'Agendada');

    // Etapa 9 — situação Realizada com data e hora não futuras.
    cy.intercept('PATCH', '**/scheduled-visits/*/status').as('updateStatus');
    cy.contains('table[aria-label="Agenda de visitas"] tbody tr', participant.name).within(() => {
      cy.contains('button', 'Atualizar situação').click();
    });
    cy.get('[role="dialog"]').within(() => {
      cy.get('input[type="radio"][value="Realizada"]').check();
      cy.get('#visit-status-realized-at').clear().type(scheduledAt);
      cy.contains('button', 'Confirmar situação').click();
    });
    cy.wait('@updateStatus').then(({ request, response }) => {
      realizedAtSent = request.body.realizedAt;
      expect(response?.statusCode, 'PATCH situação').to.equal(200);
      expect(response?.body).to.include({ id: ids.scheduledVisit, status: 'Realizada' });
      expect(response?.body.realizedAt).to.be.a('string');
    });
    cy.contains('[role="status"]', `Situação atualizada para “Realizada”: ${participant.name} · ${plannedVisitName}`).should('be.visible');

    // Persistência pela interface, depois de recarregar.
    cy.reload();
    cy.contains('h1', 'Visitas e avaliações').should('be.visible');
    cy.contains('table[aria-label="Agenda de visitas"] tbody tr', participant.name, { timeout: 10000 })
      .should('contain.text', plannedVisitName).and('contain.text', 'Realizada');

    // Persistência pela API (somente GET).
    cy.then(() => {
      login('administrator').then(({ accessToken }) => {
        api<{ id: string; role: string; status: string; email: string }>('GET', `/users/${ids.account}`, accessToken).then(({ status, body }) => {
          expect(status, 'GET /users/:id').to.equal(200);
          expect(body).to.include({ id: ids.account, email: participant.email, role: 'Participante', status: 'Ativo' });
        });
      });
      login('researcher').then(({ accessToken }) => {
        api<{ status: string; participantsLinked: number; participantLimit: number }>('GET', `/studies/${ids.study}`, accessToken).then(({ status, body }) => {
          expect(status, 'GET /studies/:id').to.equal(200);
          expect(body).to.include({ status: 'recrutamento', participantsLinked: 1, participantLimit: 5 });
        });
        api<{ id: string; type: string; active: boolean }[]>('GET', `/studies/${ids.study}/criteria`, accessToken).then(({ status, body }) => {
          expect(status, 'GET criteria').to.equal(200);
          expect(body.map((item) => item.type).sort()).to.deep.equal(['Exclusão', 'Inclusão']);
        });
        api<{ id: string; name: string }[]>('GET', `/studies/${ids.study}/visits`, accessToken).then(({ status, body }) => {
          expect(status, 'GET visits').to.equal(200);
          expect(body.map((item) => item.id)).to.deep.equal([ids.plannedVisit]);
        });
      });
      login('coordinator').then(({ accessToken }) => {
        const candidatePath = `/studies/${ids.study}/candidates/${ids.candidate}`;
        api<{ id: string; id_usuario: string; status: string }[]>('GET', `/studies/${ids.study}/candidates`, accessToken).then(({ status, body }) => {
          expect(status, 'GET candidates').to.equal(200);
          expect(body.find((item) => item.id === ids.candidate)).to.include({ id_usuario: ids.account, status: 'Incluído' });
        });
        // O campo status desta consulta acompanha a situação atual do candidato (Incluído após a inclusão);
        // a avaliação persistida é conferida pelas respostas de cada critério.
        api<{ status: string; evaluations: { criterionId: string; result: string }[] }>('GET', `${candidatePath}/eligibility-assessments`, accessToken).then(({ status, body }) => {
          expect(status, 'GET avaliação').to.equal(200);
          expect(body.status).to.equal('Incluído');
          const results = Object.fromEntries(body.evaluations.map((item) => [item.criterionId, item.result]));
          expect(results).to.deep.equal({ [ids.inclusion]: 'Atende', [ids.exclusion]: 'Não atende' });
        });
        api<{ status: string; termVersion: string; registrarId: string }>('GET', `${candidatePath}/consents`, accessToken).then(({ status, body }) => {
          expect(status, 'GET consentimento').to.equal(200);
          expect(body).to.include({ status: 'Registrado', termVersion, registrarId: coordinatorId });
        });
        api<{ participationId: string; candidateId: string; participationStatus: string }[]>('GET', `/studies/${ids.study}/participants?status=Ativo`, accessToken).then(({ status, body }) => {
          expect(status, 'GET participants').to.equal(200);
          expect(body.find((item) => item.participationId === ids.participation)).to.include({ candidateId: ids.candidate, participationStatus: 'Ativo' });
        });
        api<{ id: string; status: string; realizedAt: string | null; participationId: string; plannedVisitId: string }[]>('GET', `/studies/${ids.study}/scheduled-visits`, accessToken).then(({ status, body }) => {
          expect(status, 'GET scheduled-visits').to.equal(200);
          const visit = body.find((item) => item.id === ids.scheduledVisit);
          expect(visit).to.include({ status: 'Realizada', participationId: ids.participation, plannedVisitId: ids.plannedVisit });
          expect(visit?.realizedAt, 'data de realização').to.be.a('string');
          expect(new Date(visit!.realizedAt!).getTime()).to.equal(new Date(realizedAtSent).getTime());
        });
      });
    });
  });
});
