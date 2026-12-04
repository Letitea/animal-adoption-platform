const { validPassword, hashPassword } = require('./password');

/**
 * 啟動時確保有一位系統管理員。
 * 已經有系統管理員就不動；否則用 SYSTEM_ADMIN_EMAIL／SYSTEM_ADMIN_PASSWORD 建立
 * （Email 已註冊時，把該帳號升為系統管理員並改用設定的密碼）。
 */
async function ensureSystemAdmin(db, env = process.env, log = console) {
  const { rows } = await db.query('SELECT id FROM users WHERE is_system_admin');
  if (rows.length) return 'exists';

  const email = env.SYSTEM_ADMIN_EMAIL?.trim().toLowerCase() ?? '';
  const password = env.SYSTEM_ADMIN_PASSWORD;
  if (!email || !password) {
    log.warn('No system administrator exists. Set SYSTEM_ADMIN_EMAIL and SYSTEM_ADMIN_PASSWORD to create one.');
    return 'skipped';
  }
  if (email.length > 254 || !/^[^@\s\0]+@[^@\s\0]+\.[^@\s\0]+$/.test(email)) {
    throw new Error('SYSTEM_ADMIN_EMAIL is not a valid email.');
  }
  if (!validPassword(password)) {
    throw new Error('SYSTEM_ADMIN_PASSWORD does not meet the password policy.');
  }

  await db.query(
    `INSERT INTO users (email, display_name, password_hash, role, is_system_admin)
     VALUES ($1, $2, $3, 'admin', TRUE)
     ON CONFLICT (email) DO UPDATE
       SET role = 'admin', is_system_admin = TRUE, password_hash = EXCLUDED.password_hash`,
    [email, [...email.split('@')[0]].slice(0, 100).join(''), await hashPassword(password)]
  );
  log.log(`System administrator ${email} created.`);
  return 'created';
}

module.exports = { ensureSystemAdmin };
