import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseHomeSettings } from './home-settings.logic.ts';

const valid = { housingType: 'apartment', areaPing: '25', hasBalconyOrYard: 'yes', monthlyBudget: '3,000', hasActivitySpace: '' };

for (const [input, expected] of [
  [valid, ['apartment', 25, true, 3000, null]],
  [{ ...valid, housingType: 'studio', areaPing: '8', hasBalconyOrYard: 'no', monthlyBudget: '2,000' }, ['studio', 8, false, 2000, null]],
  [{ ...valid, housingType: 'townhouse', areaPing: '40', monthlyBudget: '5,000', hasActivitySpace: 'no' }, ['townhouse', 40, true, 5000, false]],
  [{ ...valid, monthlyBudget: '0', hasActivitySpace: 'yes' }, ['apartment', 25, true, 0, true]],
  [{ ...valid, monthlyBudget: '100,000' }, ['apartment', 25, true, 100000, null]],
] as const) {
  test(`accepts ${input.housingType}, ${input.monthlyBudget} and optional ${input.hasActivitySpace}`, () => {
    const result = parseHomeSettings(input);
    assert.ok('settings' in result);
    assert.deepEqual(Object.values(result.settings), expected);
  });
}

for (const [field, value, error] of [
  ['housingType', '', '住宅類型必填'], ['areaPing', '', '坪數必填'],
  ['areaPing', '-5', '坪數格式錯誤'], ['areaPing', '0', '坪數格式錯誤'],
  ['areaPing', '10.5', '坪數格式錯誤'], ['hasBalconyOrYard', '', '陽台或庭院必填'],
  ['monthlyBudget', '-500', '預算格式錯誤'], ['monthlyBudget', '150,000', '預算格式錯誤'],
  ['monthlyBudget', '三千', '預算格式錯誤'], ['monthlyBudget', '2,500.5', '預算格式錯誤'],
  ['monthlyBudget', '30,00', '預算格式錯誤'], ['monthlyBudget', '', '預算必填'],
] as const) {
  test(`rejects ${field}: ${JSON.stringify(value)}`, () => {
    const result = parseHomeSettings({ ...valid, [field]: value });
    assert.deepEqual(result, { errors: { [field]: error } });
  });
}
