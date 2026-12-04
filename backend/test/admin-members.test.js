const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const request = require('supertest');
const { createApp } = require('../src/app');

function createMembersFakeDb(initialUsers) {
  const users = [...initialUsers];
  const tokens = new Map([
    ['a'.repeat(64), 1], // admin 小王
    ['b'.repeat(64), 2], // member 阿明
  ]);

  return {
    users,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.includes('FROM user_sessions JOIN users')) {
        const hash = params[0];
        for (const [raw, uid] of tokens.entries()) {
          if (createHash('sha256').update(raw).digest('hex') === hash) {
            const u = users.find((x) => x.id === uid);
            return {
              rows: u
                ? [{ id: u.id, email: u.email, displayName: u.displayName, role: u.role, isSystemAdmin: u.isSystemAdmin }]
                : [],
            };
          }
        }
        return { rows: [] };
      }

      if (normalized === 'SELECT COUNT(*)::int AS total FROM users') {
        return { rows: [{ total: users.length }] };
      }

      if (normalized.includes('FROM users ORDER BY created_at DESC, id DESC LIMIT $1 OFFSET $2')) {
        const [limit, offset] = params;
        const sorted = [...users].sort((a, b) => {
          const tDiff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
          return tDiff !== 0 ? tDiff : b.id - a.id;
        });
        const slice = sorted.slice(offset, offset + limit).map((u) => ({
          id: String(u.id),
          email: u.email,
          displayName: u.displayName,
          role: u.role,
          quizPassed: u.quizPassed,
          createdAt: u.createdAt,
        }));
        return { rows: slice };
      }

      throw new Error(`Unhandled SQL in admin-members test: ${normalized}`);
    },
  };
}

test('Story 8 ECT R2/R3: visitor gets 401 and member gets 403 沒有權限', async () => {
  const db = createMembersFakeDb([
    { id: 1, email: 'wang@example.com', displayName: '小王', role: 'admin', isSystemAdmin: true, quizPassed: false, createdAt: '2026-12-01T00:00:00Z' },
    { id: 2, email: 'aming@example.com', displayName: '阿明', role: 'member', isSystemAdmin: false, quizPassed: true, createdAt: '2026-12-02T00:00:00Z' },
  ]);
  const app = createApp(db);

  // R3 / AC6: 訪客
  const guestRes = await request(app).get('/api/admin/members');
  assert.equal(guestRes.status, 401);

  // R2 / AC5 / X1: 一般會員阿明
  const memberRes = await request(app)
    .get('/api/admin/members')
    .set('Cookie', `adoption_session=${'b'.repeat(64)}`);
  assert.equal(memberRes.status, 403);
  assert.equal(memberRes.body.message, '沒有權限');
});

test('Story 8 AC1/AC2/N1/N2/P2: sorted newest first, includes quizPassed and role, never exposes password', async () => {
  const db = createMembersFakeDb([
    { id: 1, email: 'wang@example.com', displayName: '小王', role: 'admin', isSystemAdmin: true, quizPassed: false, createdAt: '2026-12-01T10:00:00Z', password_hash: 'secret' },
    { id: 2, email: 'aming@example.com', displayName: '阿明', role: 'member', isSystemAdmin: false, quizPassed: true, createdAt: '2026-12-02T10:00:00Z', password_hash: 'secret' },
    { id: 3, email: 'xiaomei@example.com', displayName: '小美', role: 'member', isSystemAdmin: false, quizPassed: false, createdAt: '2026-12-03T10:00:00Z', password_hash: 'secret' },
  ]);
  const app = createApp(db);
  const adminCookie = `adoption_session=${'a'.repeat(64)}`;

  const res = await request(app).get('/api/admin/members').set('Cookie', adminCookie);
  assert.equal(res.status, 200);
  assert.equal(res.body.totalCount, 3);
  assert.equal(res.body.data.length, 3);

  // 最新註冊的在第一列
  assert.equal(res.body.data[0].email, 'xiaomei@example.com');
  assert.equal(res.body.data[0].quizPassed, false);
  assert.equal(res.body.data[1].email, 'aming@example.com');
  assert.equal(res.body.data[1].quizPassed, true);
  assert.equal(res.body.data[2].email, 'wang@example.com');
  assert.equal(res.body.data[2].role, 'admin');

  // P2: 不包含密碼欄位
  for (const row of res.body.data) {
    assert.equal('password' in row, false);
    assert.equal('password_hash' in row, false);
    assert.equal('passwordHash' in row, false);
  }
});

test('Story 8 AC4 (M3): pagination with 25 members returns 20 on page 1 and 5 on page 2', async () => {
  const users = Array.from({ length: 25 }, (_, i) => ({
    id: i + 1,
    email: `user${i + 1}@example.com`,
    displayName: `User ${i + 1}`,
    role: i === 0 ? 'admin' : 'member',
    isSystemAdmin: i === 0,
    quizPassed: i % 2 === 0,
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString(),
  }));
  const db = createMembersFakeDb(users);
  const app = createApp(db);
  const adminCookie = `adoption_session=${'a'.repeat(64)}`;

  const page1 = await request(app).get('/api/admin/members?page=1&limit=20').set('Cookie', adminCookie);
  assert.equal(page1.status, 200);
  assert.equal(page1.body.totalCount, 25);
  assert.equal(page1.body.totalPages, 2);
  assert.equal(page1.body.data.length, 20);
  assert.equal(page1.body.data[0].email, 'user25@example.com');

  const page2 = await request(app).get('/api/admin/members?page=2&limit=20').set('Cookie', adminCookie);
  assert.equal(page2.status, 200);
  assert.equal(page2.body.data.length, 5);
  assert.equal(page2.body.data[0].email, 'user5@example.com');
  assert.equal(page2.body.data[4].email, 'user1@example.com');
});
