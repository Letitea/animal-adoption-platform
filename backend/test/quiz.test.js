const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../src/app');
const {
  gradeAttempt,
  sanitizeQuestionForClient,
  validateQuestionInput,
} = require('../src/quiz');

function makeQuestion(id, species = 'general', type = 'choice', correct = 'A') {
  return {
    id,
    species,
    question_type: type,
    prompt: `Question ${id}`,
    options:
      type === 'boolean'
        ? [
            { key: 'true', text: '是' },
            { key: 'false', text: '否' },
          ]
        : [
            { key: 'A', text: 'Opt A' },
            { key: 'B', text: 'Opt B' },
            { key: 'C', text: 'Opt C' },
            { key: 'D', text: 'Opt D' },
          ],
    correct_answer: correct,
    explanation: `Exp ${id}`,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

function createFakeQuizDb() {
  const users = new Map([
    [
      1,
      {
        id: 1,
        email: 'xiaomei@example.com',
        displayName: '小美',
        role: 'member',
        quizPassed: false,
        quizNextRetryAt: null,
      },
    ],
    [
      2,
      {
        id: 2,
        email: 'aming@example.com',
        displayName: '阿明',
        role: 'member',
        quizPassed: false,
        quizNextRetryAt: null,
      },
    ],
    [
      99,
      {
        id: 99,
        email: 'admin@example.com',
        displayName: 'Admin',
        role: 'admin',
        quizPassed: false,
        quizNextRetryAt: null,
      },
    ],
  ]);

  const tokenToUserId = new Map([
    ['a'.repeat(64), 1],
    ['b'.repeat(64), 2],
    ['c'.repeat(64), 99],
  ]);

  // 6 general + 5 cat + 5 dog = 16 questions
  const questions = [];
  for (let i = 1; i <= 6; i += 1) {
    questions.push(makeQuestion(i, 'general', i % 2 === 0 ? 'boolean' : 'choice', i % 2 === 0 ? 'true' : 'B'));
  }
  for (let i = 7; i <= 11; i += 1) {
    questions.push(makeQuestion(i, 'cat', 'choice', 'A'));
  }
  for (let i = 12; i <= 16; i += 1) {
    questions.push(makeQuestion(i, 'dog', 'choice', 'C'));
  }
  let nextQuestionId = 17;
  const attempts = [];
  let nextAttemptId = 1;

  const db = {
    questions,
    users,
    attempts,
    async query(sql, params = []) {
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized.includes('FROM user_sessions JOIN users')) {
        // currentUser lookup: accept any matching user by token_hash or mock via cookie
        // For simplicity in test, we map token_hash in tokenToUserId via digest
        const { createHash } = require('node:crypto');
        const hash = params[0];
        for (const [rawToken, uid] of tokenToUserId.entries()) {
          if (createHash('sha256').update(rawToken).digest('hex') === hash) {
            return { rows: [users.get(uid)] };
          }
        }
        return { rows: [] };
      }

      if (normalized.startsWith('SELECT id, species, questions_snapshot, started_at FROM quiz_attempts')) {
        const uid = params[0];
        const found = attempts.filter((a) => a.user_id === uid && a.status === 'in_progress');
        return { rows: found.slice(-1) };
      }

      if (normalized.startsWith('SELECT id, species, score, total_questions, passed, wrong_questions, submitted_at FROM quiz_attempts')) {
        const uid = params[0];
        const found = attempts.filter((a) => a.user_id === uid && a.status === 'submitted');
        return { rows: found.slice(-1) };
      }

      if (normalized.includes('FROM quiz_questions WHERE species IN ($1, \'general\')')) {
        const species = params[0];
        const limit = params[1];
        const pool = questions.filter((q) => q.species === species || q.species === 'general');
        return { rows: pool.slice(0, limit) };
      }

      if (normalized.startsWith('DELETE FROM quiz_attempts WHERE user_id = $1')) {
        const uid = params[0];
        for (let i = attempts.length - 1; i >= 0; i -= 1) {
          if (attempts[i].user_id === uid && attempts[i].status === 'in_progress') {
            attempts.splice(i, 1);
          }
        }
        return { rowCount: 1, rows: [] };
      }

      if (normalized.startsWith('INSERT INTO quiz_attempts')) {
        const [userId, species, snapshotJson, totalQuestions] = params;
        const attempt = {
          id: nextAttemptId++,
          user_id: userId,
          species,
          questions_snapshot: JSON.parse(snapshotJson),
          total_questions: totalQuestions,
          status: 'in_progress',
          started_at: new Date().toISOString(),
          answers: null,
          score: null,
          passed: null,
          wrong_questions: null,
          submitted_at: null,
        };
        attempts.push(attempt);
        return { rows: [{ id: attempt.id, started_at: attempt.started_at }] };
      }

      if (normalized.startsWith('SELECT id, species, questions_snapshot, status FROM quiz_attempts')) {
        const [attemptId, uid] = params;
        const found = attempts.find((a) => a.id === attemptId && a.user_id === uid);
        return { rows: found ? [found] : [] };
      }

      if (normalized.startsWith('UPDATE quiz_attempts')) {
        const [answersJson, score, passed, wrongJson, attemptId] = params;
        const found = attempts.find((a) => a.id === attemptId);
        if (found) {
          found.answers = JSON.parse(answersJson);
          found.score = score;
          found.passed = passed;
          found.wrong_questions = JSON.parse(wrongJson);
          found.status = 'submitted';
          found.submitted_at = new Date().toISOString();
        }
        return { rowCount: 1, rows: [] };
      }

      if (normalized.startsWith('UPDATE users SET quiz_passed = TRUE')) {
        const u = users.get(params[0]);
        u.quizPassed = true;
        u.quizNextRetryAt = null;
        return { rowCount: 1, rows: [] };
      }

      if (normalized.startsWith('UPDATE users SET quiz_next_retry_at = $1')) {
        const [nextRetryAt, uid] = params;
        users.get(uid).quizNextRetryAt = nextRetryAt;
        return { rowCount: 1, rows: [] };
      }

      if (normalized.includes('FROM quiz_questions ORDER BY id DESC')) {
        return { rows: [...questions].reverse() };
      }

      if (normalized.startsWith('INSERT INTO quiz_questions')) {
        const [species, questionType, prompt, optionsJson, correctAnswer, explanation] = params;
        const q = {
          id: nextQuestionId++,
          species,
          question_type: questionType,
          prompt,
          options: JSON.parse(optionsJson),
          correct_answer: correctAnswer,
          explanation,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        questions.push(q);
        return { rows: [q] };
      }

      if (normalized.startsWith('UPDATE quiz_questions')) {
        const [species, questionType, prompt, optionsJson, correctAnswer, explanation, id] = params;
        const q = questions.find((item) => item.id === id);
        if (!q) return { rows: [] };
        q.species = species;
        q.question_type = questionType;
        q.prompt = prompt;
        q.options = JSON.parse(optionsJson);
        q.correct_answer = correctAnswer;
        q.explanation = explanation;
        q.updated_at = new Date().toISOString();
        return { rows: [q] };
      }

      if (normalized.startsWith('DELETE FROM quiz_questions')) {
        const idx = questions.findIndex((item) => item.id === params[0]);
        if (idx === -1) return { rowCount: 0 };
        questions.splice(idx, 1);
        return { rowCount: 1 };
      }

      throw new Error(`Unhandled SQL in fake db: ${normalized}`);
    },
  };

  return db;
}

test('ECT Q1 (9/10 pass) & Q2 (7/10 fail, 5/10 fail) and X2 (incomplete answers)', () => {
  const snapshot = Array.from({ length: 10 }, (_, idx) => ({
    questionId: idx + 1,
    species: 'general',
    questionType: 'choice',
    prompt: `Q${idx + 1}`,
    options: [{ key: 'A', text: 'A' }, { key: 'B', text: 'B' }],
    correctAnswer: 'A',
    explanation: null,
  }));

  // X2: 第 10 題沒作答
  const incompleteAnswers = {};
  for (let i = 1; i <= 9; i += 1) incompleteAnswers[String(i)] = 'A';
  const x2 = gradeAttempt(snapshot, incompleteAnswers);
  assert.equal(x2.ok, false);
  assert.equal(x2.code, 'INCOMPLETE_ANSWERS');
  assert.equal(x2.missingCount, 1);
  assert.equal(x2.message, '還有 1 題沒作答');

  // Q1 / AC1 / N1: 答對 9 題 -> 通過
  const nineRight = { ...incompleteAnswers, '10': 'B' };
  const q1 = gradeAttempt(snapshot, nineRight);
  assert.equal(q1.ok, true);
  assert.equal(q1.score, 9);
  assert.equal(q1.passed, true);
  assert.equal(q1.wrongQuestions.length, 1);

  // 邊界值 X1: 答對 7 題 -> 不通過
  const sevenRight = { ...nineRight, '8': 'B', '9': 'B' };
  const x1 = gradeAttempt(snapshot, sevenRight);
  assert.equal(x1.ok, true);
  assert.equal(x1.score, 7);
  assert.equal(x1.passed, false);
  assert.equal(x1.wrongQuestions.length, 3);

  // Q2 / AC2: 答對 5 題 -> 不通過，列出 5 題錯題與正確答案
  const fiveRight = { ...sevenRight, '6': 'B', '7': 'B' };
  const q2 = gradeAttempt(snapshot, fiveRight);
  assert.equal(q2.ok, true);
  assert.equal(q2.score, 5);
  assert.equal(q2.passed, false);
  assert.equal(q2.wrongQuestions.length, 5);
  assert.equal(q2.wrongQuestions[0].correctAnswer, 'A');
});

test('P2: sanitizeQuestionForClient never exposes correctAnswer or explanation', () => {
  const safe = sanitizeQuestionForClient({
    questionId: 1,
    species: 'cat',
    questionType: 'boolean',
    prompt: 'Test?',
    options: [{ key: 'true', text: '是' }, { key: 'false', text: '否' }],
    correctAnswer: 'true',
    explanation: 'Secret',
  });
  assert.equal('correctAnswer' in safe, false);
  assert.equal('explanation' in safe, false);
});

test('validateQuestionInput validates boolean and choice questions', () => {
  const bad = validateQuestionInput({ species: 'fish', questionType: 'boolean', prompt: 'x', correctAnswer: 'true' });
  assert.equal(bad.valid, false);

  const goodBool = validateQuestionInput({
    species: 'cat',
    questionType: 'boolean',
    prompt: '貓咪需要打疫苗嗎？',
    correctAnswer: 'true',
  });
  assert.equal(goodBool.valid, true);
  assert.equal(goodBool.data.options.length, 2);
});

test('Full API flow: start cat quiz (no answers leaked), snapshot locked when admin edits, 3-day cooldown on fail, pass saved', async () => {
  const db = createFakeQuizDb();
  const app = createApp(db);

  const xiaomeiCookie = `adoption_session=${'a'.repeat(64)}`;
  const amingCookie = `adoption_session=${'b'.repeat(64)}`;
  const adminCookie = `adoption_session=${'c'.repeat(64)}`;

  // 1. 非 admin 不能進題庫管理
  const forbidden = await request(app)
    .get('/api/admin/quiz/questions')
    .set('Cookie', amingCookie);
  assert.equal(forbidden.status, 403);

  // 2. 小美開始貓咪測驗 -> 抽出 10 題 (僅 cat + general)，且不含 correctAnswer (P2)
  const startRes = await request(app)
    .post('/api/quiz/start')
    .set('Cookie', xiaomeiCookie)
    .send({ species: 'cat' });
  assert.equal(startRes.status, 201);
  assert.equal(startRes.body.questions.length, 10);
  for (const q of startRes.body.questions) {
    assert.ok(q.species === 'cat' || q.species === 'general');
    assert.equal(q.correctAnswer, undefined);
  }

  // 3. 題目固定：小美測驗進行中，管理員把第 1 題答案從 B 改成 C (I1)
  const editRes = await request(app)
    .put('/api/admin/quiz/questions/1')
    .set('Cookie', adminCookie)
    .send({
      species: 'general',
      questionType: 'choice',
      prompt: 'Edited Q1',
      options: ['A', 'B', 'C', 'D'],
      correctAnswer: 'C',
    });
  assert.equal(editRes.status, 200);

  // 小美用原本的答案 (第1題仍是 B) 送出 -> 小美這場測驗仍用舊答案 B 判分 (固定不變)
  const answersXiaomei = {};
  for (const q of startRes.body.questions) {
    const orig = q.questionId === 1 ? 'B' : db.questions.find((item) => item.id === q.questionId).correct_answer;
    answersXiaomei[String(q.questionId)] = orig;
  }
  const passRes = await request(app)
    .post(`/api/quiz/attempts/${startRes.body.attemptId}/submit`)
    .set('Cookie', xiaomeiCookie)
    .send({ answers: answersXiaomei });
  assert.equal(passRes.status, 200);
  assert.equal(passRes.body.score, 10);
  assert.equal(passRes.body.passed, true);

  // N2 / AC5: 小美通過後 /api/session 回傳 quizPassed: true
  const sessionRes = await request(app)
    .get('/api/session')
    .set('Cookie', xiaomeiCookie);
  assert.equal(sessionRes.status, 200);
  assert.equal(sessionRes.body.quizPassed, true);

  // 4. 阿明之後才開始測驗 -> 第 1 題用管理員改過的 C 判分 (I1)，且故意答錯超過 3 題
  const amingStart = await request(app)
    .post('/api/quiz/start')
    .set('Cookie', amingCookie)
    .send({ species: 'dog' });
  assert.equal(amingStart.status, 201);
  assert.equal(amingStart.body.questions.length, 10);
  for (const q of amingStart.body.questions) {
    assert.ok(q.species === 'dog' || q.species === 'general');
  }

  const amingAnswers = {};
  amingStart.body.questions.forEach((q, idx) => {
    const correct = db.questions.find((item) => item.id === q.questionId).correct_answer;
    if (idx < 5) {
      amingAnswers[String(q.questionId)] = correct;
    } else {
      amingAnswers[String(q.questionId)] = q.questionType === 'boolean' ? (correct === 'true' ? 'false' : 'true') : (correct === 'A' ? 'D' : 'A');
    }
  });

  const failRes = await request(app)
    .post(`/api/quiz/attempts/${amingStart.body.attemptId}/submit`)
    .set('Cookie', amingCookie)
    .send({ answers: amingAnswers });
  assert.equal(failRes.status, 200);
  assert.equal(failRes.body.score, 5);
  assert.equal(failRes.body.passed, false);
  assert.equal(failRes.body.wrongQuestions.length, 5);
  assert.ok(failRes.body.nextRetryAt);

  // 阿明未滿 3 天再按開始測驗 -> 403 QUIZ_COOLDOWN
  const cooldownRes = await request(app)
    .post('/api/quiz/start')
    .set('Cookie', amingCookie)
    .send({ species: 'dog' });
  assert.equal(cooldownRes.status, 403);
  assert.equal(cooldownRes.body.code, 'QUIZ_COOLDOWN');
});
