const express = require('express');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { mkdir, writeFile } = require('node:fs/promises');
const { currentUser } = require('./auth');
const { ANIMAL_FIELDS, STATUSES, validateAnimal } = require('./animal-validation');

const ADMIN_ANIMAL_COLUMNS = `id, name, species, breed, age, gender, size, neutered, vaccine_status,
  photo_url, monthly_cost, personality, status, description, version, created_at, updated_at`;
const POSITIVE_INT = /^[1-9]\d*$/;
// 照片需「小於」10 MB
const MAX_PHOTO_BYTES = 10 * 1024 * 1024 - 1;

/** 依檔頭判斷真正的圖片格式，不相信 Content-Type */
function detectImageType(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.length >= 12 && buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

const route = (handler) => (req, res, next) => handler(req, res).catch(next);

/** 訪客 401、一般會員 403；通過時把登入者放在 req.user */
const requireAdmin = (db) => (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  currentUser(req, db).then((user) => {
    if (!user) return res.status(401).json({ code: 'unauthenticated' });
    if (user.role !== 'admin') return res.status(403).json({ code: 'forbidden', message: '沒有權限' });
    req.user = user;
    return next();
  }, next);
};

/**
 * 以樂觀鎖更新一隻動物並寫操作紀錄（同一個 SQL 敘述，原子完成）。
 * setSql 使用 $4 之後的參數；回傳更新後的資料，或 null（找不到／版本不符）。
 */
async function updateWithAudit(db, { id, version, actorId, action, setSql, params }) {
  const { rows } = await db.query(
    `WITH old AS (
       SELECT * FROM animals WHERE id = $1 AND version = $2 FOR UPDATE
     ), upd AS (
       UPDATE animals a SET ${setSql}, version = a.version + 1, updated_at = NOW()
       FROM old WHERE a.id = old.id
       RETURNING a.*
     ), log AS (
       INSERT INTO animal_audit_log (animal_id, actor_id, action, changes)
       SELECT upd.id, $3, '${action}', COALESCE((
         SELECT jsonb_object_agg(o.key, jsonb_build_object('from', o.value, 'to', n.value))
         FROM jsonb_each(to_jsonb(old)) o JOIN jsonb_each(to_jsonb(upd)) n ON n.key = o.key
         WHERE o.value IS DISTINCT FROM n.value AND o.key NOT IN ('version', 'updated_at')
       ), '{}'::jsonb)
       FROM upd, old
     )
     SELECT ${ADMIN_ANIMAL_COLUMNS} FROM upd`,
    [id, version, actorId, ...params]
  );
  return rows[0] ?? null;
}

/** 更新失敗時判斷是 404 還是 409（資料已被其他人修改） */
async function sendUpdateFailure(db, res, id) {
  const { rows } = await db.query('SELECT version FROM animals WHERE id = $1', [id]);
  if (rows.length === 0) return res.status(404).json({ code: 'animal_not_found' });
  return res.status(409).json({ code: 'version_conflict', message: '資料已被其他人修改' });
}

function parseVersion(raw) {
  return Number.isInteger(raw) && raw > 0 ? raw : null;
}

function registerAdminRoutes(app, db, { uploadDir }) {
  const admin = express.Router();
  admin.use(requireAdmin(db));

  // ---------- 動物管理（後台看得到全部，含已下架） ----------
  admin.get('/animals', route(async (_req, res) => {
    const { rows } = await db.query(`SELECT ${ADMIN_ANIMAL_COLUMNS} FROM animals ORDER BY id ASC`);
    res.json({ count: rows.length, data: rows });
  }));

  admin.get('/animals/:id', route(async (req, res) => {
    if (!POSITIVE_INT.test(req.params.id)) return res.status(404).json({ code: 'animal_not_found' });
    const { rows } = await db.query(`SELECT ${ADMIN_ANIMAL_COLUMNS} FROM animals WHERE id = $1`, [Number(req.params.id)]);
    if (rows.length === 0) return res.status(404).json({ code: 'animal_not_found' });
    return res.json({ data: rows[0] });
  }));

  admin.post('/animals', route(async (req, res) => {
    const { errors, values } = validateAnimal(req.body);
    if (Object.keys(errors).length) return res.status(400).json({ code: 'validation_failed', errors });

    const params = ANIMAL_FIELDS.map((field) => values[field]);
    const placeholders = ANIMAL_FIELDS.map((_, i) => `$${i + 1}`).join(', ');
    const { rows } = await db.query(
      `WITH new_animal AS (
         INSERT INTO animals (${ANIMAL_FIELDS.join(', ')}, status)
         VALUES (${placeholders}, 'available')
         RETURNING *
       ), log AS (
         INSERT INTO animal_audit_log (animal_id, actor_id, action, changes)
         SELECT id, $${params.length + 1}, 'create', to_jsonb(new_animal) - 'created_at' - 'updated_at' - 'version'
         FROM new_animal
       )
       SELECT ${ADMIN_ANIMAL_COLUMNS} FROM new_animal`,
      [...params, req.user.id]
    );
    return res.status(201).json({ data: rows[0] });
  }));

  admin.put('/animals/:id', route(async (req, res) => {
    if (!POSITIVE_INT.test(req.params.id)) return res.status(404).json({ code: 'animal_not_found' });
    const id = Number(req.params.id);
    const version = parseVersion(req.body?.version);
    if (!version) return res.status(400).json({ code: 'validation_failed', errors: { version: 'required' } });
    const { errors, values } = validateAnimal(req.body);
    if (Object.keys(errors).length) return res.status(400).json({ code: 'validation_failed', errors });

    const setSql = ANIMAL_FIELDS.map((field, i) => `${field} = $${i + 4}`).join(', ');
    const animal = await updateWithAudit(db, {
      id, version, actorId: req.user.id, action: 'update', setSql,
      params: ANIMAL_FIELDS.map((field) => values[field]),
    });
    return animal ? res.json({ data: animal }) : sendUpdateFailure(db, res, id);
  }));

  // 標記已被領養、下架、重新上架（回到待領養）
  admin.patch('/animals/:id/status', route(async (req, res) => {
    if (!POSITIVE_INT.test(req.params.id)) return res.status(404).json({ code: 'animal_not_found' });
    const id = Number(req.params.id);
    const version = parseVersion(req.body?.version);
    const status = req.body?.status;
    if (!version || !STATUSES.includes(status)) {
      return res.status(400).json({ code: 'validation_failed', errors: version ? { status: 'invalid' } : { version: 'required' } });
    }
    const animal = await updateWithAudit(db, {
      id, version, actorId: req.user.id, action: 'status', setSql: 'status = $4', params: [status],
    });
    return animal ? res.json({ data: animal }) : sendUpdateFailure(db, res, id);
  }));

  // ---------- 照片上傳（PNG／JPEG／WebP，小於 10 MB） ----------
  admin.post('/photos',
    express.raw({ type: () => true, limit: MAX_PHOTO_BYTES }),
    route(async (req, res) => {
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const ext = detectImageType(body);
      if (!ext) return res.status(415).json({ code: 'invalid_photo_type' });
      const name = `${randomBytes(16).toString('hex')}.${ext}`;
      await mkdir(uploadDir, { recursive: true });
      await writeFile(path.join(uploadDir, name), body, { flag: 'wx' });
      return res.status(201).json({ photo_url: `/api/uploads/${name}` });
    }));

  // ---------- 管理員查看會員列表（Story 8：唯讀、分頁、依註冊日期新到舊） ----------
  admin.get('/members', route(async (req, res) => {
    const rawPage = req.query.page;
    const rawLimit = req.query.limit;
    const page = rawPage !== undefined && POSITIVE_INT.test(String(rawPage)) ? Number(rawPage) : 1;
    const limitParsed = rawLimit !== undefined && POSITIVE_INT.test(String(rawLimit)) ? Number(rawLimit) : 20;
    const limit = Math.min(limitParsed, 100);
    const offset = (page - 1) * limit;

    const { rows: countRows } = await db.query('SELECT COUNT(*)::int AS total FROM users');
    const totalCount = countRows[0]?.total ?? 0;

    const { rows } = await db.query(
      `SELECT id, email, display_name AS "displayName", role,
              quiz_passed AS "quizPassed", created_at AS "createdAt"
       FROM users
       ORDER BY created_at DESC, id DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    res.json({
      page,
      limit,
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      data: rows,
    });
  }));

  // ---------- 管理員權限 ----------
  admin.get('/users', route(async (_req, res) => {
    const { rows } = await db.query(
      `SELECT id, email, display_name AS "displayName", role, is_system_admin AS "isSystemAdmin"
       FROM users ORDER BY id ASC`
    );
    res.json({ data: rows });
  }));

  // 系統管理員與任何管理員都能把一般會員設為管理員
  admin.post('/users/:id/admin', route(async (req, res) => {
    if (!POSITIVE_INT.test(req.params.id)) return res.status(404).json({ code: 'user_not_found' });
    const { rows } = await db.query(
      `UPDATE users SET role = 'admin' WHERE id = $1 AND role = 'member'
       RETURNING id, email, role, is_system_admin AS "isSystemAdmin"`, [req.params.id]
    );
    if (rows[0]) return res.json(rows[0]);
    const { rows: [user] } = await db.query('SELECT role FROM users WHERE id = $1', [req.params.id]);
    return user ? res.status(409).json({ code: 'already_admin' }) : res.status(404).json({ code: 'user_not_found' });
  }));

  // 只有系統管理員能移除管理員（降回一般會員），且不能移除系統管理員
  admin.delete('/users/:id/admin', route(async (req, res) => {
    if (!req.user.isSystemAdmin) return res.status(403).json({ code: 'forbidden', message: '沒有權限' });
    if (!POSITIVE_INT.test(req.params.id)) return res.status(404).json({ code: 'user_not_found' });
    const { rows } = await db.query(
      `UPDATE users SET role = 'member' WHERE id = $1 AND role = 'admin' AND NOT is_system_admin
       RETURNING id, email, role, is_system_admin AS "isSystemAdmin"`, [req.params.id]
    );
    if (rows[0]) return res.json(rows[0]);
    const { rows: [user] } = await db.query(
      'SELECT role, is_system_admin AS "isSystemAdmin" FROM users WHERE id = $1', [req.params.id]
    );
    if (!user) return res.status(404).json({ code: 'user_not_found' });
    return res.status(409).json({ code: user.isSystemAdmin ? 'cannot_demote_system_admin' : 'not_admin' });
  }));

  admin.use((error, _req, res, next) => {
    if (error.type === 'entity.too.large') return res.status(413).json({ code: 'photo_too_large' });
    return next(error);
  });

  app.use('/api/admin', admin);

  // 已上傳的照片（公開讀取）
  app.use('/api/uploads', express.static(uploadDir, {
    fallthrough: false, index: false, dotfiles: 'deny',
    setHeaders: (res) => res.set('X-Content-Type-Options', 'nosniff'),
  }));
}

module.exports = { registerAdminRoutes, detectImageType, MAX_PHOTO_BYTES };
