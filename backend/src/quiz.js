const { currentUser } = require('./auth');

const PASSING_SCORE = 8;
const QUIZ_QUESTION_COUNT = 10;
const COOLDOWN_DAYS = 3;

const VALID_SPECIES = new Set(['cat', 'dog', 'general']);
const VALID_TYPES = new Set(['boolean', 'choice']);
const CHOICE_KEYS = ['A', 'B', 'C', 'D'];

const BOOLEAN_OPTIONS = [
  { key: 'true', text: '是' },
  { key: 'false', text: '否' },
];

function sanitizeQuestionForClient(question) {
  return {
    questionId: question.questionId,
    species: question.species,
    questionType: question.questionType,
    prompt: question.prompt,
    options: question.options,
  };
}

function gradeAttempt(questionsSnapshot, answersMap) {
  const answers = answersMap && typeof answersMap === 'object' ? answersMap : {};
  let missingCount = 0;

  for (const q of questionsSnapshot) {
    const val = answers[String(q.questionId)];
    if (typeof val !== 'string' || val.trim() === '') {
      missingCount += 1;
    }
  }

  if (missingCount > 0) {
    return {
      ok: false,
      code: 'INCOMPLETE_ANSWERS',
      missingCount,
      message: `還有 ${missingCount} 題沒作答`,
    };
  }

  let score = 0;
  const wrongQuestions = [];

  for (const q of questionsSnapshot) {
    const selectedAnswer = String(answers[String(q.questionId)]).trim();
    if (selectedAnswer === q.correctAnswer) {
      score += 1;
    } else {
      wrongQuestions.push({
        questionId: q.questionId,
        species: q.species,
        questionType: q.questionType,
        prompt: q.prompt,
        options: q.options,
        selectedAnswer,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation ?? null,
      });
    }
  }

  return {
    ok: true,
    score,
    totalQuestions: questionsSnapshot.length,
    passed: score >= PASSING_SCORE,
    wrongQuestions,
  };
}

function validateQuestionInput(body) {
  const { species, questionType, prompt, options, correctAnswer, explanation } = body ?? {};

  if (!VALID_SPECIES.has(species)) {
    return { valid: false, message: '題目適用類別必須為 cat、dog 或 general' };
  }
  if (!VALID_TYPES.has(questionType)) {
    return { valid: false, message: '題型必須為 boolean（是非）或 choice（選擇）' };
  }
  if (typeof prompt !== 'string' || prompt.trim() === '') {
    return { valid: false, message: '請輸入題目內容' };
  }

  const trimmedPrompt = prompt.trim();
  const trimmedExplanation =
    typeof explanation === 'string' && explanation.trim() !== '' ? explanation.trim() : null;

  if (questionType === 'boolean') {
    if (correctAnswer !== 'true' && correctAnswer !== 'false') {
      return { valid: false, message: '是非題正確答案必須為 true（是）或 false（否）' };
    }
    return {
      valid: true,
      data: {
        species,
        questionType,
        prompt: trimmedPrompt,
        options: BOOLEAN_OPTIONS,
        correctAnswer,
        explanation: trimmedExplanation,
      },
    };
  }

  // choice
  if (!Array.isArray(options) || options.length !== 4) {
    return { valid: false, message: '選擇題必須提供 A、B、C、D 四個選項' };
  }

  const normalizedOptions = [];
  for (let i = 0; i < 4; i += 1) {
    const expectedKey = CHOICE_KEYS[i];
    const item = options[i];
    const text = typeof item === 'string' ? item.trim() : item?.text?.trim?.() ?? '';
    if (!text) {
      return { valid: false, message: `選項 ${expectedKey} 不可為空白` };
    }
    normalizedOptions.push({ key: expectedKey, text });
  }

  if (!CHOICE_KEYS.includes(correctAnswer)) {
    return { valid: false, message: '選擇題正確答案必須為 A、B、C 或 D' };
  }

  return {
    valid: true,
    data: {
      species,
      questionType,
      prompt: trimmedPrompt,
      options: normalizedOptions,
      correctAnswer,
      explanation: trimmedExplanation,
    },
  };
}

const quizRoute = (handler) => (req, res, next) => handler(req, res).catch(next);

function formatQuestionRow(row) {
  return {
    id: Number(row.id),
    species: row.species,
    questionType: row.question_type,
    prompt: row.prompt,
    options: row.options,
    correctAnswer: row.correct_answer,
    explanation: row.explanation,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function registerQuizRoutes(app, db) {
  app.get('/api/quiz/status', quizRoute(async (req, res) => {
    const user = await currentUser(req, db);
    if (!user) return res.status(401).json({ code: 'UNAUTHORIZED', message: '請先登入' });

    res.set('Cache-Control', 'no-store');

    const now = new Date();
    const nextRetryAt = user.quizNextRetryAt ? new Date(user.quizNextRetryAt) : null;
    const inCooldown = !user.quizPassed && nextRetryAt !== null && nextRetryAt > now;

    const { rows: activeRows } = await db.query(
      `SELECT id, species, questions_snapshot, started_at
       FROM quiz_attempts
       WHERE user_id = $1 AND status = 'in_progress'
       ORDER BY started_at DESC
       LIMIT 1`,
      [user.id]
    );

    const { rows: lastRows } = await db.query(
      `SELECT id, species, score, total_questions, passed, wrong_questions, submitted_at
       FROM quiz_attempts
       WHERE user_id = $1 AND status = 'submitted'
       ORDER BY submitted_at DESC
       LIMIT 1`,
      [user.id]
    );

    const active = activeRows[0]
      ? {
          attemptId: Number(activeRows[0].id),
          species: activeRows[0].species,
          questions: activeRows[0].questions_snapshot.map(sanitizeQuestionForClient),
          startedAt: activeRows[0].started_at,
        }
      : null;

    const lastAttempt = lastRows[0]
      ? {
          attemptId: Number(lastRows[0].id),
          species: lastRows[0].species,
          score: lastRows[0].score,
          totalQuestions: lastRows[0].total_questions,
          passed: lastRows[0].passed,
          wrongQuestions: lastRows[0].wrong_questions ?? [],
          submittedAt: lastRows[0].submitted_at,
        }
      : null;

    return res.json({
      passed: Boolean(user.quizPassed),
      nextRetryAt: user.quizNextRetryAt ?? null,
      inCooldown,
      activeAttempt: active,
      lastAttempt,
    });
  }));

  app.post('/api/quiz/start', quizRoute(async (req, res) => {
    const user = await currentUser(req, db);
    if (!user) return res.status(401).json({ code: 'UNAUTHORIZED', message: '請先登入' });

    const { species } = req.body ?? {};
    if (species !== 'cat' && species !== 'dog') {
      return res.status(400).json({ code: 'INVALID_SPECIES', message: '請選擇貓咪或狗狗測驗' });
    }

    if (user.quizPassed) {
      return res.status(409).json({
        code: 'ALREADY_PASSED',
        message: '您已通過衛教測驗，無需重複作答',
      });
    }

    const now = new Date();
    if (user.quizNextRetryAt && new Date(user.quizNextRetryAt) > now) {
      return res.status(403).json({
        code: 'QUIZ_COOLDOWN',
        nextRetryAt: user.quizNextRetryAt,
        message: '上次衛教測驗未通過，需等待 3 天後才能重考',
      });
    }

    // 若該使用者已有進行中的測驗，回傳固定題目（不因後台編輯而變動）
    const { rows: existingRows } = await db.query(
      `SELECT id, species, questions_snapshot, started_at
       FROM quiz_attempts
       WHERE user_id = $1 AND status = 'in_progress'
       ORDER BY started_at DESC
       LIMIT 1`,
      [user.id]
    );

    if (existingRows.length > 0 && existingRows[0].species === species) {
      const existing = existingRows[0];
      return res.json({
        attemptId: Number(existing.id),
        species: existing.species,
        questions: existing.questions_snapshot.map(sanitizeQuestionForClient),
        startedAt: existing.started_at,
      });
    }

    // 抽出 10 題（指定動物類別 + 通用題目）
    const { rows: picked } = await db.query(
      `SELECT id, species, question_type, prompt, options, correct_answer, explanation
       FROM quiz_questions
       WHERE species IN ($1, 'general')
       ORDER BY RANDOM()
       LIMIT $2`,
      [species, QUIZ_QUESTION_COUNT]
    );

    if (picked.length < QUIZ_QUESTION_COUNT) {
      return res.status(400).json({
        code: 'INSUFFICIENT_QUESTIONS',
        message: `目前題庫題目不足 ${QUIZ_QUESTION_COUNT} 題，請聯絡管理員補充題庫`,
      });
    }

    const snapshot = picked.map((q) => ({
      questionId: Number(q.id),
      species: q.species,
      questionType: q.question_type,
      prompt: q.prompt,
      options: q.options,
      correctAnswer: q.correct_answer,
      explanation: q.explanation,
    }));

    // 若使用者切換了不同物種重開測驗，清除舊的未送出嘗試
    await db.query(
      `DELETE FROM quiz_attempts WHERE user_id = $1 AND status = 'in_progress'`,
      [user.id]
    );

    const { rows: inserted } = await db.query(
      `INSERT INTO quiz_attempts (user_id, species, questions_snapshot, total_questions, status)
       VALUES ($1, $2, $3::jsonb, $4, 'in_progress')
       RETURNING id, started_at`,
      [user.id, species, JSON.stringify(snapshot), QUIZ_QUESTION_COUNT]
    );

    return res.status(201).json({
      attemptId: Number(inserted[0].id),
      species,
      questions: snapshot.map(sanitizeQuestionForClient),
      startedAt: inserted[0].started_at,
    });
  }));

  app.post('/api/quiz/attempts/:id/submit', quizRoute(async (req, res) => {
    const user = await currentUser(req, db);
    if (!user) return res.status(401).json({ code: 'UNAUTHORIZED', message: '請先登入' });

    const attemptId = Number(req.params.id);
    if (!Number.isInteger(attemptId) || attemptId <= 0) {
      return res.status(404).json({ code: 'ATTEMPT_NOT_FOUND', message: '找不到測驗紀錄' });
    }

    const { rows } = await db.query(
      `SELECT id, species, questions_snapshot, status
       FROM quiz_attempts
       WHERE id = $1 AND user_id = $2`,
      [attemptId, user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ code: 'ATTEMPT_NOT_FOUND', message: '找不到測驗紀錄' });
    }

    const attempt = rows[0];
    if (attempt.status === 'submitted') {
      return res.status(409).json({ code: 'ALREADY_SUBMITTED', message: '此測驗已送出評分' });
    }

    const result = gradeAttempt(attempt.questions_snapshot, req.body?.answers);
    if (!result.ok) {
      return res.status(400).json({
        code: result.code,
        missingCount: result.missingCount,
        message: result.message,
      });
    }

    const nextRetryAt = result.passed
      ? null
      : new Date(Date.now() + COOLDOWN_DAYS * 24 * 60 * 60 * 1000).toISOString();

    await db.query(
      `UPDATE quiz_attempts
       SET answers = $1::jsonb,
           score = $2,
           passed = $3,
           wrong_questions = $4::jsonb,
           status = 'submitted',
           submitted_at = NOW()
       WHERE id = $5`,
      [
        JSON.stringify(req.body.answers),
        result.score,
        result.passed,
        JSON.stringify(result.wrongQuestions),
        attemptId,
      ]
    );

    if (result.passed) {
      await db.query(
        `UPDATE users
         SET quiz_passed = TRUE,
             quiz_passed_at = NOW(),
             quiz_next_retry_at = NULL
         WHERE id = $1`,
        [user.id]
      );
    } else {
      await db.query(
        `UPDATE users
         SET quiz_next_retry_at = $1
         WHERE id = $2`,
        [nextRetryAt, user.id]
      );
    }

    return res.json({
      attemptId,
      species: attempt.species,
      score: result.score,
      totalQuestions: result.totalQuestions,
      passed: result.passed,
      wrongQuestions: result.wrongQuestions,
      nextRetryAt,
    });
  }));

  // --- Admin 題庫管理 API ---
  app.get('/api/admin/quiz/questions', quizRoute(async (req, res) => {
    const user = await currentUser(req, db);
    if (user?.role !== 'admin') return res.status(403).json({ message: '沒有權限' });

    res.set('Cache-Control', 'no-store');
    const species = req.query.species;
    const hasFilter = VALID_SPECIES.has(species);

    const { rows } = hasFilter
      ? await db.query(
          `SELECT id, species, question_type, prompt, options, correct_answer, explanation, created_at, updated_at
           FROM quiz_questions
           WHERE species = $1
           ORDER BY id DESC`,
          [species]
        )
      : await db.query(
          `SELECT id, species, question_type, prompt, options, correct_answer, explanation, created_at, updated_at
           FROM quiz_questions
           ORDER BY id DESC`
        );

    return res.json({
      count: rows.length,
      data: rows.map(formatQuestionRow),
    });
  }));

  app.post('/api/admin/quiz/questions', quizRoute(async (req, res) => {
    const user = await currentUser(req, db);
    if (user?.role !== 'admin') return res.status(403).json({ message: '沒有權限' });

    const validation = validateQuestionInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({ code: 'INVALID_QUESTION', message: validation.message });
    }

    const d = validation.data;
    const { rows } = await db.query(
      `INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6)
       RETURNING id, species, question_type, prompt, options, correct_answer, explanation, created_at, updated_at`,
      [d.species, d.questionType, d.prompt, JSON.stringify(d.options), d.correctAnswer, d.explanation]
    );

    return res.status(201).json({ data: formatQuestionRow(rows[0]) });
  }));

  app.put('/api/admin/quiz/questions/:id', quizRoute(async (req, res) => {
    const user = await currentUser(req, db);
    if (user?.role !== 'admin') return res.status(403).json({ message: '沒有權限' });

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(404).json({ code: 'QUESTION_NOT_FOUND', message: '找不到該題目' });
    }

    const validation = validateQuestionInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({ code: 'INVALID_QUESTION', message: validation.message });
    }

    const d = validation.data;
    const { rows } = await db.query(
      `UPDATE quiz_questions
       SET species = $1,
           question_type = $2,
           prompt = $3,
           options = $4::jsonb,
           correct_answer = $5,
           explanation = $6,
           updated_at = NOW()
       WHERE id = $7
       RETURNING id, species, question_type, prompt, options, correct_answer, explanation, created_at, updated_at`,
      [d.species, d.questionType, d.prompt, JSON.stringify(d.options), d.correctAnswer, d.explanation, id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ code: 'QUESTION_NOT_FOUND', message: '找不到該題目' });
    }

    return res.json({ data: formatQuestionRow(rows[0]) });
  }));

  app.delete('/api/admin/quiz/questions/:id', quizRoute(async (req, res) => {
    const user = await currentUser(req, db);
    if (user?.role !== 'admin') return res.status(403).json({ message: '沒有權限' });

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(404).json({ code: 'QUESTION_NOT_FOUND', message: '找不到該題目' });
    }

    const { rowCount } = await db.query('DELETE FROM quiz_questions WHERE id = $1', [id]);
    if (rowCount === 0) {
      return res.status(404).json({ code: 'QUESTION_NOT_FOUND', message: '找不到該題目' });
    }

    return res.status(204).end();
  }));
}

module.exports = {
  PASSING_SCORE,
  QUIZ_QUESTION_COUNT,
  COOLDOWN_DAYS,
  sanitizeQuestionForClient,
  gradeAttempt,
  validateQuestionInput,
  registerQuizRoutes,
};
