const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { createApp } = require('../src/app');

const cookie = `adoption_session=${'a'.repeat(64)}`;
const home = { housingType: 'apartment', areaPing: 25, hasBalconyOrYard: true, monthlyBudget: 3000, hasActivitySpace: null };
const created = { id: '1', animalId: 3, quizScore: 9, quizTotal: 10, homeSettings: home, submittedAt: '2026-12-10T05:00:00.000Z' };

/**
 * 假的 db：user 為登入者（null 表示訪客），insert 為 INSERT 的回傳列，
 * why 為申請沒成立時的原因查詢結果。
 */
function fixture({ user = { id: '7', role: 'member', quizPassed: true }, insert = [], why = {}, lookup } = {}) {
  const calls = [];
  const app = createApp({ query: async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes('JOIN users ON')) return { rows: user ? [user] : [] };
    if (sql.includes('INSERT INTO adoption_applications')) return { rows: insert };
    if (sql.includes('AS applied')) return { rows: [{ status: 'available', applied: false, hasQuiz: true, hasSettings: true, ...why }] };
    if (sql.includes('AS application')) return { rows: [lookup] };
    throw new Error('Unexpected SQL: ' + sql);
  } });
  return { api: request(app), calls };
}

test('guests, admins and malformed ids cannot apply', async () => {
  await fixture({ user: null }).api.post('/api/animals/3/applications').expect(401);
  await fixture({ user: { id: '1', role: 'admin', quizPassed: false } }).api
    .post('/api/animals/3/applications').set('Cookie', cookie).expect(403);
  await fixture().api.post('/api/animals/abc/applications').set('Cookie', cookie).expect(404);
});

test('a member who has not passed the quiz is told to pass it first', async () => {
  const { api, calls } = fixture({ user: { id: '7', role: 'member', quizPassed: false } });
  const res = await api.post('/api/animals/3/applications').set('Cookie', cookie).expect(403);
  assert.deepEqual(res.body, { code: 'quiz_required', message: '請先通過衛教測驗' });
  assert.equal(calls.some((c) => c.sql.includes('INSERT')), false);
});

test('a passed member applies with the quiz score and home settings snapshot', async () => {
  const { api, calls } = fixture({ insert: [created] });
  const res = await api.post('/api/animals/3/applications').set('Cookie', cookie)
    .send({ quizScore: 10, homeSettings: { monthlyBudget: 99999 } }).expect(201);
  assert.deepEqual(res.body, created);
  const insert = calls.find((c) => c.sql.includes('INSERT INTO adoption_applications'));
  // 申請人與動物只取自 session 和網址，請求內容裡的成績、居家條件一律忽略
  assert.deepEqual(insert.params, ['7', 3]);
  assert.match(insert.sql, /status = 'available' FOR SHARE/);
  assert.match(insert.sql, /ON CONFLICT \(user_id, animal_id\) DO NOTHING/);
});

test('explains why an application was not created', async () => {
  const cases = [
    [{ status: null }, 404, 'animal_not_found'],
    [{ status: 'removed' }, 404, 'animal_not_found'],
    [{ applied: true }, 409, 'already_applied'],
    [{ status: 'adopted' }, 409, 'animal_adopted'],
    [{ hasQuiz: false }, 403, 'quiz_required'],
    [{ hasSettings: false }, 409, 'home_settings_required'],
  ];
  for (const [why, status, code] of cases) {
    const res = await fixture({ why }).api.post('/api/animals/3/applications').set('Cookie', cookie).expect(status);
    assert.equal(res.body.code, code, JSON.stringify(why));
  }
  const adopted = await fixture({ why: { status: 'adopted' } }).api
    .post('/api/animals/3/applications').set('Cookie', cookie);
  assert.equal(adopted.body.message, '這隻動物已找到家');
});

test('reports the existing application and the snapshot preview', async () => {
  const { api } = fixture({ lookup: { application: created, quizScore: 9, quizTotal: 10, homeSettings: home } });
  const res = await api.get('/api/animals/3/application').set('Cookie', cookie).expect(200);
  assert.deepEqual(res.body, {
    application: created,
    preview: { quizPassed: true, quizScore: 9, quizTotal: 10, homeSettings: home },
  });
  assert.equal(res.headers['cache-control'], 'no-store');

  const none = await fixture({ lookup: { application: null, quizScore: null, quizTotal: null, homeSettings: null } })
    .api.get('/api/animals/3/application').set('Cookie', cookie).expect(200);
  assert.deepEqual(none.body.preview, { quizPassed: false, quizScore: null, quizTotal: null, homeSettings: null });
  await fixture({ user: null }).api.get('/api/animals/3/application').expect(401);
});

function adminFixture(role = 'admin') {
  const calls = [];
  const rows = [{ id: '2', applicantEmail: 'aming@example.com', animalId: 1, animalName: '豆豆', animalStatus: 'adopted' }];
  const app = createApp({ query: async (sql, params) => {
    calls.push({ sql, params });
    if (sql.includes('JOIN users ON')) return { rows: role ? [{ id: '1', role }] : [] };
    if (sql.includes('GROUP BY an.id')) return { rows: [{ id: 1, name: '豆豆', status: 'adopted', applicationCount: 1 }] };
    if (sql.includes('FROM adoption_applications ap')) return { rows };
    throw new Error('Unexpected SQL: ' + sql);
  } });
  return { api: request(app), calls };
}

test('only admins can list applications', async () => {
  await adminFixture(null).api.get('/api/admin/applications').expect(401);
  const res = await adminFixture('member').api.get('/api/admin/applications').set('Cookie', cookie).expect(403);
  assert.equal(res.body.message, '沒有權限');
});

test('lists applications newest first with the current animal status', async () => {
  const { api, calls } = adminFixture();
  const res = await api.get('/api/admin/applications').set('Cookie', cookie).expect(200);
  assert.equal(res.body.count, 1);
  assert.equal(res.body.data[0].animalStatus, 'adopted');
  assert.deepEqual(res.body.animals, [{ id: 1, name: '豆豆', status: 'adopted', applicationCount: 1 }]);
  const list = calls.find((c) => c.sql.includes('ORDER BY ap.submitted_at DESC'));
  assert.deepEqual(list.params, [null]);
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('filters by animal and rejects malformed animal ids', async () => {
  const { api, calls } = adminFixture();
  await api.get('/api/admin/applications?animalId=1').set('Cookie', cookie).expect(200);
  assert.deepEqual(calls.find((c) => c.sql.includes('ORDER BY ap.submitted_at DESC')).params, [1]);
  for (const bad of ['abc', '0', '-1', '1.5']) {
    await adminFixture().api.get(`/api/admin/applications?animalId=${bad}`).set('Cookie', cookie).expect(400);
  }
});
