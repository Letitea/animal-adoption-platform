import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatQuizStatusLabel,
  formatRegisteredAt,
  formatRoleLabel,
} from './admin-members.logic.ts';

describe('admin-members.logic', () => {
  it('AC2: formats role and quiz passed status labels', () => {
    assert.equal(formatRoleLabel('admin'), '管理員');
    assert.equal(formatRoleLabel('member'), '一般會員');
    assert.equal(formatQuizStatusLabel(true), '已通過');
    assert.equal(formatQuizStatusLabel(false), '未通過');
  });

  it('formats registration timestamps safely', () => {
    assert.equal(formatRegisteredAt(null), '—');
    assert.equal(formatRegisteredAt('invalid'), '—');
    assert.ok(formatRegisteredAt('2026-12-04T11:00:00Z').includes('2026'));
  });
});
