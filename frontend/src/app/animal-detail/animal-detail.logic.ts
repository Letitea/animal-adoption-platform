// 動物詳細頁的顯示邏輯（純函式，不 import Angular，可直接用 node --test 測）
import type { Animal, AnimalStatus, Viewer } from '../animal.model';

export const NOT_PROVIDED = '收容所尚未提供';

export function resolveReturnList(from: string | undefined) {
  return from === 'recommendations'
    ? { path: '/recommendations', label: '回推薦清單' }
    : { path: '/', label: '回毛孩清單' };
}

export interface DetailField {
  key: 'photo' | 'name' | 'species' | 'gender' | 'age' | 'size' | 'neutered'
    | 'vaccine' | 'personality' | 'description' | 'monthlyCost';
  label: string;
  /** 要顯示的文字；照片欄位為圖片網址（沒提供時為「收容所尚未提供」） */
  value: string;
  /** 收容所沒提供這個欄位 */
  missing: boolean;
}

export type DetailAction =
  | { kind: 'adopted' }
  | { kind: 'login' }
  | { kind: 'quiz' }
  | { kind: 'apply' };

function isBlank(v: string | null | undefined): v is null | undefined {
  return v == null || v.trim() === '';
}

/** 選填文字欄位：null、空字串、全空白 → 「收容所尚未提供」，其餘原樣顯示 */
export function displayValue(v: string | null | undefined): string {
  return isBlank(v) ? NOT_PROVIDED : v;
}

export function formatNeutered(v: boolean | null | undefined): string {
  if (v === true) return '已結紮';
  if (v === false) return '未結紮';
  return NOT_PROVIDED;
}

/** 2500 → "2,500 元" */
export function formatMonthlyCost(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return NOT_PROVIDED;
  return `${n.toLocaleString('en-US')} 元`;
}

/** 只有正整數字串才是合法的動物編號（"abc"、"0"、"-1"、"1.5" 都不是） */
export function isValidAnimalId(id: string | null | undefined): boolean {
  return id != null && /^[1-9]\d*$/.test(id);
}

/**
 * 詳細頁的申請區塊要顯示什麼。
 * 只有待領養（available）才看瀏覽者身分；其他狀態一律不給任何申請入口。
 */
export function resolveAction(status: AnimalStatus | string, viewer: Viewer): DetailAction {
  if (status !== 'available') return { kind: 'adopted' };
  switch (viewer) {
    case 'guest':
      return { kind: 'login' };
    case 'member':
      return { kind: 'quiz' };
    case 'passed':
      return { kind: 'apply' };
  }
}

/** 詳細頁正好 11 個欄位，依畫面順序排列（不含 breed） */
export function toDetailFields(animal: Animal): DetailField[] {
  const text = (key: DetailField['key'], label: string, v: string | null | undefined): DetailField => ({
    key,
    label,
    value: displayValue(v),
    missing: isBlank(v),
  });

  return [
    text('photo', '照片', animal.photo_url?.trim()),
    text('name', '名字', animal.name),
    text('species', '種類', animal.species),
    text('gender', '性別', animal.gender),
    text('age', '年齡', animal.age),
    text('size', '體型', animal.size),
    {
      key: 'neutered',
      label: '是否結紮',
      value: formatNeutered(animal.neutered),
      missing: animal.neutered == null,
    },
    text('vaccine', '疫苗狀況', animal.vaccine_status),
    text('personality', '性格', animal.personality),
    text('description', '個性描述', animal.description),
    {
      key: 'monthlyCost',
      label: '每月預估花費',
      value: formatMonthlyCost(animal.monthly_cost),
      missing: animal.monthly_cost == null,
    },
  ];
}
