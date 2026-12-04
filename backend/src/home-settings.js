const { authRoute, currentUser } = require('./auth');
const dogSpecies = /[狗犬]|^dogs?$/i;

const fields = `housing_type AS "housingType", area_ping::double precision AS "areaPing",
  has_balcony_or_yard AS "hasBalconyOrYard", monthly_budget AS "monthlyBudget",
  has_activity_space AS "hasActivitySpace"`;

function validate(input) {
  const missing = (value) => value == null || value === '';
  const rules = {
    housingType: ['studio', 'apartment', 'townhouse'].includes(input.housingType),
    areaPing: Number.isSafeInteger(input.areaPing) && input.areaPing > 0,
    hasBalconyOrYard: typeof input.hasBalconyOrYard === 'boolean',
    monthlyBudget: Number.isInteger(input.monthlyBudget) && input.monthlyBudget >= 0 && input.monthlyBudget <= 100000,
    hasActivitySpace: missing(input.hasActivitySpace) || typeof input.hasActivitySpace === 'boolean',
  };
  return Object.fromEntries(Object.entries(rules).filter(([, valid]) => !valid)
    .map(([key]) => [key, missing(input[key]) ? 'required' : 'invalid']));
}

function registerHomeSettingsRoutes(app, db, animalColumns) {
  const requireRole = (role, handler) => authRoute(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const user = await currentUser(req, db);
    if (!user) return res.sendStatus(401);
    if (user.role !== role) return res.sendStatus(403);
    return handler(req, res, user.id);
  });

  async function readSettings(userId) {
    const { rows: [settings] } = await db.query(`SELECT ${fields} FROM home_settings WHERE user_id = $1`, [userId]);
    return settings ?? null;
  }

  app.get('/api/home-settings', requireRole('member', async (_req, res, userId) => {
    return res.json(await readSettings(userId));
  }));

  app.put('/api/home-settings', requireRole('member', async (req, res, userId) => {
    const input = req.body ?? {};
    const errors = validate(input);
    if (Object.keys(errors).length) return res.status(400).json({ errors });
    const { housingType, areaPing, hasBalconyOrYard, monthlyBudget, hasActivitySpace } = input;
    const { rows: [saved] } = await db.query(`
      INSERT INTO home_settings (user_id, housing_type, area_ping, has_balcony_or_yard, monthly_budget, has_activity_space)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (user_id) DO UPDATE SET
        housing_type = EXCLUDED.housing_type, area_ping = EXCLUDED.area_ping,
        has_balcony_or_yard = EXCLUDED.has_balcony_or_yard, monthly_budget = EXCLUDED.monthly_budget,
        has_activity_space = EXCLUDED.has_activity_space
      RETURNING ${fields}`, [userId, housingType, areaPing, hasBalconyOrYard, monthlyBudget,
      typeof hasActivitySpace === 'boolean' ? hasActivitySpace : null]);
    return res.json(saved);
  }));

  app.get('/api/admin/home-settings', requireRole('admin', async (req, res) => {
    const email = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
    if (!email || email.length > 254 || email.includes('\0')) return res.sendStatus(400);
    const { rows: [member] } = await db.query("SELECT id FROM users WHERE email = $1 AND role = 'member'", [email]);
    if (!member) return res.sendStatus(404);
    return res.json(await readSettings(member.id));
  }));

  app.get('/api/recommendations', requireRole('member', async (_req, res, userId) => {
    const settings = await readSettings(userId);
    if (!settings) return res.status(409).json({ code: 'home_settings_required' });
    const { housingType, areaPing, monthlyBudget } = settings;
    const { rows } = await db.query(`
      SELECT ${animalColumns} FROM animals
      WHERE status = 'available' AND monthly_cost <= $1
      ORDER BY monthly_cost, id`, [monthlyBudget]);
    const allowLargeDogs = housingType !== 'studio' && areaPing > 10;
    const data = allowLargeDogs ? rows : rows.filter((animal) =>
      animal.size?.trim() !== '大型' || !dogSpecies.test(animal.species.trim()));
    return res.json({ housingType, areaPing, monthlyBudget, count: data.length, data });
  }));
}

module.exports = { registerHomeSettingsRoutes };
