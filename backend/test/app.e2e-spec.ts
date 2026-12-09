import request from 'supertest';
import { databaseTestApp } from './database-test-app.js';
import { getCorsOptions } from '../src/cors.config.js';
describe('AppController (E2E)', () => {
  let fixture: Awaited<ReturnType<typeof databaseTestApp>>;
  beforeAll(async () => {
    fixture = await databaseTestApp((app) => app.enableCors(getCorsOptions()));
  });
  afterAll(async () => { await fixture?.app.close(); await fixture?.cleanup(); });
  it('/ (GET)', async () => { await request(fixture.app.getHttpServer()).get('/').expect(200).expect('Hello World!'); });
  it('permite preflight PUT e PATCH para a aplicação Web/Mobile', async () => {
    for (const method of ['PUT', 'PATCH']) {
      const response = await request(fixture.app.getHttpServer())
        .options('/')
        .set('Origin', 'http://localhost:5173')
        .set('Access-Control-Request-Method', method)
        .set('Access-Control-Request-Headers', 'authorization,content-type')
        .expect(204);
      expect(response.headers['access-control-allow-methods']).toContain(method);
    }
  });
});
