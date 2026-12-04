// 動物資料驗證（純函式，前端 animal-form.logic.ts 用同一套規則）

const MAX_MONTHLY_COST = 100000;
const SIZES = ['小型', '中型', '大型'];
const STATUSES = ['available', 'adopted', 'removed'];
// 只接受本站上傳的照片或內建圖檔
const PHOTO_URL_PATTERN = /^\/(?:api\/uploads\/[a-f0-9]{32}\.(?:png|jpg|webp)|assets\/animals\/[a-z0-9-]+\.svg)$/;

/** 編輯時寫入 DB 的欄位，順序即 SQL 參數順序 */
const ANIMAL_FIELDS = ['name', 'species', 'breed', 'age', 'gender', 'size', 'neutered',
  'vaccine_status', 'photo_url', 'monthly_cost', 'personality', 'description'];

const TEXT_LIMITS = {
  name: 100, species: 50, breed: 100, age: 50, gender: 20,
  vaccine_status: 500, personality: 500, description: 2000,
};
const REQUIRED_TEXT = ['name', 'species'];
const OPTIONAL_TEXT = ['breed', 'age', 'gender', 'vaccine_status', 'personality', 'description'];

/**
 * 每月預估花費：0 到 100,000 的整數。
 * 接受 JSON 整數，或只含數字的字串（可用千分位逗號，例如 "2,500"）。
 * @returns {{ value: number } | { error: 'required' | 'invalid' }}
 */
function parseMonthlyCost(raw) {
  if (raw === undefined || raw === null) return { error: 'required' };
  if (typeof raw === 'number') {
    return Number.isInteger(raw) && raw >= 0 && raw <= MAX_MONTHLY_COST
      ? { value: raw } : { error: 'invalid' };
  }
  if (typeof raw !== 'string') return { error: 'invalid' };
  const text = raw.trim();
  if (text === '') return { error: 'required' };
  if (!/^(?:\d{1,3}(?:,\d{3})+|\d+)$/.test(text)) return { error: 'invalid' };
  const value = Number(text.replaceAll(',', ''));
  return value <= MAX_MONTHLY_COST ? { value } : { error: 'invalid' };
}

/**
 * 驗證新增／編輯動物的表單。
 * @returns {{ errors: Record<string, string>, values: Record<string, unknown> }}
 *   errors 為空物件時 values 可直接寫入 DB
 */
function validateAnimal(body) {
  const input = body && typeof body === 'object' ? body : {};
  const errors = {};
  const values = {};

  for (const field of [...REQUIRED_TEXT, ...OPTIONAL_TEXT]) {
    const raw = input[field];
    if (raw !== undefined && raw !== null && typeof raw !== 'string') {
      errors[field] = 'invalid';
      continue;
    }
    const text = (raw ?? '').trim();
    if (text === '') {
      if (REQUIRED_TEXT.includes(field)) errors[field] = 'required';
      values[field] = null;
    } else if ([...text].length > TEXT_LIMITS[field]) {
      errors[field] = 'too_long';
    } else {
      values[field] = text;
    }
  }

  const size = typeof input.size === 'string' ? input.size.trim() : '';
  if (size === '') errors.size = 'required';
  else if (!SIZES.includes(size)) errors.size = 'invalid';
  else values.size = size;

  const photo = typeof input.photo_url === 'string' ? input.photo_url.trim() : '';
  if (photo === '') errors.photo_url = 'required';
  else if (!PHOTO_URL_PATTERN.test(photo)) errors.photo_url = 'invalid';
  else values.photo_url = photo;

  const cost = parseMonthlyCost(input.monthly_cost);
  if ('error' in cost) errors.monthly_cost = cost.error;
  else values.monthly_cost = cost.value;

  const neutered = input.neutered ?? null;
  if (neutered !== null && typeof neutered !== 'boolean') errors.neutered = 'invalid';
  else values.neutered = neutered;

  return { errors, values };
}

module.exports = {
  ANIMAL_FIELDS, MAX_MONTHLY_COST, SIZES, STATUSES, parseMonthlyCost, validateAnimal,
};
