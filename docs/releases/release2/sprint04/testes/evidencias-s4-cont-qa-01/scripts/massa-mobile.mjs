// Participante X1 em A (C1) e em B (C2), com uma visita futura em cada estudo.
import { readFileSync, writeFileSync } from 'node:fs';
const r = JSON.parse(readFileSync('resultado-api.json', 'utf8')); const PASS = readFileSync('userpass', 'utf8').trim();
const call = async (m, p, t, b) => { const x = await fetch(r.apiUrl + p, { method: m, headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) }, body: b ? JSON.stringify(b) : undefined }); const body = await x.json().catch(() => null); if (!x.ok) throw new Error(`${m} ${p} -> ${x.status} ${JSON.stringify(body?.message ?? '')}`); return body; };
const tok = async (e) => (await call('POST', '/auth/login', null, { email: e, password: PASS })).accessToken;
const c1 = await tok(r.accounts.c1.email), c2 = await tok(r.accounts.c2.email);
const x1 = r.accounts.x1; const day = (d) => { const x = new Date(Date.now() + d * 86400000); x.setUTCHours(13, 0, 0, 0); return x.toISOString(); };
const out = { x1: x1.email };
for (const [k, s, t, d] of [['A', r.studies.A.id, c1, 5], ['B', r.studies.B.id, c2, 7]]) {
  const crit = await call('GET', `/studies/${s}/criteria`, t); const planned = await call('GET', `/studies/${s}/visits`, t);
  const list = (x) => Array.isArray(x) ? x : x.items ?? x.data ?? [];
  const cand = await call('POST', `/studies/${s}/candidates`, t, { id_usuario: x1.id, name: x1.name, email: x1.email });
  await call('POST', `/studies/${s}/candidates/${cand.id}/eligibility-assessments`, t, { evaluations: list(crit).map((c) => ({ criterionId: c.id, result: c.type === 'Inclusão' ? 'Atende' : 'Não atende' })) });
  await call('POST', `/studies/${s}/candidates/${cand.id}/consents`, t, { status: 'Registrado', termVersion: 'termo-contqa-v1' });
  const inc = await call('POST', `/studies/${s}/candidates/${cand.id}/include`, t);
  const v = await call('POST', `/studies/${s}/scheduled-visits`, t, { participationId: inc.participationId, plannedVisitId: list(planned)[0].id, scheduledAt: day(d) });
  out[k] = { studyId: s, participationId: inc.participationId, visitId: v.id, scheduledAt: v.scheduledAt };
}
writeFileSync('massa-mobile.json', JSON.stringify(out, null, 2)); console.log(JSON.stringify({ A: out.A.scheduledAt, B: out.B.scheduledAt }));
