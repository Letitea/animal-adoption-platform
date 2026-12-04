const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../src/app');

const ANIMALS = [
  {
    id: 1,
    name: '豆豆',
    species: '狗狗',
    breed: '米克斯',
    age: '約 2 歲',
    gender: '男生',
    size: '中型',
    neutered: true,
    vaccine_status: '已打兩劑',
    photo_url: '/assets/animals/doudou.svg',
    monthly_cost: 2500,
    status: 'available',
    description: '親人、愛散步',
  },
  { id: 2, name: '阿福', species: '狗狗', size: '大型', monthly_cost: 3000, status: 'adopted' },
  { id: 3, name: '橘子', species: '貓咪', size: '小型', monthly_cost: 1800, status: 'removed' },
];

/**
 * 假的 db：記錄每次呼叫，並依 SQL 與 params 模擬 PostgreSQL 行為。
 * 只有 SQL 真的寫了排除 removed 的條件，才會把 removed 過濾掉，
 * 所以 removed 的測試同時驗證了 SQL。
 */
function createFakeDb({ fail = false } = {}) {
  const calls = [];
  return {
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (fail) throw new Error('connection refused');

      const excludesRemoved = /status\s*<>\s*'removed'/.test(sql);
      let rows = ANIMALS.filter((a) => !excludesRemoved || a.status !== 'removed');
      if (/WHERE\s+id\s*=\s*\$1/.test(sql)) {
        rows = rows.filter((a) => a.id === Number(params[0]));
      }
      return { rows, rowCount: rows.length };
    },
  };
}

describe('GET /api/animals/:id', () => {
  test('存在的動物 → 200，回傳該隻的欄位', async () => {
    const db = createFakeDb();
    const res = await request(createApp(db)).get('/api/animals/1');

    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { data: ANIMALS[0] });
    assert.equal(db.calls.length, 1);
    assert.deepEqual(db.calls[0].params, [1]);
  });

  test('不會拿錯隻：/api/animals/2 回傳阿福', async () => {
    const res = await request(createApp(createFakeDb())).get('/api/animals/2');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.id, 2);
    assert.equal(res.body.data.name, '阿福');
  });

  test('不存在的編號 → 404 ANIMAL_NOT_FOUND', async () => {
    const res = await request(createApp(createFakeDb())).get('/api/animals/999');
    assert.equal(res.status, 404);
    assert.deepEqual(res.body, { error: 'ANIMAL_NOT_FOUND' });
  });

  for (const badId of ['abc', '0', '-1', '1.5', '01', '1e3']) {
    test(`非正整數編號 "${badId}" → 404 且不查 DB`, async () => {
      const db = createFakeDb();
      const res = await request(createApp(db)).get(`/api/animals/${badId}`);
      assert.equal(res.status, 404);
      assert.deepEqual(res.body, { error: 'ANIMAL_NOT_FOUND' });
      assert.equal(db.calls.length, 0);
    });
  }

  test('已下架（removed）→ 404，SQL 有排除 removed 且使用參數化查詢', async () => {
    const db = createFakeDb();
    const res = await request(createApp(db)).get('/api/animals/3');

    assert.equal(res.status, 404);
    assert.deepEqual(res.body, { error: 'ANIMAL_NOT_FOUND' });
    assert.match(db.calls[0].sql, /status\s*<>\s*'removed'/);
    assert.match(db.calls[0].sql, /\$1/);
    assert.doesNotMatch(db.calls[0].sql, /\b3\b/);
  });

  test('DB 錯誤 → 500', async () => {
    const res = await request(createApp(createFakeDb({ fail: true }))).get('/api/animals/1');
    assert.equal(res.status, 500);
    assert.ok(res.body.error);
  });
});

describe('GET /api/animals', () => {
  test('清單排除 removed，保留 {count, data} 格式並含新欄位', async () => {
    const db = createFakeDb();
    const res = await request(createApp(db)).get('/api/animals');

    assert.equal(res.status, 200);
    assert.equal(res.body.count, 2);
    assert.deepEqual(
      res.body.data.map((a) => a.name),
      ['豆豆', '阿福']
    );
    assert.equal(res.body.data[0].monthly_cost, 2500);
    assert.equal(res.body.data[0].photo_url, '/assets/animals/doudou.svg');
    for (const column of ['size', 'neutered', 'vaccine_status', 'photo_url', 'monthly_cost']) {
      assert.match(db.calls[0].sql, new RegExp(`\\b${column}\\b`));
    }
  });

  test('DB 錯誤 → 500', async () => {
    const res = await request(createApp(createFakeDb({ fail: true }))).get('/api/animals');
    assert.equal(res.status, 500);
  });
});
