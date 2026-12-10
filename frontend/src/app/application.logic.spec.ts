import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  animalStatusTag, applyErrorOutcome, formatQuizScore, formatSubmittedAt, homeSettingsRows, summarizeHomeSettings,
} from './application.logic.ts';

const settings = {
  housingType: 'apartment' as const, areaPing: 25, hasBalconyOrYard: true, monthlyBudget: 3000, hasActivitySpace: null,
};

test('formats the quiz score as score/total', () => {
  assert.equal(formatQuizScore(9, 10), '9/10');
  assert.equal(formatQuizScore(null, 10), '—');
});

test('lists home settings and shows the optional activity space as 未填', () => {
  assert.deepEqual(homeSettingsRows(settings), [
    { label: '住宅類型', value: '公寓' },
    { label: '坪數', value: '25 坪' },
    { label: '陽台或庭院', value: '有' },
    { label: '每月預算', value: '3,000 元' },
    { label: '活動空間', value: '未填' },
  ]);
  assert.equal(homeSettingsRows({ ...settings, hasActivitySpace: false })[4].value, '沒有');
  assert.equal(summarizeHomeSettings(settings), '公寓 · 25 坪 · 有陽台或庭院 · 每月預算 3,000 元 · 活動空間未填');
});

test('maps apply failures to what the page shows', () => {
  assert.deepEqual(applyErrorOutcome(409, 'animal_adopted'), { kind: 'adopted', message: '這隻動物已找到家' });
  assert.deepEqual(applyErrorOutcome(409, 'already_applied'), { kind: 'applied' });
  assert.deepEqual(applyErrorOutcome(404, 'animal_not_found'), { kind: 'notFound', message: '找不到這隻動物' });
  assert.deepEqual(applyErrorOutcome(403, 'quiz_required'), { kind: 'blocked', message: '請先通過衛教測驗' });
  assert.deepEqual(applyErrorOutcome(409, 'home_settings_required'), { kind: 'blocked', message: '請先填寫居家環境設定' });
  // X2：網路斷線（status 0）或伺服器錯誤都請使用者再試一次
  assert.deepEqual(applyErrorOutcome(0, undefined), { kind: 'retry', message: '送出失敗，請再試一次' });
  assert.deepEqual(applyErrorOutcome(500, undefined), { kind: 'retry', message: '送出失敗，請再試一次' });
});

test('labels the current animal status next to its name', () => {
  assert.equal(animalStatusTag('adopted'), '已被領養');
  assert.equal(animalStatusTag('removed'), '已下架');
  assert.equal(animalStatusTag('available'), null);
});

test('formats the submitted time in local time', () => {
  assert.equal(formatSubmittedAt(new Date(2026, 11, 10, 9, 5).toISOString()), '2026/12/10 09:05');
  assert.equal(formatSubmittedAt('nope'), '—');
});
