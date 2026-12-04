// 後台動物表單的驗證邏輯（純函式，規則與後端 animal-validation.js 相同）
import type { AnimalStatus } from '../animal.model';

export const MAX_MONTHLY_COST = 100000;
export const SIZES = ['小型', '中型', '大型'] as const;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 需「小於」此值
export const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export const COST_RULE = '每月預估花費要是 0 到 100,000 的整數';

export interface AnimalFormValue {
  name: string;
  species: string;
  size: string;
  monthly_cost: string;
  photo_url: string;
  breed: string;
  age: string;
  gender: string;
  neutered: '' | 'true' | 'false';
  vaccine_status: string;
  personality: string;
  description: string;
}

export type FormErrors = Partial<Record<keyof AnimalFormValue, string>>;

/** "2,500" → 2500；不合法回傳錯誤訊息 */
export function parseMonthlyCost(raw: string): { value: number } | { error: string } {
  const text = raw.trim();
  if (text === '') return { error: '每月預估花費必填' };
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)$/.test(text)) return { error: COST_RULE };
  const value = Number(text.replaceAll(',', ''));
  return value <= MAX_MONTHLY_COST ? { value } : { error: COST_RULE };
}

const REQUIRED: Array<[keyof AnimalFormValue, string]> = [
  ['name', '名字必填'],
  ['species', '種類必填'],
  ['size', '體型必填'],
  ['photo_url', '照片必填，請上傳照片'],
];

export function validateAnimalForm(form: AnimalFormValue): FormErrors {
  const errors: FormErrors = {};
  for (const [field, message] of REQUIRED) {
    if (form[field].trim() === '') errors[field] = message;
  }
  if (form.size && !(SIZES as readonly string[]).includes(form.size)) errors.size = '請選擇體型';
  const cost = parseMonthlyCost(form.monthly_cost);
  if ('error' in cost) errors.monthly_cost = cost.error;
  return errors;
}

/** 送到後端的 JSON */
export function toRequestBody(form: AnimalFormValue): Record<string, unknown> {
  const cost = parseMonthlyCost(form.monthly_cost);
  return {
    ...form,
    monthly_cost: 'value' in cost ? cost.value : form.monthly_cost,
    neutered: form.neutered === '' ? null : form.neutered === 'true',
  };
}

/** 上傳前檢查照片：PNG／JPEG／WebP，且小於 10 MB；通過回傳空字串 */
export function checkPhotoFile(file: { type: string; size: number }): string {
  if (!PHOTO_TYPES.includes(file.type)) return '照片只接受 PNG、JPEG、WebP';
  if (file.size >= MAX_PHOTO_BYTES) return '照片需小於 10 MB';
  return '';
}

/** 後端 400 的錯誤碼轉成畫面訊息 */
export function serverErrors(errors: Record<string, string> | undefined): FormErrors {
  const result: FormErrors = {};
  for (const [field, code] of Object.entries(errors ?? {})) {
    if (field === 'monthly_cost') {
      result.monthly_cost = code === 'required' ? '每月預估花費必填' : COST_RULE;
    } else {
      const required = REQUIRED.find(([f]) => f === field);
      result[field as keyof AnimalFormValue] =
        code === 'required' && required ? required[1] : code === 'too_long' ? '內容太長' : '格式不正確';
    }
  }
  return result;
}

export const STATUS_LABELS: Record<AnimalStatus, string> = {
  available: '待領養',
  adopted: '已被領養',
  removed: '已下架',
};
