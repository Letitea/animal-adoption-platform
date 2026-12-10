const { authRoute, currentUser } = require('./auth');

// 動物編號只接受正整數字串，其他一律當作不存在
const ANIMAL_ID_PATTERN = /^[1-9]\d*$/;

// 申請要附上的快照：最近一次通過的測驗成績、目前的居家條件。$1 = user_id
const SNAPSHOT_CTES = `
  quiz AS (
    SELECT score, total_questions FROM quiz_attempts
    WHERE user_id = $1 AND status = 'submitted' AND passed
    ORDER BY submitted_at DESC LIMIT 1
  ), home AS (
    SELECT jsonb_build_object(
      'housingType', housing_type, 'areaPing', area_ping::double precision,
      'hasBalconyOrYard', has_balcony_or_yard, 'monthlyBudget', monthly_budget,
      'hasActivitySpace', has_activity_space) AS settings
    FROM home_settings WHERE user_id = $1
  )`;

const APPLICATION_FIELDS = `id, animal_id AS "animalId", quiz_score AS "quizScore",
  quiz_total AS "quizTotal", home_settings AS "homeSettings", submitted_at AS "submittedAt"`;

function registerApplicationRoutes(app, db) {
  /** 只有一般會員能申請：訪客 401、管理員 403 */
  const memberRoute = (handler) => authRoute(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const user = await currentUser(req, db);
    if (!user) return res.status(401).json({ code: 'unauthenticated' });
    if (user.role !== 'member') return res.status(403).json({ code: 'forbidden', message: '沒有權限' });
    if (!ANIMAL_ID_PATTERN.test(req.params.id)) return res.status(404).json({ code: 'animal_not_found' });
    return handler(req, res, user, Number(req.params.id));
  });

  // 詳細頁用：這位會員申請過這隻沒有，以及送出時會附上的成績和居家條件
  app.get('/api/animals/:id/application', memberRoute(async (_req, res, user, animalId) => {
    const { rows: [row] } = await db.query(
      `WITH ${SNAPSHOT_CTES}
       SELECT
         (SELECT to_jsonb(a) FROM (
            SELECT ${APPLICATION_FIELDS} FROM adoption_applications
            WHERE user_id = $1 AND animal_id = $2) a) AS application,
         (SELECT score FROM quiz) AS "quizScore",
         (SELECT total_questions FROM quiz) AS "quizTotal",
         (SELECT settings FROM home) AS "homeSettings"`,
      [user.id, animalId]
    );
    return res.json({
      application: row.application,
      preview: {
        quizPassed: Boolean(user.quizPassed) && row.quizScore != null,
        quizScore: row.quizScore,
        quizTotal: row.quizTotal,
        homeSettings: row.homeSettings,
      },
    });
  }));

  // 送出申請。動物用 FOR SHARE 鎖住：管理員同時把牠標成已被領養時，申請不會成立
  app.post('/api/animals/:id/applications', memberRoute(async (_req, res, user, animalId) => {
    if (!user.quizPassed) {
      return res.status(403).json({ code: 'quiz_required', message: '請先通過衛教測驗' });
    }

    const { rows: [created] } = await db.query(
      `WITH ${SNAPSHOT_CTES}, target AS (
         SELECT id FROM animals WHERE id = $2 AND status = 'available' FOR SHARE
       )
       INSERT INTO adoption_applications (user_id, animal_id, quiz_score, quiz_total, home_settings)
       SELECT $1, target.id, quiz.score, quiz.total_questions, home.settings FROM target, quiz, home
       ON CONFLICT (user_id, animal_id) DO NOTHING
       RETURNING ${APPLICATION_FIELDS}`,
      [user.id, animalId]
    );
    if (created) return res.status(201).json(created);

    // 沒有建立：找出原因
    const { rows: [why] } = await db.query(
      `WITH ${SNAPSHOT_CTES}
       SELECT (SELECT status FROM animals WHERE id = $2) AS status,
         EXISTS (SELECT 1 FROM adoption_applications WHERE user_id = $1 AND animal_id = $2) AS applied,
         EXISTS (SELECT 1 FROM quiz) AS "hasQuiz",
         EXISTS (SELECT 1 FROM home) AS "hasSettings"`,
      [user.id, animalId]
    );
    if (!why.status || why.status === 'removed') {
      return res.status(404).json({ code: 'animal_not_found', message: '找不到這隻動物' });
    }
    if (why.applied) return res.status(409).json({ code: 'already_applied', message: '已申請' });
    if (why.status !== 'available') {
      return res.status(409).json({ code: 'animal_adopted', message: '這隻動物已找到家' });
    }
    if (!why.hasQuiz) return res.status(403).json({ code: 'quiz_required', message: '請先通過衛教測驗' });
    if (!why.hasSettings) {
      return res.status(409).json({ code: 'home_settings_required', message: '請先填寫居家環境設定' });
    }
    return res.status(500).json({ code: 'apply_failed', message: '送出失敗，請再試一次' });
  }));
}

module.exports = { registerApplicationRoutes };
