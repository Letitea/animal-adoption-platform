const assert = require('node:assert/strict');
const { test } = require('node:test');
const request = require('supertest');
const { createApp } = require('../src/app');

const valid = { housingType: 'apartment', areaPing: 25, hasBalconyOrYard: true, monthlyBudget: 3000 };
const cookie = (name) => `adoption_session=${name.repeat(64)}`;

function fixture(role = 'member', settings = null, animals = []) {
  const app = createApp({ query: async (sql, params) => {
    if (sql.includes('JOIN users ON')) return { rows: [{ id: '7', role }] };
    if (sql.includes('INSERT INTO home_settings')) {
      assert.deepEqual(params.slice(0, 5), ['7', 'apartment', 25, true, 3000]);
      return { rows: [{ ...valid, hasActivitySpace: params[5] }] };
    }
    if (sql.includes('FROM home_settings')) return { rows: settings ? [settings] : [] };
    if (sql.includes('FROM animals')) return { rows: animals };
    throw new Error('Unexpected SQL: ' + sql);
  } });
  return request(app);
}

test('requires a session and derives the owner from the session', async () => {
  const api = fixture();
  await api.get('/api/home-settings').expect(401);
  await api.put('/api/home-settings').set('Cookie', cookie('a'))
    .send({ ...valid, userId: '9' }).expect(200, { ...valid, hasActivitySpace: null });
});

test('rejects missing and malformed settings with field-specific errors', async () => {
  const api = fixture();
  const response = await api.put('/api/home-settings').set('Cookie', cookie('a'))
    .send({ housingType: '', areaPing: -5, monthlyBudget: 2500.5 }).expect(400);
  assert.deepEqual(response.body.errors, {
    housingType: 'required', areaPing: 'invalid', hasBalconyOrYard: 'required', monthlyBudget: 'invalid',
  });
});

test('blocks member access to the admin lookup and admin writes', async () => {
  await fixture().get('/api/admin/home-settings?email=mei@example.com')
    .set('Cookie', cookie('a')).expect(403);
  await fixture('admin').put('/api/home-settings').set('Cookie', cookie('a')).send(valid).expect(403);
});

test('requires saved settings before returning recommendations', async () => {
  await fixture().get('/api/recommendations').set('Cookie', cookie('a'))
    .expect(409, { code: 'home_settings_required' });
});

test('excludes large dogs in studios and at 10 ping or below, preserving other animals and their order', async () => {
  const animals = [
    { id: 1, species: '狗狗', size: '大型' },
    { id: 2, species: '狗', size: '中型' },
    { id: 3, species: '貓咪', size: '大型' },
    { id: 4, species: ' Dog ', size: '大型' },
    { id: 5, species: '黃金獵犬', size: '大型' },
  ];
  for (const [housingType, areaPing, expected] of [
    ['studio', 15, [2, 3]], ['apartment', 8, [2, 3]], ['apartment', 10, [2, 3]],
    ['apartment', 11, [1, 2, 3, 4, 5]], ['townhouse', 25, [1, 2, 3, 4, 5]],
  ]) {
    const api = fixture('member', { ...valid, housingType, areaPing }, animals);
    const { body } = await api.get('/api/recommendations').set('Cookie', cookie('a')).expect(200);
    assert.deepEqual(body.data.map(({ id }) => id), expected);
    assert.equal(body.count, expected.length);
    assert.equal(body.areaPing, areaPing);
    assert.equal(body.housingType, housingType);
  }
});
