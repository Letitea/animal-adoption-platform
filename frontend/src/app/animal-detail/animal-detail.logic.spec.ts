import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Animal } from '../animal.model.ts';
import {
  NOT_PROVIDED,
  displayValue,
  formatMonthlyCost,
  formatNeutered,
  isValidAnimalId,
  resolveAction,
  resolveReturnList,
  toDetailFields,
} from './animal-detail.logic.ts';

test('returns to recommendations only when the detail URL came from that list', () => {
  assert.deepEqual(resolveReturnList('recommendations'), { path: '/recommendations', label: '回推薦清單' });
  for (const source of [undefined, '', '/admin']) {
    assert.deepEqual(resolveReturnList(source), { path: '/', label: '回毛孩清單' });
  }
});

const doudou: Animal = {
  id: 1,
  name: '豆豆',
  species: '狗狗',
  breed: '米克斯',
  age: '約 2 歲',
  gender: '男生',
  size: '中型',
  neutered: true,
  vaccine_status: '已打兩劑',
  photo_url: '/assets/animals/doudou.svg',
  monthly_cost: 2500,
  status: 'available',
  personality: '親人、活潑',
  description: '個性溫和親人',
};

describe('displayValue', () => {
  test('有值時原樣顯示（年齡是自由文字）', () => {
    assert.equal(displayValue('約 2 歲'), '約 2 歲');
  });

  for (const empty of [null, undefined, '', '   ', '\n\t ']) {
    test(`${JSON.stringify(empty)} → 收容所尚未提供`, () => {
      assert.equal(displayValue(empty), NOT_PROVIDED);
    });
  }
});

describe('formatNeutered', () => {
  test('true → 已結紮、false → 未結紮、null → 收容所尚未提供', () => {
    assert.equal(formatNeutered(true), '已結紮');
    assert.equal(formatNeutered(false), '未結紮');
    assert.equal(formatNeutered(null), NOT_PROVIDED);
  });
});

describe('formatMonthlyCost', () => {
  test('千分位加「元」', () => {
    assert.equal(formatMonthlyCost(2500), '2,500 元');
    assert.equal(formatMonthlyCost(800), '800 元');
    assert.equal(formatMonthlyCost(1234567), '1,234,567 元');
    assert.equal(formatMonthlyCost(0), '0 元');
  });
});

describe('isValidAnimalId', () => {
  test('正整數字串才合法', () => {
    assert.equal(isValidAnimalId('1'), true);
    assert.equal(isValidAnimalId('42'), true);
    for (const bad of ['abc', '0', '-1', '1.5', '01', '', ' 1', null]) {
      assert.equal(isValidAnimalId(bad), false, `${JSON.stringify(bad)} 應不合法`);
    }
  });
});

describe('resolveAction', () => {
  test('已被領養 → 已找到家，不論瀏覽者', () => {
    for (const viewer of ['guest', 'member', 'passed'] as const) {
      assert.deepEqual(resolveAction('adopted', viewer), { kind: 'adopted' });
    }
  });

  test('待領養依瀏覽者決定', () => {
    assert.deepEqual(resolveAction('available', 'guest'), { kind: 'login' });
    assert.deepEqual(resolveAction('available', 'member'), { kind: 'quiz' });
    assert.deepEqual(resolveAction('available', 'passed'), { kind: 'apply' });
  });

  test('非待領養的狀態不給申請入口', () => {
    assert.deepEqual(resolveAction('removed', 'passed'), { kind: 'adopted' });
  });
});

describe('toDetailFields', () => {
  test('正好 11 個欄位、順序正確、不含 breed', () => {
    const fields = toDetailFields(doudou);
    assert.deepEqual(
      fields.map((f) => f.label),
      ['照片', '名字', '種類', '性別', '年齡', '體型', '是否結紮', '疫苗狀況', '性格', '個性描述', '每月預估花費']
    );
    assert.ok(!fields.some((f) => f.value === '米克斯'));
  });

  test('所有欄位都有值', () => {
    const byKey = Object.fromEntries(toDetailFields(doudou).map((f) => [f.key, f]));
    assert.equal(byKey['photo'].value, '/assets/animals/doudou.svg');
    assert.equal(byKey['name'].value, '豆豆');
    assert.equal(byKey['neutered'].value, '已結紮');
    assert.equal(byKey['vaccine'].value, '已打兩劑');
    assert.equal(byKey['monthlyCost'].value, '2,500 元');
    assert.ok(Object.values(byKey).every((f) => !f.missing));
  });

  test('選填欄位沒值 → 收容所尚未提供', () => {
    const fields = toDetailFields({
      ...doudou,
      photo_url: '  ',
      gender: null,
      age: '',
      neutered: null,
      vaccine_status: null,
      personality: null,
      description: '   ',
    });
    const missing = fields.filter((f) => f.missing).map((f) => f.key);
    assert.deepEqual(missing, ['photo', 'gender', 'age', 'neutered', 'vaccine', 'personality', 'description']);
    for (const f of fields.filter((f) => f.missing)) {
      assert.equal(f.value, NOT_PROVIDED);
    }
  });
});
