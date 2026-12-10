/**
 * Fluxos de critérios e visitas no browser com a API e o PostgreSQL reais.
 */
const API_URL = Cypress.expose('apiUrl') ?? 'http://localhost:3000';
const researcherEmail = 'marina.costa@clinicalstudypb.test';
const researcherPassword = 'Demo123!';

function loginAsResearcher() {
  cy.request({ url: `${API_URL}/`, failOnStatusCode: false }).its('status').should('eq', 200);
  cy.visit('/login', {
    onBeforeLoad(window) {
      window.localStorage.clear();
      window.sessionStorage.clear();
    },
  });
  cy.get('input[autocomplete="username"]').type(researcherEmail);
  cy.get('input[autocomplete="current-password"]').type(researcherPassword, { log: false });
  cy.contains('button', 'Entrar').click();
  cy.location('pathname', { timeout: 10000 }).should('eq', '/estudos');
  cy.contains('h2', 'Meus estudos', { timeout: 10000 }).should('be.visible');
}

function fillStudyForm(title: string) {
  cy.get('[role="dialog"]').within(() => {
    cy.contains('label', 'Título do estudo').find('input').clear().type(title);
    cy.contains('label', 'Objetivo').find('input').clear().type(
      'Validar critérios e visitas previstas com persistência no PostgreSQL.',
    );
    cy.contains('label', 'Pesquisador responsável').find('select')
      .should('be.disabled').and('have.value', 'Marina Costa');
    cy.contains('label', 'Data de início').find('input').clear().type('2099-01-10');
    cy.contains('label', 'Data de término').find('input').clear().type('2099-02-10');
    cy.contains('label', 'Limite de participantes').find('input').clear().type('30');
    cy.contains('label', 'Participantes já vinculados').find('input').clear().type('0');
  });
}

function openStudyDetails(title: string) {
  cy.contains('.study-card', title).within(() => {
    cy.get('button[aria-label^="Ações de"]').click();
  });
  cy.contains('button', 'Ver detalhes').click();
  cy.contains('h1', title).should('be.visible');
}

describe('RF05 e RF06 — critérios, visitas e atividades', () => {
  beforeEach(() => loginAsResearcher());

  it('CYP-RF05-06-01 — cadastra, edita e consulta critérios persistidos no backend', () => {
    const title = `Estudo Cypress com critérios ${Date.now()}`;
    const originalCriterion = `Participante com idade mínima ${Date.now()}`;
    const updatedCriterion = `${originalCriterion} confirmado`;

    cy.contains('button', 'Cadastrar estudo').click();
    fillStudyForm(title);
    cy.get('[role="dialog"]').contains('button', 'Cadastrar estudo').click();
    cy.get('[role="dialog"]').contains('button', 'Ver estudos').click();

    cy.contains('.study-card', title).within(() => {
      cy.get('button[aria-label^="Ações de"]').click();
    });
    cy.contains('button', 'Editar estudo').click();
    cy.contains('h4', 'Critérios de inclusão').closest('article').within(() => {
      cy.contains('.study-empty-state', 'Nenhum critério de inclusão adicionado.').should('be.visible');
      cy.contains('label', 'Novo critério de inclusão').find('textarea').type(originalCriterion);
      cy.contains('button', '+ Adicionar critério').click();
      cy.contains(originalCriterion).should('be.visible');
    });
    cy.get('[role="dialog"]').contains('button', 'Salvar alterações').click();
    cy.contains('[role="status"]', 'Estudo e critérios atualizados com sucesso.').should('be.visible');

    openStudyDetails(title);
    cy.contains('h3', 'Critérios de inclusão').closest('article').should('contain.text', originalCriterion);

    cy.contains('button', 'Editar estudo').click();
    cy.get(`[aria-label="Editar critério: ${originalCriterion}"]`).click();
    cy.contains('label', 'Editar critério de inclusão').find('textarea')
      .clear().type(updatedCriterion);
    cy.contains('button', 'Salvar critério').click();
    cy.get('[role="dialog"]').contains('button', 'Salvar alterações').click();
    cy.contains('h3', 'Critérios de inclusão').closest('article')
      .find('.study-criteria-item p').should('have.text', updatedCriterion);

    cy.reload();
    cy.get('input[placeholder="Buscar estudo..."]').type(title);
    openStudyDetails(title);
    cy.contains('h3', 'Critérios de inclusão').closest('article')
      .find('.study-criteria-item p').should('have.text', updatedCriterion);
  });

  it('CYP-RF06-07-01 — persiste visitas e atividades, valida ordem e bloqueia alterações após encerramento', () => {
    const title = `Estudo Cypress com visitas ${Date.now()}`;
    const visitName = `Visita inicial ${Date.now()}`;
    const activityName = `Coleta clínica ${Date.now()}`;

    cy.contains('button', 'Cadastrar estudo').click();
    fillStudyForm(title);
    cy.get('[role="dialog"]').contains('button', 'Cadastrar estudo').click();
    cy.get('[role="dialog"]').contains('button', 'Ver estudos').click();
    openStudyDetails(title);
    cy.contains('button', '+ Cadastrar visita').click();

    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Nome da visita').find('input').type(visitName);
      cy.contains('label', 'Descrição da visita').find('textarea').type('Consulta prevista após a inclusão.');
      cy.contains('button', '+ Adicionar atividade').click();
      cy.get('fieldset[aria-label="Atividade 1"]').within(() => {
        cy.contains('label', 'Nome da atividade').find('input').type(activityName);
        cy.contains('label', 'Tipo').find('input').type('Exame');
        cy.contains('label', 'Descrição da atividade').find('textarea').type('Registrar sinais vitais.');
      });
      cy.contains('button', 'Cadastrar visita').click();
    });

    cy.contains('[role="status"]', 'Visita cadastrada com sucesso.').should('be.visible');
    cy.contains('article.study-criteria-group', visitName).should('contain.text', 'Consulta prevista após a inclusão.');
    cy.contains('article.study-criteria-group', visitName)
      .should('contain.text', activityName)
      .and('contain.text', 'Exame')
      .and('contain.text', 'Registrar sinais vitais.');

    cy.contains('button', '+ Cadastrar visita').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Nome da visita').find('input').type('Tentativa com ordem repetida');
      cy.contains('label', 'Ordem').find('input').clear().type('1');
      cy.contains('button', 'Cadastrar visita').click();
      cy.get('[role="alert"]').should('contain.text', 'Já existe uma visita com essa ordem neste estudo.');
      cy.contains('button', 'Cancelar').click();
    });

    cy.window().then((window) => {
      const session = JSON.parse(window.localStorage.getItem('clinicalstudy.session') ?? '{}') as { accessToken?: string };
      expect(session.accessToken).to.be.a('string');
      return cy.request({
        method: 'GET',
        url: `${API_URL}/studies`,
        headers: { Authorization: `Bearer ${session.accessToken}` },
      }).then(({ body }) => {
        const study = (body as { id: string; title: string }[]).find((item) => item.title === title);
        expect(study, 'study created by this test').to.exist;
        return { accessToken: session.accessToken as string, studyId: study!.id };
      });
    }).then(({ accessToken, studyId }) => {
      cy.request({
        method: 'POST',
        url: `${API_URL}/studies/${studyId}/visits`,
        headers: { Authorization: `Bearer ${accessToken}` },
        body: { name: 'Duplicata via API', order: 1 },
        failOnStatusCode: false,
      }).then((response) => {
        expect(response.status).to.equal(409);
        expect(response.body.message).to.equal('Já existe uma visita com essa ordem neste estudo.');
      });
    });

    for (const status of ['Recrutamento', 'Execução', 'Encerrado']) {
      cy.contains('button', 'Alterar estado').click();
      cy.get('[role="dialog"]').contains('button', 'Confirmar alteração').click();
      cy.get('.study-detail-hero').contains('.study-status', status).should('be.visible');
    }

    cy.contains('button', '+ Cadastrar visita').should('not.exist');
    cy.window().then((window) => {
      const session = JSON.parse(window.localStorage.getItem('clinicalstudy.session') ?? '{}') as { accessToken?: string };
      return cy.request({
        method: 'GET',
        url: `${API_URL}/studies`,
        headers: { Authorization: `Bearer ${session.accessToken}` },
      }).then(({ body }) => {
        const study = (body as { id: string; title: string }[]).find((item) => item.title === title);
        expect(study, 'study created by this test').to.exist;
        return cy.request({
          method: 'POST',
          url: `${API_URL}/studies/${study!.id}/visits`,
          headers: { Authorization: `Bearer ${session.accessToken}` },
          body: { name: 'Visita após encerramento', order: 2 },
          failOnStatusCode: false,
        });
      });
    }).then((response) => {
      expect(response.status).to.equal(400);
      expect(response.body.message).to.equal('Não é possível alterar um estudo encerrado.');
    });
  });

  it('CYP-S3C-W1-02 — adiciona atividade a visita existente e mantém as anteriores após recarga', () => {
    const title = `Estudo Cypress atividade posterior ${Date.now()}`;
    const visitName = `Consulta inicial ${Date.now()}`;
    const firstActivity = `Coleta de sinais vitais ${Date.now()}`;
    const newActivity = `Questionário simulado ${Date.now()}`;

    cy.contains('button', 'Cadastrar estudo').click();
    fillStudyForm(title);
    cy.get('[role="dialog"]').contains('button', 'Cadastrar estudo').click();
    cy.get('[role="dialog"]').contains('button', 'Ver estudos').click();
    openStudyDetails(title);
    cy.contains('button', '+ Cadastrar visita').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Nome da visita').find('input').type(visitName);
      cy.contains('button', '+ Adicionar atividade').click();
      cy.get('fieldset[aria-label="Atividade 1"]').within(() => {
        cy.contains('label', 'Nome da atividade').find('input').type(firstActivity);
        cy.contains('label', 'Tipo').find('input').type('Exame');
      });
      cy.contains('button', 'Cadastrar visita').click();
    });
    cy.contains('[role="status"]', 'Visita cadastrada com sucesso.').should('be.visible');

    // Visita sem agendamento: a ação aparece na própria visita e o diálogo mostra as atividades anteriores.
    cy.intercept('POST', `${API_URL}/studies/*/visits/*/activities`).as('addActivity');
    cy.get(`button[aria-label="Adicionar atividade à visita ${visitName}"]`).click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('h2', 'Adicionar atividade à visita').should('be.visible');
      cy.contains(firstActivity).should('be.visible');
      cy.contains('button', 'Adicionar atividade').click();
      cy.contains('Este campo é obrigatório.').should('be.visible');
      cy.contains('label', 'Nome da atividade').find('input').type(newActivity);
      cy.contains('label', 'Tipo').find('input').type('Questionário');
      cy.contains('button', 'Adicionar atividade').click();
    });
    cy.wait('@addActivity').then(({ request, response }) => {
      expect(response?.statusCode).to.eq(201);
      expect(request.body).to.deep.equal({ name: newActivity, type: 'Questionário', description: null });
      expect(response?.body.visitId).to.be.a('string');
      expect(request.url).to.include(`/visits/${response?.body.visitId}/activities`);
    });
    cy.contains('[role="status"]', `Atividade adicionada à visita ${visitName}.`).should('be.visible');

    cy.reload();
    cy.contains('h2', 'Meus estudos', { timeout: 10000 }).should('be.visible');
    openStudyDetails(title);
    cy.get(`ul[aria-label="Atividades de ${visitName}"] li`).should('have.length', 2)
      .then((items) => {
        expect([...items].map((item) => item.querySelector('strong')?.textContent)).to.deep.equal([firstActivity, newActivity]);
      });
  });

  it('CYP-S3C-W1-03 — edita visita a partir dos dados gravados e mantém as atividades após recarga', () => {
    const title = `Estudo Cypress editar visita ${Date.now()}`;
    const visitName = `Consulta inicial ${Date.now()}`;
    const editedName = `Consulta de triagem ${Date.now()}`;
    const activity = `Coleta de sinais vitais ${Date.now()}`;

    cy.contains('button', 'Cadastrar estudo').click();
    fillStudyForm(title);
    cy.get('[role="dialog"]').contains('button', 'Cadastrar estudo').click();
    cy.get('[role="dialog"]').contains('button', 'Ver estudos').click();
    openStudyDetails(title);
    cy.contains('button', '+ Cadastrar visita').click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Nome da visita').find('input').type(visitName);
      cy.contains('label', 'Descrição da visita').find('textarea').type('Realizada após a inclusão.');
      cy.contains('button', '+ Adicionar atividade').click();
      cy.get('fieldset[aria-label="Atividade 1"]').within(() => {
        cy.contains('label', 'Nome da atividade').find('input').type(activity);
        cy.contains('label', 'Tipo').find('input').type('Exame');
      });
      cy.contains('button', 'Cadastrar visita').click();
    });
    cy.contains('[role="status"]', 'Visita cadastrada com sucesso.').should('be.visible');

    // O formulário parte dos dados gravados; um erro de validação não apaga o que foi digitado.
    cy.intercept('PATCH', `${API_URL}/studies/*/visits/*`).as('editVisit');
    cy.get(`button[aria-label="Editar visita ${visitName}"]`).click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('h2', 'Editar visita prevista').should('be.visible');
      cy.contains('label', 'Nome da visita').find('input').should('have.value', visitName);
      cy.contains('label', 'Ordem').find('input').should('have.value', '1');
      cy.contains('label', 'Descrição da visita').find('textarea').should('have.value', 'Realizada após a inclusão.');
      cy.contains(activity).should('be.visible');
      cy.contains('label', 'Intervalo (dias)').find('input').type('-3');
      cy.contains('label', 'Nome da visita').find('input').clear().type(editedName);
      cy.contains('button', 'Salvar alterações').click();
      cy.contains('Informe um número inteiro maior ou igual a 0.').should('be.visible');
      cy.contains('label', 'Nome da visita').find('input').should('have.value', editedName);
      cy.contains('label', 'Intervalo (dias)').find('input').clear().type('7');
      cy.contains('button', 'Salvar alterações').click();
    });
    cy.wait('@editVisit').then(({ request, response }) => {
      expect(response?.statusCode).to.eq(200);
      expect(request.body).to.deep.equal({ name: editedName, intervalDays: 7 });
    });
    cy.contains('[role="status"]', `Visita ${editedName} atualizada com sucesso.`).should('be.visible');

    cy.reload();
    cy.contains('h2', 'Meus estudos', { timeout: 10000 }).should('be.visible');
    openStudyDetails(title);
    cy.get(`ul[aria-label="Atividades de ${editedName}"] li`).should('have.length', 1).and('contain.text', activity);
    cy.get(`button[aria-label="Editar visita ${editedName}"]`).click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('label', 'Nome da visita').find('input').should('have.value', editedName);
      cy.contains('label', 'Intervalo (dias)').find('input').should('have.value', '7');
      cy.contains('button', 'Cancelar').click();
    });
  });
});
