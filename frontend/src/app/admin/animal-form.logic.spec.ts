import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COST_RULE,
  type AnimalFormValue,
  checkPhotoFile,
  parseMonthlyCost,
  serverErrors,
  toRequestBody,
  validateAnimalForm,
} from './animal-form.logic.ts';

const doudou: AnimalFormValue = {
  name: '豆豆', species: '狗', size: '中型', monthly_cost: '2,500',
  photo_url: '/api/uploads/0123456789abcdef0123456789abcdef.png',
  breed: '', age: '', gender: '', neutered: '', vaccine_status: '', personality: '', description: '',
};

describe('每月預估花費（C1–C6）', () => {
  test('C1 2,500 → 2500', () => assert.deepEqual(parseMonthlyCost('2,500'), { value: 2500 }));
  test('C1 邊界 0 與 100,000', () => {
    assert.deepEqual(parseMonthlyCost('0'), { value: 0 });
    assert.deepEqual(parseMonthlyCost('100000'), { value: 100000 });
  });
  for (const bad of ['-500', '150,000', '100001', '三千', '2,500.5']) {
    test(`C2–C5 ${bad} → ${COST_RULE}`, () => assert.deepEqual(parseMonthlyCost(bad), { error: COST_RULE }));
  }
  test('C6 空白 → 必填', () => assert.deepEqual(parseMonthlyCost('  '), { error: '每月預估花費必填' }));
});

describe('validateAnimalForm', () => {
  test('AC1 都有填 → 沒有錯誤（性格選填）', () => assert.deepEqual(validateAnimalForm(doudou), {}));
  test('AC2 名字空白 → 名字必填', () => {
    assert.deepEqual(validateAnimalForm({ ...doudou, name: ' ' }), { name: '名字必填' });
  });
  test('沒有照片 → 照片必填', () => {
    assert.equal(validateAnimalForm({ ...doudou, photo_url: '' }).photo_url, '照片必填，請上傳照片');
  });
  test('AC5 花費「三千」→ 整數規則', () => {
    assert.equal(validateAnimalForm({ ...doudou, monthly_cost: '三千' }).monthly_cost, COST_RULE);
  });
});

describe('toRequestBody', () => {
  test('花費轉成整數、是否結紮轉成布林或 null', () => {
    assert.equal(toRequestBody(doudou)['monthly_cost'], 2500);
    assert.equal(toRequestBody(doudou)['neutered'], null);
    assert.equal(toRequestBody({ ...doudou, neutered: 'false' })['neutered'], false);
  });
});

describe('checkPhotoFile', () => {
  for (const type of ['image/png', 'image/jpeg', 'image/webp']) {
    test(`${type} 5 MB → 通過`, () => assert.equal(checkPhotoFile({ type, size: 5 * 1024 * 1024 }), ''));
  }
  test('GIF → 拒絕', () => assert.match(checkPhotoFile({ type: 'image/gif', size: 10 }), /PNG/));
  test('剛好 10 MB → 拒絕', () => assert.match(checkPhotoFile({ type: 'image/png', size: 10 * 1024 * 1024 }), /10 MB/));
  test('10 MB 少 1 byte → 通過', () => assert.equal(checkPhotoFile({ type: 'image/png', size: 10 * 1024 * 1024 - 1 }), ''));
});

describe('serverErrors', () => {
  test('後端錯誤碼轉成訊息', () => {
    assert.deepEqual(serverErrors({ name: 'required', monthly_cost: 'invalid' }), {
      name: '名字必填', monthly_cost: COST_RULE,
    });
  });
});
