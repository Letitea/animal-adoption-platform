const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, readdir } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const request = require('supertest');
const { createApp } = require('../src/app');
const { parseMonthlyCost, validateAnimal } = require('../src/animal-validation');
const { ensureSystemAdmin } = require('../src/bootstrap');

const TOKENS = {
  system: 'a'.repeat(64), // 系統管理員
  wang: 'b'.repeat(64), // 小王：管理員
  ming: 'c'.repeat(64), // 阿明：一般會員
};
const { createHash } = require('node:crypto');
const digest = (t) => createHash('sha256').update(t).digest('hex');
const USERS = {
  [digest(TOKENS.system)]: { id: 1, email: 'root@example.com', role: 'admin', isSystemAdmin: true },
  [digest(TOKENS.wang)]: { id: 2, email: 'wang@example.com', role: 'admin', isSystemAdmin: false },
  [digest(TOKENS.ming)]: { id: 3, email: 'ming@example.com', role: 'member', isSystemAdmin: false },
};
const cookie = (who) => `adoption_session=${TOKENS[who]}`;

/** 假的 db：依 SQL 片段回應，handlers 可覆寫；記錄所有呼叫 */
function createFakeDb(handlers = []) {
  const calls = [];
  return {
    calls,
    async query(sql, params = []) {
      calls.push({ sql, params });
      if (/FROM user_sessions/.test(sql)) {
        const user = USERS[params[0]];
        return { rows: user ? [user] : [], rowCount: user ? 1 : 0 };
      }
      for (const [pattern, reply] of handlers) {
        if (pattern.test(sql)) {
          const rows = typeof reply === 'function' ? reply(params) : reply;
          return { rows, rowCount: rows.length };
        }
      }
      return { rows: [], rowCount: 0 };
    },
  };
}

const DOUDOU = {
  name: '豆豆', species: '狗', size: '中型', monthly_cost: '2,500',
  photo_url: '/api/uploads/0123456789abcdef0123456789abcdef.png',
};

describe('ECT 每月預估花費（C1–C6）', () => {
  const cases = [
    ['C1 0 到 100,000 的整數', '2,500', { value: 2500 }],
    ['C1 邊界 0', '0', { value: 0 }],
    ['C1 邊界 100,000', '100,000', { value: 100000 }],
    ['C1 JSON 整數', 2500, { value: 2500 }],
    ['C2 負數', '-500', { error: 'invalid' }],
    ['C3 超過 100,000', '150,000', { error: 'invalid' }],
    ['C3 邊界 100,001', 100001, { error: 'invalid' }],
    ['C4 不是數字', '三千', { error: 'invalid' }],
    ['C5 有小數', '2,500.5', { error: 'invalid' }],
    ['C5 JSON 小數', 2500.5, { error: 'invalid' }],
    ['C6 空白', '  ', { error: 'required' }],
    ['C6 沒填', undefined, { error: 'required' }],
    ['逗號位置錯誤', '25,00', { error: 'invalid' }],
  ];
  for (const [name, input, expected] of cases) {
    test(`${name}：${JSON.stringify(input)}`, () => assert.deepEqual(parseMonthlyCost(input), expected));
  }
});

describe('ECT 必填欄位（Q1／Q2）', () => {
  test('Q1 都有填 → 沒有錯誤，選填空白存成 null', () => {
    const { errors, values } = validateAnimal({ ...DOUDOU, personality: '  ' });
    assert.deepEqual(errors, {});
    assert.equal(values.monthly_cost, 2500);
    assert.equal(values.personality, null);
  });
  for (const field of ['name', 'species', 'size', 'photo_url', 'monthly_cost']) {
    test(`Q2 ${field} 空白 → required`, () => {
      assert.equal(validateAnimal({ ...DOUDOU, [field]: '' }).errors[field], 'required');
    });
  }
  test('體型只接受小型／中型／大型', () => {
    assert.equal(validateAnimal({ ...DOUDOU, size: '巨型' }).errors.size, 'invalid');
  });
  test('照片只接受本站上傳的網址', () => {
    assert.equal(validateAnimal({ ...DOUDOU, photo_url: 'https://evil.example/x.png' }).errors.photo_url, 'invalid');
  });
});

describe('權限（R1–R3）', () => {
  const routes = [
    ['get', '/api/admin/animals'],
    ['post', '/api/admin/animals'],
    ['put', '/api/admin/animals/1'],
    ['patch', '/api/admin/animals/1/status'],
    ['post', '/api/admin/photos'],
    ['get', '/api/admin/users'],
    ['post', '/api/admin/users/3/admin'],
    ['delete', '/api/admin/users/2/admin'],
  ];
  for (const [method, url] of routes) {
    test(`R3 訪客 ${method.toUpperCase()} ${url} → 401`, async () => {
      const db = createFakeDb();
      const res = await request(createApp(db))[method](url).send(DOUDOU);
      assert.equal(res.status, 401);
      assert.ok(db.calls.every((c) => !/INSERT|UPDATE/.test(c.sql)));
    });
    test(`R2 一般會員 ${method.toUpperCase()} ${url} → 403 沒有權限`, async () => {
      const db = createFakeDb();
      const res = await request(createApp(db))[method](url).set('Cookie', cookie('ming')).send(DOUDOU);
      assert.equal(res.status, 403);
      assert.equal(res.body.message, '沒有權限');
      assert.ok(db.calls.every((c) => !/INSERT|UPDATE/.test(c.sql)));
    });
  }
});

describe('POST /api/admin/animals', () => {
  test('AC1 新增豆豆 → 201，狀態待領養並寫操作紀錄', async () => {
    const db = createFakeDb([[/INSERT INTO animals/, (p) => [{ id: 9, name: p[0], status: 'available', version: 1 }]]]);
    const res = await request(createApp(db)).post('/api/admin/animals').set('Cookie', cookie('wang')).send(DOUDOU);
    assert.equal(res.status, 201);
    assert.equal(res.body.data.name, '豆豆');
    const insert = db.calls.find((c) => /INSERT INTO animals/.test(c.sql));
    assert.match(insert.sql, /'available'/);
    assert.match(insert.sql, /INSERT INTO animal_audit_log/);
    assert.equal(insert.params.at(-1), 2, '紀錄操作者是小王');
    assert.equal(insert.params[9], 2500);
  });

  for (const [ac, patch, field, code] of [
    ['AC2', { name: '' }, 'name', 'required'],
    ['AC3', { monthly_cost: '-500' }, 'monthly_cost', 'invalid'],
    ['AC4', { monthly_cost: '150,000' }, 'monthly_cost', 'invalid'],
    ['AC5', { monthly_cost: '三千' }, 'monthly_cost', 'invalid'],
    ['AC6', { monthly_cost: '2,500.5' }, 'monthly_cost', 'invalid'],
    ['AC7', { monthly_cost: '' }, 'monthly_cost', 'required'],
  ]) {
    test(`${ac} ${JSON.stringify(patch)} → 400，不寫 DB`, async () => {
      const db = createFakeDb();
      const res = await request(createApp(db)).post('/api/admin/animals')
        .set('Cookie', cookie('wang')).send({ ...DOUDOU, ...patch });
      assert.equal(res.status, 400);
      assert.equal(res.body.errors[field], code);
      assert.ok(db.calls.every((c) => !/INSERT/.test(c.sql)));
    });
  }
});

describe('編輯與狀態變更（樂觀鎖）', () => {
  test('AC8 標記已被領養 → 200', async () => {
    const db = createFakeDb([[/UPDATE animals/, [{ id: 1, status: 'adopted', version: 4 }]]]);
    const res = await request(createApp(db)).patch('/api/admin/animals/1/status')
      .set('Cookie', cookie('wang')).send({ status: 'adopted', version: 3 });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.status, 'adopted');
    const update = db.calls.find((c) => /UPDATE animals/.test(c.sql));
    assert.deepEqual(update.params, [1, 3, 2, 'adopted']);
    assert.match(update.sql, /version = \$2/);
    assert.match(update.sql, /animal_audit_log/);
  });

  test('X2 版本不符 → 409 資料已被其他人修改', async () => {
    const db = createFakeDb([[/SELECT version FROM animals/, [{ version: 5 }]]]);
    const res = await request(createApp(db)).put('/api/admin/animals/1')
      .set('Cookie', cookie('wang')).send({ ...DOUDOU, version: 4 });
    assert.equal(res.status, 409);
    assert.equal(res.body.message, '資料已被其他人修改');
  });

  test('編輯不存在的動物 → 404', async () => {
    const res = await request(createApp(createFakeDb())).put('/api/admin/animals/99')
      .set('Cookie', cookie('wang')).send({ ...DOUDOU, version: 1 });
    assert.equal(res.status, 404);
  });

  test('沒帶 version → 400', async () => {
    const res = await request(createApp(createFakeDb())).patch('/api/admin/animals/1/status')
      .set('Cookie', cookie('wang')).send({ status: 'removed' });
    assert.equal(res.status, 400);
  });

  test('不合法狀態 → 400', async () => {
    const res = await request(createApp(createFakeDb())).patch('/api/admin/animals/1/status')
      .set('Cookie', cookie('wang')).send({ status: 'deleted', version: 1 });
    assert.equal(res.status, 400);
  });
});

describe('前台：下架不出現在清單；已被領養、下架都不出現在推薦', () => {
  test('GET /api/recommendations 只查預算內的 available 動物', async () => {
    const settings = { housingType: 'apartment', areaPing: 25, monthlyBudget: 3000 };
    const db = createFakeDb([[/FROM home_settings/, [settings]], [/FROM animals/, []]]);
    const res = await request(createApp(db)).get('/api/recommendations').set('Cookie', cookie('ming'));
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { ...settings, count: 0, data: [] });
    const query = db.calls.find(({ sql }) => sql.includes('FROM animals'));
    assert.match(query.sql, /status = 'available' AND monthly_cost <= \$1/);
    assert.deepEqual(query.params, [3000]);
  });
});

describe('照片上傳', () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(32)]);

  for (const [type, body, ext] of [['image/png', png, 'png'], ['image/jpeg', jpeg, 'jpg'], ['image/webp', webp, 'webp']]) {
    test(`${type} → 201 並存檔`, async () => {
      const dir = await mkdtemp(path.join(os.tmpdir(), 'photos-'));
      const res = await request(createApp(createFakeDb(), { uploadDir: dir })).post('/api/admin/photos')
        .set('Cookie', cookie('wang')).set('Content-Type', type).send(body);
      assert.equal(res.status, 201);
      assert.match(res.body.photo_url, new RegExp(`^/api/uploads/[a-f0-9]{32}\\.${ext}$`));
      assert.equal((await readdir(dir)).length, 1);
      assert.deepEqual(validateAnimal({ ...DOUDOU, photo_url: res.body.photo_url }).errors, {});
    });
  }

  test('GIF（即使宣稱 image/png）→ 415', async () => {
    const res = await request(createApp(createFakeDb(), { uploadDir: os.tmpdir() })).post('/api/admin/photos')
      .set('Cookie', cookie('wang')).set('Content-Type', 'image/png').send(Buffer.from('GIF89a........'));
    assert.equal(res.status, 415);
  });

  test('剛好 10 MB → 413（需小於 10 MB）', async () => {
    const big = Buffer.concat([png, Buffer.alloc(10 * 1024 * 1024 - png.length)]);
    const res = await request(createApp(createFakeDb(), { uploadDir: os.tmpdir() })).post('/api/admin/photos')
      .set('Cookie', cookie('wang')).set('Content-Type', 'image/png').send(big);
    assert.equal(res.status, 413);
    assert.equal(res.body.code, 'photo_too_large');
  });
});

describe('管理員權限管理', () => {
  test('一般管理員可以把會員設為管理員', async () => {
    const db = createFakeDb([[/UPDATE users SET role = 'admin'/, [{ id: 3, role: 'admin' }]]]);
    const res = await request(createApp(db)).post('/api/admin/users/3/admin').set('Cookie', cookie('wang'));
    assert.equal(res.status, 200);
    assert.equal(res.body.role, 'admin');
  });

  test('系統管理員也可以把會員設為管理員', async () => {
    const db = createFakeDb([[/UPDATE users SET role = 'admin'/, [{ id: 3, role: 'admin' }]]]);
    const res = await request(createApp(db)).post('/api/admin/users/3/admin').set('Cookie', cookie('system'));
    assert.equal(res.status, 200);
  });

  test('已經是管理員 → 409', async () => {
    const db = createFakeDb([[/SELECT role FROM users/, [{ role: 'admin' }]]]);
    const res = await request(createApp(db)).post('/api/admin/users/2/admin').set('Cookie', cookie('system'));
    assert.equal(res.status, 409);
  });

  test('一般管理員不能移除管理員 → 403，不寫 DB', async () => {
    const db = createFakeDb();
    const res = await request(createApp(db)).delete('/api/admin/users/2/admin').set('Cookie', cookie('wang'));
    assert.equal(res.status, 403);
    assert.ok(db.calls.every((c) => !/UPDATE/.test(c.sql)));
  });

  test('系統管理員移除管理員 → 降為一般會員', async () => {
    const db = createFakeDb([[/UPDATE users SET role = 'member'/, [{ id: 2, role: 'member' }]]]);
    const res = await request(createApp(db)).delete('/api/admin/users/2/admin').set('Cookie', cookie('system'));
    assert.equal(res.status, 200);
    assert.equal(res.body.role, 'member');
    assert.match(db.calls.at(-1).sql, /NOT is_system_admin/);
  });

  test('系統管理員不能被移除 → 409', async () => {
    const db = createFakeDb([[/SELECT role, is_system_admin/, [{ role: 'admin', isSystemAdmin: true }]]]);
    const res = await request(createApp(db)).delete('/api/admin/users/1/admin').set('Cookie', cookie('system'));
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'cannot_demote_system_admin');
  });
});

describe('預設系統管理員', () => {
  const quiet = { warn() {}, log() {} };
  test('已有系統管理員 → 不動', async () => {
    const db = createFakeDb([[/WHERE is_system_admin/, [{ id: 1 }]]]);
    assert.equal(await ensureSystemAdmin(db, { SYSTEM_ADMIN_EMAIL: 'a@b.co', SYSTEM_ADMIN_PASSWORD: 'Passw0rd' }, quiet), 'exists');
    assert.equal(db.calls.length, 1);
  });
  test('沒有 → 依環境變數建立', async () => {
    const db = createFakeDb();
    assert.equal(await ensureSystemAdmin(db, { SYSTEM_ADMIN_EMAIL: ' Root@Example.com ', SYSTEM_ADMIN_PASSWORD: 'Passw0rd' }, quiet), 'created');
    const insert = db.calls.at(-1);
    assert.match(insert.sql, /is_system_admin/);
    assert.equal(insert.params[0], 'root@example.com');
  });
  test('密碼不符政策 → 丟錯', async () => {
    await assert.rejects(ensureSystemAdmin(createFakeDb(), { SYSTEM_ADMIN_EMAIL: 'a@b.co', SYSTEM_ADMIN_PASSWORD: 'short' }, quiet));
  });
});
