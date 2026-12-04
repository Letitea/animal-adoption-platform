require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { createHash, randomBytes } = require('node:crypto');
const db = require('./db');
const { validPassword, hashPassword, matchesPassword } = require('./password');

const sessionAge = 7 * 24 * 60 * 60 * 1000;
const digest = (token) => createHash('sha256').update(token).digest('hex');
const normalizeEmail = (email) => typeof email === 'string' ? email.trim().toLowerCase() : '';
const sessionToken = (req) => req.headers.cookie
  ?.match(/(?:^|;\s*)adoption_session=([a-f0-9]{64})(?:;|$)/)?.[1];
const sessionCookieOptions = (req) => ({
  httpOnly: true, sameSite: 'lax', secure: req.secure || process.env.NODE_ENV === 'production',
});

function setSessionCookie(req, res, token) {
  res.cookie('adoption_session', token, {
    ...sessionCookieOptions(req),
    maxAge: sessionAge,
  });
}

async function currentUser(req) {
  const token = sessionToken(req);
  if (!token) return null;
  const { rows } = await db.query(
    `SELECT users.id, users.email, users.display_name AS "displayName", users.role
     FROM user_sessions JOIN users ON users.id = user_sessions.user_id
     WHERE token_hash = $1 AND expires_at > NOW()`, [digest(token)]
  );
  return rows[0] ?? null;
}

const authRoute = (handler) => (req, res, next) => handler(req, res).catch(next);

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:4200',
  })
);
app.use(express.json());

app.get('/api/health', async (_req, res) => {
  try {
    const result = await db.query('SELECT NOW() AS now');
    res.json({
      status: 'ok',
      service: 'animal-adoption-backend',
      database: 'connected',
      timestamp: result.rows[0].now,
    });
  } catch (error) {
    console.error('Database health check failed:', error.message);
    res.status(500).json({
      status: 'error',
      service: 'animal-adoption-backend',
      database: 'disconnected',
      message: error.message,
    });
  }
});

app.get('/api/animals', async (_req, res) => {
  try {
    const result = await db.query(
      `SELECT id, name, species, breed, age, gender, status, description, created_at
       FROM animals
       ORDER BY id ASC`
    );
    res.json({
      count: result.rowCount,
      data: result.rows,
    });
  } catch (error) {
    console.error('Failed to fetch animals:', error.message);
    res.status(500).json({
      error: 'Failed to load animals from database',
    });
  }
});

app.post('/api/users', async (req, res) => {
  const { email: rawEmail, password } = req.body ?? {};
  const email = normalizeEmail(rawEmail);

  if (email.length > 254 || !/^[^@\s\0]+@[^@\s\0]+\.[^@\s\0]+$/.test(email)) {
    return res.status(400).json({ field: 'email', code: 'invalid_email' });
  }
  if (!validPassword(password)) {
    return res.status(400).json({ field: 'password', code: 'invalid_password' });
  }

  try {
    const token = randomBytes(32).toString('hex');
    const { rows } = await db.query(
      `WITH new_user AS (
         INSERT INTO users (email, display_name, password_hash, role)
         VALUES ($1, $2, $3, 'member') RETURNING id, email, role
       ), new_session AS (
         INSERT INTO user_sessions (token_hash, user_id, expires_at)
         SELECT $4, id, $5 FROM new_user
       ) SELECT id, email, role FROM new_user`,
      [email, [...email.split('@')[0]].slice(0, 100).join(''), await hashPassword(password),
        digest(token), new Date(Date.now() + sessionAge)]
    );
    setSessionCookie(req, res, token);
    return res.status(201).json(rows[0]);
  } catch (error) {
    if (error.code === '23505' && error.constraint === 'users_email_unique') {
      return res.status(409).json({ field: 'email', code: 'email_exists' });
    }
    console.error('Failed to create user:', error.code);
    return res.status(500).json({ code: 'create_user_failed' });
  }
});

app.post('/api/login', authRoute(async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof password !== 'string' || Buffer.byteLength(password) > 1024) {
    return res.status(401).json({ code: 'invalid_credentials' });
  }
  const { rows: [user] } = await db.query(
    'SELECT id, email, role, password_hash FROM users WHERE email = $1', [normalizeEmail(email)]
  );
  if (!user?.password_hash || !(await matchesPassword(password, user.password_hash))) {
    return res.status(401).json({ code: 'invalid_credentials' });
  }
  const token = randomBytes(32).toString('hex');
  await db.query('INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
    [digest(token), user.id, new Date(Date.now() + sessionAge)]);
  setSessionCookie(req, res, token);
  return res.json({ id: user.id, email: user.email, role: user.role });
}));

app.get('/api/session', authRoute(async (req, res) => {
  const user = await currentUser(req);
  res.set('Cache-Control', 'no-store');
  return user ? res.json(user) : res.sendStatus(401);
}));

app.delete('/api/session', authRoute(async (req, res) => {
  const token = sessionToken(req);
  if (token) await db.query('DELETE FROM user_sessions WHERE token_hash = $1', [digest(token)]);
  res.clearCookie('adoption_session', sessionCookieOptions(req));
  return res.status(204).end();
}));

app.get('/api/admin', authRoute(async (req, res) => {
  const user = await currentUser(req);
  res.set('Cache-Control', 'no-store');
  if (user?.role !== 'admin') return res.status(403).json({ message: '沒有權限' });
  const { rows: [result] } = await db.query("SELECT count(*)::int AS members FROM users WHERE role = 'member'");
  return res.json(result);
}));

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Backend API listening on http://0.0.0.0:${port}`);
});

const shutdown = async () => {
  console.log('Shutting down backend server...');
  server.close(async () => {
    await db.pool.end();
    process.exit(0);
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
