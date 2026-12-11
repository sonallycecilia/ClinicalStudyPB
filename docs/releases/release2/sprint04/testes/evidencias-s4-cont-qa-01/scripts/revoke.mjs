import { readFileSync } from 'node:fs';
const r = JSON.parse(readFileSync('resultado-api.json', 'utf8'));
const [action] = process.argv.slice(2);
const j = async (m, p, t, b) => { const x = await fetch(r.apiUrl + p, { method: m, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { status: x.status, body: await x.json().catch(() => null) }; };
const t = (await j('POST', '/auth/login', null, { email: 'ana.souza@clinicalstudypb.test', password: process.env.ADMIN_PASSWORD })).body.accessToken;
const A = r.studies.A.id, c1 = r.accounts.c1.id;
const res = action === 'remove' ? await j('DELETE', `/studies/${A}/coordinators?expectedCoordinatorId=${c1}`, t) : await j('PUT', `/studies/${A}/coordinators/${c1}?expectedCoordinatorId=none`, t);
console.log(action, res.status, JSON.stringify(res.body?.coordinator === null ? null : res.body?.coordinator?.name));
